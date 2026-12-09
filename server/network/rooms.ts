import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler, Response, Router } from "express";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import {
  networkAccounts,
  networkBlocks,
  networkClubMembers,
  networkRoomHighlights,
  networkRoomHighlightMembers,
  type NetworkAccount,
} from "../../drizzle/schema";
import type { NetworkDb } from "./db";
import { consumeRateLimitBucket, type RateLimitBucket } from "./rate-limit";
import { getPremiumTier } from "./permissions";
import { tierHasAccess } from "../../shared/premium";

/**
 * Ses/görüntü odaları. Medya tarayıcılar arasında WebRTC (mesh) ile akar; sunucu yalnızca
 * oda listesini ve sinyalleşme mesajlarını (offer/answer/ICE) HTTP polling ile taşır.
 * Oda durumu bellektedir: sunucu yeniden başlarsa odalar kapanır. Tek süreç varsayılır.
 * Not: STUN dışında TURN yoktur; simetrik NAT arkasındaki kişiler bağlanamayabilir.
 */

const MAX_ROOMS = 50;
const MAX_PARTICIPANTS = 6;
const PARTICIPANT_TIMEOUT_MS = 20_000;
const MAX_SIGNAL_BYTES = 16_384;
const MAX_QUEUE = 300;

type RoomKind = "voice" | "video" | "text";
type ChatMessage = {
  id: number;
  from: number;
  name: string;
  text: string;
  at: number;
};
const MAX_MESSAGES = 200;
const MAX_PASSWORD_FAILURES = 8;
type Participant = {
  accountId: number;
  displayName: string;
  avatarId: number | null;
  role: NetworkAccount["role"];
  lastSeen: number;
  forcedAudioOff: boolean;
  forcedVideoOff: boolean;
};
type Signal = {
  id: number;
  from: number;
  to: number;
  type: "offer" | "answer" | "candidate";
  payload: string;
};
type Room = {
  id: string;
  name: string;
  kind: RoomKind;
  createdBy: number;
  createdAt: number;
  participants: Map<number, Participant>;
  queues: Map<number, Signal[]>;
  nextSignalId: number;
  passwordSalt: Buffer | null;
  passwordHash: Buffer | null;
  failures: Map<number, { count: number; resetAt: number }>;
  messages: ChatMessage[];
  nextMessageId: number;
  clubId?: number;
  allowedAccounts?: Set<number>;
  expiresAt?: number;
};

const rooms = new Map<string, Room>();
/** Oda parolası denemeleri için süreç geneli (oda silinse de sıfırlanmayan) sayaç. */
const globalPasswordFailures = new Map<string, RateLimitBucket>();

type Auth = { account: NetworkAccount };
type RoomRouteDeps = {
  authenticate: (req: Request) => Promise<Auth>;
  requireDb: () => NetworkDb;
  fail: (status: number, code: string) => never;
};

const createBody = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: z.enum(["voice", "video", "text"]),
    password: z.string().min(4).max(64).optional(),
    clubId: z.number().int().positive().optional(),
  })
  .strict();
const joinBody = z.object({ password: z.string().max(64).optional() }).strict();
const messageBody = z
  .object({ text: z.string().trim().min(1).max(1000) })
  .strict();
const highlightBody = z.object({
  title: z.string().trim().min(2).max(100),
  body: z.string().trim().min(2).max(1000),
}).strict();
const participantMediaBody = z
  .object({ audioOff: z.boolean().optional(), videoOff: z.boolean().optional() })
  .strict()
  .refine((value) => value.audioOff !== undefined || value.videoOff !== undefined);
const syncBody = z
  .object({
    after: z.number().int().min(0).default(0),
    afterMessage: z.number().int().min(0).default(0),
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

function sweep(now = Date.now()): void {
  for (const [id, room] of rooms) {
    if (room.expiresAt && room.expiresAt <= now) {
      rooms.delete(id);
      continue;
    }
    for (const [accountId, participant] of room.participants) {
      if (now - participant.lastSeen > PARTICIPANT_TIMEOUT_MS) {
        room.participants.delete(accountId);
        room.queues.delete(accountId);
      }
    }
    if (room.participants.size === 0 && !room.expiresAt) rooms.delete(id);
  }
}

function participantView(p: Participant) {
  return {
    id: p.accountId,
    displayName: p.displayName,
    avatarId: p.avatarId,
    role: p.role,
    forcedAudioOff: p.forcedAudioOff,
    forcedVideoOff: p.forcedVideoOff,
  };
}

function roomSummary(room: Room) {
  return {
    id: room.id,
    name: room.name,
    kind: room.kind,
    createdBy: room.createdBy,
    count: room.participants.size,
    max: MAX_PARTICIPANTS,
    locked: room.passwordHash !== null,
    participants: [...room.participants.values()].map(participantView),
  };
}

async function blockedWithAny(
  db: NetworkDb,
  accountId: number,
  others: number[],
): Promise<boolean> {
  for (const otherId of others) {
    const rows = await db
      .select({ id: networkBlocks.id })
      .from(networkBlocks)
      .where(
        or(
          and(
            eq(networkBlocks.blockerId, accountId),
            eq(networkBlocks.blockedId, otherId),
          ),
          and(
            eq(networkBlocks.blockerId, otherId),
            eq(networkBlocks.blockedId, accountId),
          ),
        ),
      )
      .limit(1);
    if (rows.length > 0) return true;
  }
  return false;
}

function hashPassword(password: string, salt: Buffer): Buffer {
  return scryptSync(password, salt, 32);
}

function passwordMatches(room: Room, password: string | undefined): boolean {
  if (!room.passwordHash || !room.passwordSalt) return true;
  const candidate = hashPassword(password ?? "", room.passwordSalt);
  // Uzunluk farkı timingSafeEqual'ı fırlatır; eşit uzunlukta karşılaştırma yapılır.
  if (candidate.length !== room.passwordHash.length) return false;
  return timingSafeEqual(candidate, room.passwordHash);
}

function addParticipant(room: Room, account: NetworkAccount): void {
  room.participants.set(account.id, {
    accountId: account.id,
    displayName: account.displayName,
    avatarId: account.avatarId ?? null,
    role: account.role,
    lastSeen: Date.now(),
    forcedAudioOff: false,
    forcedVideoOff: false,
  });
  if (!room.queues.has(account.id)) room.queues.set(account.id, []);
}

export function startDirectCallRoom(
  caller: NetworkAccount,
  recipientId: number,
  kind: "voice" | "video",
) {
  sweep();
  if (rooms.size >= MAX_ROOMS) throw new Error("too_many_rooms");
  const now = Date.now();
  const room: Room = {
    id: randomBytes(6).toString("hex"),
    name: kind === "video" ? "Birebir görüntülü arama" : "Birebir sesli arama",
    kind,
    createdBy: caller.id,
    createdAt: now,
    participants: new Map(),
    queues: new Map(),
    nextSignalId: 1,
    passwordSalt: null,
    passwordHash: null,
    failures: new Map(),
    messages: [],
    nextMessageId: 1,
    allowedAccounts: new Set([caller.id, recipientId]),
    expiresAt: now + 60_000,
  };
  addParticipant(room, caller);
  rooms.set(room.id, room);
  return roomSummary(room);
}

export function registerRoomRoutes(router: Router, deps: RoomRouteDeps): void {
  const { authenticate, requireDb, fail } = deps;
  const limiter = makeLimiter(60_000, 400);

  const parseOrFail = <T>(schema: z.ZodType<T>, value: unknown): T => {
    const result = schema.safeParse(value);
    if (!result.success) return fail(400, "invalid_input");
    return result.data;
  };

  const getRoom = (id: string): Room => {
    sweep();
    const room = rooms.get(id);
    if (!room) return fail(404, "room_not_found");
    return room;
  };

  router.get(
    "/rooms/ice-servers",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const urls = (process.env.NETWORK_TURN_URLS ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter((value) => /^turns?:/i.test(value));
      const secret = process.env.NETWORK_TURN_SHARED_SECRET?.trim();
      const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
        { urls: "stun:stun.l.google.com:19302" },
      ];
      if (urls.length && secret) {
        const expires = Math.floor(Date.now() / 1000) + 10 * 60;
        const username = `${expires}:${auth.account.id}`;
        const credential = createHmac("sha1", secret).update(username).digest("base64");
        iceServers.push({ urls, username, credential });
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({ iceServers, turnConfigured: iceServers.length > 1 });
    }),
  );

  router.get(
    "/rooms",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      sweep();
      const visible = [];
      for (const room of rooms.values()) {
        if (room.allowedAccounts && !room.allowedAccounts.has(auth.account.id)) continue;
        if (room.clubId && !["admin", "owner"].includes(auth.account.role)) {
          const membership = await requireDb().select({ id: networkClubMembers.id })
            .from(networkClubMembers)
            .where(and(eq(networkClubMembers.clubId, room.clubId), eq(networkClubMembers.accountId, auth.account.id)))
            .limit(1);
          if (!membership.length) continue;
        }
        visible.push(roomSummary(room));
      }
      res.json({ rooms: visible });
    }),
  );

  router.post(
    "/rooms",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      sweep();
      const input = parseOrFail(createBody, req.body);
      if (input.clubId && !["admin", "owner"].includes(auth.account.role)) {
        const member = await requireDb().select({ id: networkClubMembers.id })
          .from(networkClubMembers)
          .where(and(eq(networkClubMembers.clubId, input.clubId), eq(networkClubMembers.accountId, auth.account.id)))
          .limit(1);
        if (!member.length) fail(403, "club_membership_required");
      }
      if (
        input.kind === "video" &&
        !tierHasAccess(await getPremiumTier(requireDb(), auth.account), "netter")
      )
        fail(403, "premium_room_required");
      if (rooms.size >= MAX_ROOMS) fail(429, "too_many_rooms");
      const room: Room = {
        id: randomBytes(6).toString("hex"),
        name: input.name,
        kind: input.kind,
        createdBy: auth.account.id,
        createdAt: Date.now(),
        participants: new Map(),
        queues: new Map(),
        nextSignalId: 1,
        passwordSalt: null,
        passwordHash: null,
        failures: new Map(),
        messages: [],
        nextMessageId: 1,
        ...(input.clubId ? { clubId: input.clubId } : {}),
      };
      if (input.password) {
        room.passwordSalt = randomBytes(16);
        room.passwordHash = hashPassword(input.password, room.passwordSalt);
      }
      addParticipant(room, auth.account);
      rooms.set(room.id, room);
      res.status(201).json({ room: roomSummary(room) });
    }),
  );

  router.post(
    "/rooms/:id/join",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id));
      if (!room.participants.has(auth.account.id)) {
        if (room.allowedAccounts && !room.allowedAccounts.has(auth.account.id))
          fail(403, "call_invitation_required");
        if (room.clubId && !["admin", "owner"].includes(auth.account.role)) {
          const member = await requireDb().select({ id: networkClubMembers.id })
            .from(networkClubMembers)
            .where(and(eq(networkClubMembers.clubId, room.clubId), eq(networkClubMembers.accountId, auth.account.id)))
            .limit(1);
          if (!member.length) fail(403, "club_membership_required");
        }
        const input = parseOrFail(joinBody, req.body ?? {});
        if (room.passwordHash) {
          const now = Date.now();
          const record = room.failures.get(auth.account.id);
          if (record && record.resetAt > now && record.count >= MAX_PASSWORD_FAILURES)
            fail(429, "too_many_attempts");
          if (!passwordMatches(room, input.password)) {
            // Parola denemeleri hem oda hem hesap başına sayılır; oda silinip
            // yeniden oluşturulsa bile sayaç sıfırlanmaz.
            const fresh = !record || record.resetAt <= now;
            room.failures.set(auth.account.id, {
              count: fresh ? 1 : record.count + 1,
              resetAt: fresh ? now + 600_000 : record.resetAt,
            });
            if (
              !consumeRateLimitBucket(
                globalPasswordFailures,
                `room:${auth.account.id}`,
                now,
                600_000,
                MAX_PASSWORD_FAILURES * 3,
              )
            )
              fail(429, "too_many_attempts");
            fail(403, "wrong_password");
          }
          room.failures.delete(auth.account.id);
        }
        if (room.participants.size >= MAX_PARTICIPANTS) fail(409, "room_full");
        if (
          await blockedWithAny(requireDb(), auth.account.id, [
            ...room.participants.keys(),
          ])
        )
          fail(403, "blocked");
        addParticipant(room, auth.account);
        if (room.allowedAccounts) room.expiresAt = undefined;
      } else {
        room.participants.get(auth.account.id)!.lastSeen = Date.now();
      }
      res.json({ room: roomSummary(room) });
    }),
  );

  router.post(
    "/rooms/:id/leave",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      sweep();
      const room = rooms.get(String(req.params.id));
      if (room) {
        room.participants.delete(auth.account.id);
        room.queues.delete(auth.account.id);
        if (room.participants.size === 0 && !room.expiresAt) rooms.delete(room.id);
      }
      res.json({ ok: true });
    }),
  );

  router.post(
    "/rooms/:id/close",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id));
      if (room.createdBy !== auth.account.id && !["admin", "owner"].includes(auth.account.role)) fail(403, "room_owner_required");
      rooms.delete(room.id);
      res.json({ ok: true });
    }),
  );

  router.get(
    "/rooms/:id/highlights",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const roomId = String(req.params.id ?? "");
      sweep();
      const room = rooms.get(roomId);
      if (room && !room.participants.has(auth.account.id)) fail(403, "room_participant_required");
      const rows = await requireDb().select({
        id: networkRoomHighlights.id,
        roomId: networkRoomHighlights.roomId,
        creatorId: networkRoomHighlights.creatorId,
        creatorName: networkAccounts.displayName,
        title: networkRoomHighlights.title,
        body: networkRoomHighlights.body,
        createdAt: networkRoomHighlights.createdAt,
      }).from(networkRoomHighlightMembers)
        .innerJoin(networkRoomHighlights, eq(networkRoomHighlightMembers.highlightId, networkRoomHighlights.id))
        .innerJoin(networkAccounts, eq(networkRoomHighlights.creatorId, networkAccounts.id))
        .where(and(eq(networkRoomHighlights.roomId, roomId), eq(networkRoomHighlightMembers.accountId, auth.account.id)))
        .orderBy(networkRoomHighlights.id);
      res.json({ highlights: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
    }),
  );

  router.post(
    "/rooms/:id/highlights",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id ?? ""));
      if (!room.participants.has(auth.account.id)) fail(403, "room_participant_required");
      const parsed = parseOrFail(highlightBody, req.body);
      const db = requireDb();
      const highlightId = await db.transaction(async (tx) => {
        const inserted = await tx.insert(networkRoomHighlights).values({
          roomId: room.id,
          creatorId: auth.account.id,
          clubId: room.clubId ?? null,
          title: parsed.title,
          body: parsed.body,
        });
        const id = Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0);
        if (!id) fail(500, "room_highlight_create_failed");
        await tx.insert(networkRoomHighlightMembers).values(
          [...room.participants.keys()].map((accountId) => ({ highlightId: id, accountId })),
        );
        return id;
      });
      res.status(201).json({ highlightId });
    }),
  );

  router.post(
    "/rooms/:id/participants/:accountId/kick",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id));
      if (room.createdBy !== auth.account.id && !["admin", "owner"].includes(auth.account.role)) fail(403, "room_owner_required");
      const targetId = Number(req.params.accountId);
      if (!Number.isSafeInteger(targetId) || targetId <= 0 || targetId === auth.account.id)
        fail(400, "invalid_participant");
      const target = await requireDb()
        .select({ id: networkAccounts.id, role: networkAccounts.role })
        .from(networkAccounts)
        .where(eq(networkAccounts.id, targetId))
        .limit(1);
      if (!target.length || !room.participants.has(targetId))
        fail(404, "participant_not_found");
      if (target[0].role === "owner" || (target[0].role !== "member" && !["admin", "owner"].includes(auth.account.role)))
        fail(403, "cannot_remove_staff");
      room.participants.delete(targetId);
      room.queues.delete(targetId);
      res.json({ ok: true });
    }),
  );

  router.patch(
    "/rooms/:id/participants/:accountId/media",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id));
      if (room.createdBy !== auth.account.id && !["admin", "owner"].includes(auth.account.role)) fail(403, "room_owner_required");
      const targetId = Number(req.params.accountId);
      if (!Number.isSafeInteger(targetId) || targetId <= 0 || targetId === auth.account.id)
        fail(400, "invalid_participant");
      const input = parseOrFail(participantMediaBody, req.body);
      const target = await requireDb()
        .select({ id: networkAccounts.id, role: networkAccounts.role })
        .from(networkAccounts)
        .where(eq(networkAccounts.id, targetId))
        .limit(1);
      const participant = room.participants.get(targetId);
      if (!target.length) fail(404, "participant_not_found");
      if (!participant) {
        fail(404, "participant_not_found");
        return;
      }
      if (target[0].role === "owner" || (target[0].role !== "member" && !["admin", "owner"].includes(auth.account.role)))
        fail(403, "cannot_moderate_staff");
      if (input.audioOff !== undefined) participant.forcedAudioOff = input.audioOff;
      if (input.videoOff !== undefined) participant.forcedVideoOff = input.videoOff;
      res.json({ participant: participantView(participant) });
    }),
  );

  router.post(
    "/rooms/:id/messages",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id));
      const me = room.participants.get(auth.account.id);
      if (!me) return fail(403, "not_in_room");
      const input = parseOrFail(messageBody, req.body);
      me.lastSeen = Date.now();
      room.messages.push({
        id: room.nextMessageId++,
        from: auth.account.id,
        name: me.displayName,
        text: input.text,
        at: Date.now(),
      });
      if (room.messages.length > MAX_MESSAGES) room.messages.shift();
      res.status(201).json({ ok: true });
    }),
  );

  // Tek istekte hem giden sinyalleri bırakır hem gelenleri alır (rate limit dostu).
  router.post(
    "/rooms/:id/sync",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const room = getRoom(String(req.params.id));
      const me = room.participants.get(auth.account.id);
      if (!me) return fail(403, "not_in_room");
      const input = parseOrFail(syncBody, req.body);
      me.lastSeen = Date.now();

      for (const signal of input.signals) {
        if (signal.to === auth.account.id) continue;
        if (!room.participants.has(signal.to)) continue;
        const queue = room.queues.get(signal.to) ?? [];
        if (queue.length >= MAX_QUEUE) queue.shift();
        queue.push({
          id: room.nextSignalId++,
          from: auth.account.id,
          to: signal.to,
          type: signal.type,
          payload: signal.payload,
        });
        room.queues.set(signal.to, queue);
      }

      // Alındı bildirimi: `after` ve öncesi silinir, sonrası teslim edilir.
      const queue = (room.queues.get(auth.account.id) ?? []).filter(
        (s) => s.id > input.after,
      );
      room.queues.set(auth.account.id, queue);
      const messages = room.messages.filter((m) => m.id > input.afterMessage);
      res.json({
        messages,
        participants: [...room.participants.values()].map(participantView),
        signals: queue.map((s) => ({
          id: s.id,
          from: s.from,
          type: s.type,
          payload: s.payload,
        })),
      });
    }),
  );
}

/** Yalnızca testler için. */
export function resetRoomsForTests(): void {
  rooms.clear();
}
