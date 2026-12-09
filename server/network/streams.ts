import { and, eq } from "drizzle-orm";
import type { Request, RequestHandler, Response, Router } from "express";
import { z } from "zod";
import {
  networkAccounts,
  networkBlocks,
  networkStreamChatBans,
  networkStreamChatRoles,
  networkStreams,
  type NetworkAccount,
} from "../../drizzle/schema";
import type { NetworkDb } from "./db";
import { consumeRateLimitBucket, type RateLimitBucket } from "./rate-limit";
import { getPremiumTier } from "./permissions";
import { tierHasAccess } from "../../shared/premium";

/**
 * Canlı yayın (stream) odaları.
 *
 * Yayın medyası tarayıcılar arasında WebRTC ile akar; sunucu yalnızca yayın
 * listesini, sohbeti ve sinyalleşmeyi taşır. Kural özeti:
 *  - Yayın açmak NETRUNNER seviyesi ister (tek doğrulama noktası: `canStream`).
 *  - Yayıncı sohbetinde moderatör atar, engeller (yazma / izleme) ve yazma
 *    yasağı koyar. Moderatörler engelleyebilir ama moderatör atayamaz ve
 *    yayıncıyı engelleyemez.
 *  - Yayıncı, platform yönetimi (owner/admin) ve kulüp sahibi engellenemez.
 *  - Oda durumu süreç belleğindedir: sunucu yeniden başlarsa yayınlar kapanır.
 *    Moderasyon kayıtları veritabanında tutulur (yayın yeniden açılırsa taşınır).
 */

const MAX_STREAMS = 40;
const MAX_CHAT = 300;
const MAX_CHAT_LEN = 500;
const MAX_PARTICIPANTS = 500;
const MAX_SIGNAL_BYTES = 16_384;
const MAX_QUEUE = 300;
const PRESENCE_TIMEOUT_MS = 25_000;
/** Yazma yasağı (timeout) üst sınırı: 24 saat. */
const MAX_MUTE_SECONDS = 86_400;

type StreamChatMessage = {
  id: number;
  from: number;
  name: string;
  text: string;
  at: number;
  /** "host" | "moderator" | "viewer" */
  role: StreamRole;
  deleted?: boolean;
};

type StreamRole = "host" | "moderator" | "viewer";

type Participant = {
  accountId: number;
  displayName: string;
  avatarId: number | null;
  lastSeen: number;
  /** Sohbete yazma yasağının bitişi (epoch ms). 0 = yasak yok. */
  mutedUntil: number;
};

type Signal = {
  id: number;
  from: number;
  to: number;
  type: "offer" | "answer" | "candidate";
  payload: string;
};

type Stream = {
  id: string;
  title: string;
  category: string;
  hostId: number;
  hostName: string;
  createdAt: number;
  hasVideo: boolean;
  hasScreenShare: boolean;
  /** Yayıncı yayını durdurduysa (yayın kapandı) true. */
  ended: boolean;
  participants: Map<number, Participant>;
  queues: Map<number, Signal[]>;
  nextSignalId: number;
  messages: StreamChatMessage[];
  nextMessageId: number;
  moderators: Set<number>;
  /** Sohbetten tamamen engelliler (yazma + katılma). */
  banned: Set<number>;
  peakViewers: number;
  chatCount: number;
  dbId: number | null;
};

const streams = new Map<string, Stream>();
/** Sohbet denemeleri için süreç geneli sayaç (yayın silinse de sıfırlanmaz). */
const chatFailures = new Map<string, RateLimitBucket>();

type Auth = { account: NetworkAccount };
type StreamRouteDeps = {
  authenticate: (req: Request) => Promise<Auth>;
  requireDb: () => NetworkDb;
  fail: (status: number, code: string) => never;
};

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function makeLimiter(windowMs: number, limit: number): RequestHandler {
  const buckets = new Map<string, RateLimitBucket>();
  return (req, res, next) => {
    const key = `${req.ip ?? "unknown"}:${req.method}:${req.path}`;
    if (!consumeRateLimitBucket(buckets, key, Date.now(), windowMs, limit)) {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    next();
  };
}

const createBody = z
  .object({
    title: z.string().trim().min(2).max(120),
    category: z.string().trim().min(1).max(48).default("Sohbet"),
    hasVideo: z.boolean().default(true),
    hasScreenShare: z.boolean().default(false),
  })
  .strict();

const chatBody = z.object({ text: z.string().trim().min(1).max(MAX_CHAT_LEN) }).strict();

const moderationBody = z
  .object({
    action: z.enum([
      "promote",
      "demote",
      "ban",
      "unban",
      "mute",
      "unmute",
      "delete_message",
    ]),
    accountId: z.number().int().positive().optional(),
    messageId: z.number().int().positive().optional(),
    /** mute süresi (saniye); verilmezse 600. */
    seconds: z.number().int().min(5).max(MAX_MUTE_SECONDS).optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

const syncBody = z
  .object({
    afterMessage: z.number().int().min(0).default(0),
    afterSignal: z.number().int().min(0).default(0),
    signals: z
      .array(
        z.object({
          to: z.number().int().positive(),
          type: z.enum(["offer", "answer", "candidate"]),
          payload: z.string().max(MAX_SIGNAL_BYTES),
        }),
      )
      .max(60)
      .default([]),
  })
  .strict();

const grantBody = z
  .object({
    accountId: z.number().int().positive(),
    role: z.literal("moderator"),
  })
  .strict();

const banBody = z
  .object({
    accountId: z.number().int().positive(),
    scope: z.enum(["chat", "view"]).default("chat"),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

/** Testler için: tüm yayınları sıfırlar. */
export function resetStreamsForTests(): void {
  streams.clear();
  chatFailures.clear();
}

/** Yayın açma yetkisi: NETRUNNER seviyesi premium. Tek doğrulama noktası. */
export async function canStream(
  db: NetworkDb,
  account: Pick<NetworkAccount, "id" | "role" | "username">,
): Promise<boolean> {
  const tier = await getPremiumTier(db, account);
  return tierHasAccess(tier, "netrunner");
}

function sweep(now = Date.now()): void {
  for (const [id, stream] of streams) {
    for (const [accountId, participant] of stream.participants) {
      if (now - participant.lastSeen > PRESENCE_TIMEOUT_MS) {
        stream.participants.delete(accountId);
        stream.queues.delete(accountId);
      }
    }
    // Yayıncı odadan düştüyse ve yayın bitmediyse 60 sn sonra kapatılır.
    if (!stream.ended && !stream.participants.has(stream.hostId)) {
      const hostLast = stream.participants.get(stream.hostId)?.lastSeen ?? 0;
      if (hostLast && now - hostLast > 60_000) stream.ended = true;
    }
    if (stream.ended && stream.participants.size === 0) streams.delete(id);
  }
}

function roleOf(stream: Stream, accountId: number): StreamRole {
  if (stream.hostId === accountId) return "host";
  if (stream.moderators.has(accountId)) return "moderator";
  return "viewer";
}

function streamSummary(stream: Stream, viewerId?: number) {
  return {
    id: stream.id,
    title: stream.title,
    category: stream.category,
    hostId: stream.hostId,
    hostName: stream.hostName,
    createdAt: stream.createdAt,
    live: !stream.ended,
    hasVideo: stream.hasVideo,
    hasScreenShare: stream.hasScreenShare,
    viewers: Math.max(stream.participants.size - 1, 0),
    peakViewers: stream.peakViewers,
    chatMessages: stream.chatCount,
    myRole: viewerId ? roleOf(stream, viewerId) : "viewer",
    iAmMuted: viewerId
      ? (stream.participants.get(viewerId)?.mutedUntil ?? 0) > Date.now()
      : false,
  };
}

function chatView(message: StreamChatMessage) {
  return {
    id: message.id,
    from: message.from,
    name: message.name,
    text: message.deleted ? "" : message.text,
    at: message.at,
    role: message.role,
    deleted: Boolean(message.deleted),
  };
}

/** Yayıncı ve yönetim her zaman dokunulmazdır. */
function isProtected(stream: Stream, target: NetworkAccount): boolean {
  if (target.id === stream.hostId) return true;
  return target.role === "owner" || target.role === "admin";
}

async function loadAccount(
  db: NetworkDb,
  accountId: number,
): Promise<NetworkAccount | null> {
  const rows = await db
    .select()
    .from(networkAccounts)
    .where(eq(networkAccounts.id, accountId))
    .limit(1);
  return rows[0] ?? null;
}

async function isBlockedEitherWay(
  db: NetworkDb,
  a: number,
  b: number,
): Promise<boolean> {
  if (a === b) return false;
  const rows = await db
    .select({ id: networkBlocks.id })
    .from(networkBlocks)
    .where(
      and(
        // Yayıncı → izleyici veya izleyici → yayıncı herhangi bir engel varsa
        // o kişi yayına alınmaz.
        eq(networkBlocks.blockerId, a),
        eq(networkBlocks.blockedId, b),
      ),
    )
    .limit(1);
  if (rows.length > 0) return true;
  const reverse = await db
    .select({ id: networkBlocks.id })
    .from(networkBlocks)
    .where(
      and(eq(networkBlocks.blockerId, b), eq(networkBlocks.blockedId, a)),
    )
    .limit(1);
  return reverse.length > 0;
}

export function registerStreamRoutes(router: Router, deps: StreamRouteDeps): void {
  const { authenticate, requireDb, fail } = deps;
  const limiter = makeLimiter(60_000, 600);

  const parseOrFail = <T>(schema: z.ZodType<T>, value: unknown): T => {
    const result = schema.safeParse(value);
    if (!result.success) return fail(400, "invalid_input");
    return result.data;
  };

  const getStream = (id: string): Stream => {
    sweep();
    const stream = streams.get(id);
    if (!stream) return fail(404, "stream_not_found");
    return stream;
  };

  /** Yayıncı ya da atanmış moderatör mü? */
  const requireHostOrMod = (stream: Stream, auth: Auth): StreamRole => {
    const role = roleOf(stream, auth.account.id);
    if (role === "viewer") fail(403, "stream_moderator_required");
    return role;
  };

  // ---------------------------------------------------------------------------
  // Keşfet / listeleme
  // ---------------------------------------------------------------------------
  router.get(
    "/streams",
    limiter,
    asyncRoute(async (req, res) => {
      await authenticate(req);
      sweep();
      const list = [...streams.values()]
        .filter((stream) => !stream.ended)
        .sort((a, b) => b.participants.size - a.participants.size)
        .slice(0, MAX_STREAMS)
        .map((stream) => streamSummary(stream));
      res.json({ streams: list });
    }),
  );

  router.get(
    "/streams/me",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const allowed = await canStream(db, auth.account);
      const mine = [...streams.values()]
        .filter((stream) => stream.hostId === auth.account.id && !stream.ended)
        .map((stream) => streamSummary(stream, auth.account.id));
      res.json({ allowed, stream: mine[0] ?? null });
    }),
  );

  // ---------------------------------------------------------------------------
  // Yayın açma (yalnızca NETRUNNER)
  // ---------------------------------------------------------------------------
  router.post(
    "/streams",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      if (!(await canStream(db, auth.account))) fail(403, "premium_stream_required");
      const input = parseOrFail(createBody, req.body);
      sweep();
      const alreadyLive = [...streams.values()].find(
        (stream) => stream.hostId === auth.account.id && !stream.ended,
      );
      if (alreadyLive) fail(409, "stream_already_live");
      if (streams.size >= MAX_STREAMS) fail(429, "too_many_streams");
      const id = `s_${Math.random().toString(36).slice(2, 10)}`;
      const stream: Stream = {
        id,
        title: input.title,
        category: input.category,
        hostId: auth.account.id,
        hostName: auth.account.displayName,
        createdAt: Date.now(),
        hasVideo: input.hasVideo,
        hasScreenShare: input.hasScreenShare,
        ended: false,
        participants: new Map(),
        queues: new Map(),
        nextSignalId: 1,
        messages: [],
        nextMessageId: 1,
        moderators: new Set(),
        banned: new Set(),
        peakViewers: 0,
        chatCount: 0,
        dbId: null,
      };
      stream.participants.set(auth.account.id, {
        accountId: auth.account.id,
        displayName: auth.account.displayName,
        avatarId: auth.account.avatarId ?? null,
        lastSeen: Date.now(),
        mutedUntil: 0,
      });
      stream.queues.set(auth.account.id, []);
      streams.set(id, stream);
      try {
        const inserted = await db.insert(networkStreams).values({
          roomId: id,
          hostId: auth.account.id,
          title: input.title,
          category: input.category,
          hasVideo: input.hasVideo,
          hasScreenShare: input.hasScreenShare,
        });
        stream.dbId = Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0) || null;
      } catch {
        // Günlük kaydı başarısız olsa da yayın devam eder (kullanıcıyı engellemeyiz).
        stream.dbId = null;
      }
      res.status(201).json({ stream: streamSummary(stream, auth.account.id) });
    }),
  );

  // ---------------------------------------------------------------------------
  // Yayına katılma / izleme
  // ---------------------------------------------------------------------------
  router.post(
    "/streams/:id/join",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const stream = getStream(String(req.params.id));
      if (stream.ended) fail(409, "stream_ended");
      const db = requireDb();
      if (stream.banned.has(auth.account.id)) fail(403, "stream_banned");
      if (
        auth.account.id !== stream.hostId &&
        (await isBlockedEitherWay(db, stream.hostId, auth.account.id))
      )
        fail(403, "blocked");
      if (!stream.participants.has(auth.account.id)) {
        if (stream.participants.size >= MAX_PARTICIPANTS) fail(409, "stream_full");
        stream.participants.set(auth.account.id, {
          accountId: auth.account.id,
          displayName: auth.account.displayName,
          avatarId: auth.account.avatarId ?? null,
          lastSeen: Date.now(),
          mutedUntil: 0,
        });
        stream.queues.set(auth.account.id, []);
      } else {
        stream.participants.get(auth.account.id)!.lastSeen = Date.now();
      }
      stream.peakViewers = Math.max(
        stream.peakViewers,
        Math.max(stream.participants.size - 1, 0),
      );
      res.json({ stream: streamSummary(stream, auth.account.id) });
    }),
  );

  router.post(
    "/streams/:id/leave",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const stream = streams.get(String(req.params.id));
      if (stream) {
        if (auth.account.id === stream.hostId) {
          // Yayıncı ayrılırsa yayın biter.
          stream.ended = true;
        }
        stream.participants.delete(auth.account.id);
        stream.queues.delete(auth.account.id);
        if (stream.ended && stream.participants.size === 0) streams.delete(stream.id);
      }
      res.json({ ok: true });
    }),
  );

  // ---------------------------------------------------------------------------
  // Sohbet
  // ---------------------------------------------------------------------------
  router.get(
    "/streams/:id/chat",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const stream = getStream(String(req.params.id));
      const after = Number(req.query.after ?? 0);
      const messages = stream.messages
        .filter((message) => message.id > (Number.isFinite(after) ? after : 0))
        .slice(-100)
        .map(chatView);
      res.json({
        messages,
        myRole: roleOf(stream, auth.account.id),
        iAmMuted: (stream.participants.get(auth.account.id)?.mutedUntil ?? 0) > Date.now(),
      });
    }),
  );

  router.post(
    "/streams/:id/chat",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const stream = getStream(String(req.params.id));
      if (stream.ended) fail(409, "stream_ended");
      const input = parseOrFail(chatBody, req.body);
      const me = stream.participants.get(auth.account.id);
      if (!me) return fail(403, "stream_join_required");
      if (stream.banned.has(auth.account.id)) return fail(403, "stream_banned");
      if (me.mutedUntil > Date.now())
        return fail(403, `stream_muted:${Math.ceil((me.mutedUntil - Date.now()) / 1000)}`);
      // Aynı hesap saniyede 3'ten fazla mesaj atamaz (sohbet seli koruması).
      if (
        !consumeRateLimitBucket(
          chatFailures,
          `chat:${stream.id}:${auth.account.id}`,
          Date.now(),
          10_000,
          30,
        )
      )
        fail(429, "chat_rate_limited");
      me.lastSeen = Date.now();
      const message: StreamChatMessage = {
        id: stream.nextMessageId++,
        from: auth.account.id,
        name: me.displayName,
        text: input.text,
        at: Date.now(),
        role: roleOf(stream, auth.account.id),
      };
      stream.messages.push(message);
      stream.chatCount += 1;
      if (stream.messages.length > MAX_CHAT) stream.messages.shift();
      res.status(201).json({ message: chatView(message) });
    }),
  );

  // ---------------------------------------------------------------------------
  // Sohbet moderasyonu (yayıncı + moderatör)
  // ---------------------------------------------------------------------------
  router.post(
    "/streams/:id/moderate",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const stream = getStream(String(req.params.id));
      const role = requireHostOrMod(stream, auth);
      const input = parseOrFail(moderationBody, req.body);
      const db = requireDb();

      if (input.action === "delete_message") {
        if (!input.messageId) return fail(400, "message_id_required");
        const message = stream.messages.find((m) => m.id === input.messageId);
        if (!message) return fail(404, "message_not_found");
        // Moderatör yalnızca yayıncıdan ve diğer moderatörlerden gelen mesajları silemez.
        if (role === "moderator" && (message.from === stream.hostId || message.role === "moderator"))
          fail(403, "cannot_moderate_staff");
        message.deleted = true;
        message.text = "";
        res.json({ ok: true });
        return;
      }

      if (!input.accountId) return fail(400, "account_id_required");
      if (input.accountId === auth.account.id) fail(400, "cannot_target_self");
      const target = await loadAccount(db, input.accountId);
      if (!target) return fail(404, "account_not_found");
      if (isProtected(stream, target)) return fail(403, "cannot_moderate_staff");
      // Moderatör, yayıncının atadığı diğer moderatörlere dokunamaz.
      if (role === "moderator" && stream.moderators.has(target.id))
        return fail(403, "cannot_moderate_staff");

      switch (input.action) {
        case "promote": {
          // Moderatör atamak yalnızca yayıncının hakkıdır.
          if (role !== "host") fail(403, "stream_host_required");
          stream.moderators.add(target.id);
          await db
            .insert(networkStreamChatRoles)
            .values({
              streamId: stream.id,
              accountId: target.id,
              role: "moderator",
              grantedBy: auth.account.id,
            })
            .onDuplicateKeyUpdate({ set: { grantedBy: auth.account.id } });
          res.json({ ok: true, role: "moderator" });
          return;
        }
        case "demote": {
          if (role !== "host") fail(403, "stream_host_required");
          stream.moderators.delete(target.id);
          await db
            .delete(networkStreamChatRoles)
            .where(
              and(
                eq(networkStreamChatRoles.streamId, stream.id),
                eq(networkStreamChatRoles.accountId, target.id),
              ),
            );
          res.json({ ok: true, role: "viewer" });
          return;
        }
        case "ban": {
          stream.banned.add(target.id);
          stream.moderators.delete(target.id);
          await db
            .insert(networkStreamChatBans)
            .values({
              streamId: stream.id,
              accountId: target.id,
              scope: "chat",
              bannedBy: auth.account.id,
              reason: input.reason ?? null,
            })
            .onDuplicateKeyUpdate({ set: { bannedBy: auth.account.id } });
          res.json({ ok: true, banned: true });
          return;
        }
        case "unban": {
          stream.banned.delete(target.id);
          await db
            .delete(networkStreamChatBans)
            .where(
              and(
                eq(networkStreamChatBans.streamId, stream.id),
                eq(networkStreamChatBans.accountId, target.id),
              ),
            );
          res.json({ ok: true, banned: false });
          return;
        }
        case "mute": {
          const seconds = input.seconds ?? 600;
          const participant = stream.participants.get(target.id);
          if (!participant) return fail(404, "participant_not_found");
          participant.mutedUntil = Date.now() + seconds * 1000;
          res.json({ ok: true, mutedUntil: participant.mutedUntil });
          return;
        }
        case "unmute": {
          const participant = stream.participants.get(target.id);
          if (participant) participant.mutedUntil = 0;
          res.json({ ok: true, mutedUntil: 0 });
          return;
        }
        default:
          fail(400, "invalid_action");
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // WebRTC sinyalleşme + sohbet akışı (tek istek)
  // ---------------------------------------------------------------------------
  router.post(
    "/streams/:id/sync",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const stream = getStream(String(req.params.id));
      const me = stream.participants.get(auth.account.id);
      if (!me) return fail(403, "stream_join_required");
      const input = parseOrFail(syncBody, req.body);
      me.lastSeen = Date.now();

      for (const signal of input.signals) {
        if (signal.to === auth.account.id) continue;
        if (!stream.participants.has(signal.to)) continue;
        const queue = stream.queues.get(signal.to) ?? [];
        if (queue.length >= MAX_QUEUE) queue.shift();
        queue.push({
          id: stream.nextSignalId++,
          from: auth.account.id,
          to: signal.to,
          type: signal.type,
          payload: signal.payload,
        });
        stream.queues.set(signal.to, queue);
      }

      const queue = (stream.queues.get(auth.account.id) ?? []).filter(
        (signal) => signal.id > input.afterSignal,
      );
      stream.queues.set(auth.account.id, queue);
      const messages = stream.messages
        .filter((message) => message.id > input.afterMessage)
        .map(chatView);

      res.json({
        messages,
        participants: [...stream.participants.values()].map((participant) => ({
          id: participant.accountId,
          displayName: participant.displayName,
          role: roleOf(stream, participant.accountId),
          mutedUntil: participant.mutedUntil,
        })),
        signals: queue.map((signal) => ({
          id: signal.id,
          from: signal.from,
          type: signal.type,
          payload: signal.payload,
        })),
        myRole: roleOf(stream, auth.account.id),
        live: !stream.ended,
        moderators: [...stream.moderators],
      });
    }),
  );
}
