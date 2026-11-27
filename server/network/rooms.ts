import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler, Response, Router } from "express";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { networkBlocks, type NetworkAccount } from "../../drizzle/schema";
import type { NetworkDb } from "./db";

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
  lastSeen: number;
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
};

const rooms = new Map<string, Room>();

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
  })
  .strict();
const joinBody = z.object({ password: z.string().max(64).optional() }).strict();
const messageBody = z
  .object({ text: z.string().trim().min(1).max(1000) })
  .strict();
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
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip ?? "unknown"}:${req.method}:${req.path}`;
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    next();
  };
}

function sweep(now = Date.now()): void {
  for (const [id, room] of rooms) {
    for (const [accountId, participant] of room.participants) {
      if (now - participant.lastSeen > PARTICIPANT_TIMEOUT_MS) {
        room.participants.delete(accountId);
        room.queues.delete(accountId);
      }
    }
    if (room.participants.size === 0) rooms.delete(id);
  }
}

function participantView(p: Participant) {
  return { id: p.accountId, displayName: p.displayName, avatarId: p.avatarId };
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
  if (!password) return false;
  return timingSafeEqual(
    hashPassword(password, room.passwordSalt),
    room.passwordHash,
  );
}

function addParticipant(room: Room, account: NetworkAccount): void {
  room.participants.set(account.id, {
    accountId: account.id,
    displayName: account.displayName,
    avatarId: account.avatarId ?? null,
    lastSeen: Date.now(),
  });
  if (!room.queues.has(account.id)) room.queues.set(account.id, []);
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
    "/rooms",
    limiter,
    asyncRoute(async (req, res) => {
      await authenticate(req);
      sweep();
      res.json({ rooms: [...rooms.values()].map(roomSummary) });
    }),
  );

  router.post(
    "/rooms",
    limiter,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      sweep();
      const input = parseOrFail(createBody, req.body);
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
        const input = parseOrFail(joinBody, req.body ?? {});
        if (room.passwordHash) {
          const now = Date.now();
          const record = room.failures.get(auth.account.id);
          if (record && record.resetAt > now && record.count >= MAX_PASSWORD_FAILURES)
            fail(429, "too_many_attempts");
          if (!passwordMatches(room, input.password)) {
            const fresh = !record || record.resetAt <= now;
            room.failures.set(auth.account.id, {
              count: fresh ? 1 : record.count + 1,
              resetAt: fresh ? now + 600_000 : record.resetAt,
            });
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
        if (room.participants.size === 0) rooms.delete(room.id);
      }
      res.json({ ok: true });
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
