import { randomBytes } from "node:crypto";
import type { IncomingMessage, Server } from "node:http";
import type { Request, RequestHandler, Response, Router } from "express";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";
import {
  networkAccounts,
  networkBlocks,
  networkClubMembers,
  networkGameScores,
} from "../../drizzle/schema";
import {
  getTabuDeck,
  TABU_CATEGORIES,
  type TabuCard,
} from "../../shared/game-decks";
import type { NetworkDb } from "./db";

type GameId = "yilan" | "tabu" | "network-race";
type GameMode = "team" | "club";
type Team = "A" | "B";
type Stage = "lobby" | "playing" | "finished";

type GameAuth = {
  account: {
    id: number;
    displayName: string;
    role: "member" | "moderator" | "admin" | "owner";
  };
};

type GameRouteDeps = {
  authenticate: (req: Request) => Promise<GameAuth>;
  requireDb: () => NetworkDb;
  fail: (status: number, code: string) => never;
};

type Player = {
  accountId: number;
  displayName: string;
  team: Team;
  joinedAt: number;
};

type GameRoom = {
  id: string;
  code: string;
  mode: GameMode;
  clubId: number | null;
  hostId: number;
  createdAt: number;
  lastActivityAt: number;
  rounds: 1 | 2;
  category: string;
  stage: Stage;
  players: Map<number, Player>;
  scores: [number, number];
  deck: TabuCard[];
  cardIndex: number;
  turnIndex: number;
  narratorId: number | null;
  currentCard: TabuCard | null;
  deadlineAt: number | null;
  scoreSaveState: "pending" | "saved" | "failed";
  lastActionAt: Map<number, number>;
  timer: ReturnType<typeof setTimeout> | null;
  connections: Map<number, WebSocket>;
};

type SocketTicket = { roomId: string; accountId: number; expiresAt: number };
type GameRuntime = { attach: (server: Server) => void };

const GAME_RULES: Record<GameId, { maxScore: number; maxPerSecond: number }> = {
  yilan: { maxScore: 30_000, maxPerSecond: 30 },
  tabu: { maxScore: 150, maxPerSecond: 4 },
  "network-race": { maxScore: 3_000, maxPerSecond: 35 },
};
const MAX_ROOMS = 80;
const MAX_PLAYERS = 12;
const ROOM_TTL_MS = 30 * 60_000;
const TICKET_TTL_MS = 30_000;
const TURN_MS = 45_000;

const rooms = new Map<string, GameRoom>();
const tickets = new Map<string, SocketTicket>();
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const gameIdSchema = z.enum(["yilan", "tabu", "network-race"]);
const leaderboardQuery = z.object({
  game: gameIdSchema,
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
const scoreBody = z
  .object({
    score: z.number().int().min(0).max(30_000),
    durationSeconds: z.number().int().min(5).max(3_600),
  })
  .strict();
const createRoomBody = z
  .object({
    mode: z.enum(["team", "club"]),
    clubId: z.number().int().positive().optional(),
    rounds: z.union([z.literal(1), z.literal(2)]).default(1),
    category: z.enum(["Tümü", ...TABU_CATEGORIES]).default("Tümü"),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.mode === "club" && !value.clubId) {
      context.addIssue({
        code: "custom",
        path: ["clubId"],
        message: "Club mode requires a club.",
      });
    }
    if (value.mode === "team" && value.clubId) {
      context.addIssue({
        code: "custom",
        path: ["clubId"],
        message: "Team mode cannot be attached to a club.",
      });
    }
  });
const joinRoomBody = z
  .object({
    code: z.string().trim().min(6).max(12),
    team: z.enum(["A", "B"]).optional(),
  })
  .strict();
const socketMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start") }).strict(),
  z.object({ type: z.literal("team"), team: z.enum(["A", "B"]) }).strict(),
  z
    .object({
      type: z.literal("card"),
      result: z.enum(["correct", "forbidden", "pass"]),
    })
    .strict(),
]);

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function rateLimit(req: Request, limit = 60): boolean {
  const now = Date.now();
  if (rateBuckets.size > 2_000) {
    for (const [bucketKey, value] of rateBuckets) {
      if (value.resetAt <= now) rateBuckets.delete(bucketKey);
    }
  }
  const key = `${req.ip ?? "unknown"}:${req.method}`;
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count++;
  return true;
}

function routeLimiter(limit = 60): RequestHandler {
  return (req, res, next) => {
    if (!rateLimit(req, limit)) {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    next();
  };
}

function parseOrFail<T>(
  schema: z.ZodType<T>,
  value: unknown,
  fail: GameRouteDeps["fail"],
): T {
  const result = schema.safeParse(value);
  if (!result.success) return fail(400, "invalid_input");
  return result.data;
}

function sweepRooms(now = Date.now()): void {
  for (const [id, room] of rooms) {
    if (now - room.lastActivityAt <= ROOM_TTL_MS) continue;
    if (room.timer) clearTimeout(room.timer);
    for (const socket of room.connections.values()) {
      if (socket.readyState === WebSocket.OPEN)
        socket.close(1001, "room_expired");
    }
    rooms.delete(id);
  }
  for (const [ticket, value] of tickets) {
    if (value.expiresAt <= now) tickets.delete(ticket);
  }
}

function findRoomByCode(code: string): GameRoom | undefined {
  const normalized = code.toUpperCase();
  return [...rooms.values()].find((room) => room.code === normalized);
}

function roomState(room: GameRoom, accountId: number) {
  const player = room.players.get(accountId);
  if (!player) return null;
  const team: Team | null = room.turnIndex % 2 === 0 ? "A" : "B";
  const narrator = room.narratorId === accountId;
  return {
    id: room.id,
    code: room.code,
    mode: room.mode,
    clubId: room.clubId,
    hostId: room.hostId,
    stage: room.stage,
    rounds: room.rounds,
    turn: room.stage === "playing" ? Math.floor(room.turnIndex / 2) + 1 : 0,
    totalTurns: room.rounds * 2,
    turnTeam: room.stage === "playing" ? team : null,
    narratorId: room.narratorId,
    deadlineAt: room.deadlineAt,
    players: [...room.players.values()].map((entry) => ({
      accountId: entry.accountId,
      displayName: entry.displayName,
      team: entry.team,
      isHost: entry.accountId === room.hostId,
    })),
    myTeam: player.team,
    isHost: accountId === room.hostId,
    scores: { A: room.scores[0], B: room.scores[1] },
    card:
      narrator && room.currentCard
        ? {
            category: room.currentCard.category,
            word: room.currentCard.word,
            forbidden: room.currentCard.forbidden,
          }
        : null,
    scoreSaveState: room.scoreSaveState,
  };
}

function broadcastRoom(room: GameRoom): void {
  for (const [accountId, socket] of room.connections) {
    if (socket.readyState !== WebSocket.OPEN) continue;
    const state = roomState(room, accountId);
    if (state) socket.send(JSON.stringify({ type: "state", room: state }));
  }
}

function getNarrator(room: GameRoom, team: Team): Player | undefined {
  const players = [...room.players.values()]
    .filter((player) => player.team === team)
    .sort((left, right) => left.joinedAt - right.joinedAt);
  if (!players.length) return undefined;
  const round = Math.floor(room.turnIndex / 2);
  return players[round % players.length];
}

function shuffleCards(cards: TabuCard[]): TabuCard[] {
  const result = [...cards];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

async function saveTabuScores(
  room: GameRoom,
  deps: GameRouteDeps,
): Promise<void> {
  if (room.scoreSaveState !== "pending") return;
  room.scoreSaveState = "failed";
  try {
    const values = [...room.players.values()].map((player) => {
      const points = room.scores[player.team === "A" ? 0 : 1];
      return {
        game: "tabu",
        accountId: player.accountId,
        bestScore: points,
        totalPoints: points,
        gamesPlayed: 1,
      };
    });
    if (values.length) {
      await deps
        .requireDb()
        .insert(networkGameScores)
        .values(values)
        .onDuplicateKeyUpdate({
          set: {
            bestScore: sql`GREATEST(${networkGameScores.bestScore}, VALUES(${networkGameScores.bestScore}))`,
            totalPoints: sql`${networkGameScores.totalPoints} + VALUES(${networkGameScores.totalPoints})`,
            gamesPlayed: sql`${networkGameScores.gamesPlayed} + 1`,
            updatedAt: new Date(),
          },
        });
    }
    room.scoreSaveState = "saved";
  } catch (error) {
    console.error("[games] Tabu score persistence failed", {
      code:
        error && typeof error === "object" && "code" in error
          ? String(error.code)
          : "unknown",
    });
  }
}

async function finishTurn(room: GameRoom, deps: GameRouteDeps): Promise<void> {
  if (room.stage !== "playing") return;
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
  room.currentCard = null;
  room.narratorId = null;
  room.turnIndex++;
  if (room.turnIndex >= room.rounds * 2) {
    room.stage = "finished";
    room.deadlineAt = null;
    await saveTabuScores(room, deps);
    broadcastRoom(room);
    return;
  }
  startTurn(room, deps);
}

function startTurn(room: GameRoom, deps: GameRouteDeps): void {
  const team: Team = room.turnIndex % 2 === 0 ? "A" : "B";
  const speaker = getNarrator(room, team);
  if (!speaker) {
    void finishTurn(room, deps);
    return;
  }
  room.narratorId = speaker.accountId;
  room.currentCard = room.deck[room.cardIndex] ?? null;
  if (!room.currentCard) {
    room.deck = shuffleCards(getTabuDeck(room.category));
    room.cardIndex = 0;
    room.currentCard = room.deck[0] ?? null;
  }
  room.deadlineAt = Date.now() + TURN_MS;
  room.lastActivityAt = Date.now();
  room.timer = setTimeout(() => {
    void finishTurn(room, deps);
  }, TURN_MS);
  room.timer.unref?.();
  broadcastRoom(room);
}

async function startMatch(
  room: GameRoom,
  accountId: number,
  deps: GameRouteDeps,
): Promise<void> {
  if (room.hostId !== accountId || room.stage !== "lobby") return;
  if (
    ![...room.players.values()].some((player) => player.team === "A") ||
    ![...room.players.values()].some((player) => player.team === "B")
  ) {
    return;
  }
  room.stage = "playing";
  room.scores = [0, 0];
  room.turnIndex = 0;
  room.cardIndex = 0;
  room.deck = shuffleCards(getTabuDeck(room.category));
  room.scoreSaveState = "pending";
  startTurn(room, deps);
}

function issueTicket(room: GameRoom, accountId: number): string {
  const ticket = randomBytes(32).toString("base64url");
  tickets.set(ticket, {
    roomId: room.id,
    accountId,
    expiresAt: Date.now() + TICKET_TTL_MS,
  });
  return ticket;
}

function consumeTicket(ticket: string): SocketTicket | undefined {
  const value = tickets.get(ticket);
  tickets.delete(ticket);
  if (!value || value.expiresAt <= Date.now()) return undefined;
  return value;
}

async function isClubMember(
  db: NetworkDb,
  clubId: number,
  accountId: number,
): Promise<boolean> {
  const members = await db
    .select({ id: networkClubMembers.id })
    .from(networkClubMembers)
    .where(
      and(
        eq(networkClubMembers.clubId, clubId),
        eq(networkClubMembers.accountId, accountId),
      ),
    )
    .limit(1);
  return members.length > 0;
}

async function hasBlockedParticipant(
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
    if (rows.length) return true;
  }
  return false;
}

function accountCanSkipMembership(account: GameAuth["account"]): boolean {
  return account.role === "admin" || account.role === "owner";
}

export function registerGameRoutes(
  router: Router,
  deps: GameRouteDeps,
): GameRuntime {
  router.get(
    "/games/leaderboard",
    routeLimiter(),
    asyncRoute(async (req, res) => {
      await deps.authenticate(req);
      const query = parseOrFail(
        leaderboardQuery,
        { game: req.query.game, limit: req.query.limit },
        deps.fail,
      );
      const rows = await deps
        .requireDb()
        .select({
          accountId: networkGameScores.accountId,
          displayName: networkAccounts.displayName,
          username: networkAccounts.username,
          bestScore: networkGameScores.bestScore,
          totalPoints: networkGameScores.totalPoints,
          gamesPlayed: networkGameScores.gamesPlayed,
        })
        .from(networkGameScores)
        .innerJoin(
          networkAccounts,
          eq(networkGameScores.accountId, networkAccounts.id),
        )
        .where(
          and(
            eq(networkGameScores.game, query.game),
            eq(networkAccounts.disabled, false),
          ),
        )
        .orderBy(
          desc(networkGameScores.totalPoints),
          desc(networkGameScores.bestScore),
          networkGameScores.accountId,
        )
        .limit(query.limit);
      res.json({ leaderboard: rows });
    }),
  );

  router.get(
    "/games/yilan/leaderboard",
    routeLimiter(),
    asyncRoute(async (req, res) => {
      req.query.game = "yilan";
      req.query.limit ??= "10";
      const query = parseOrFail(
        leaderboardQuery,
        { game: "yilan", limit: req.query.limit ?? "20" },
        deps.fail,
      );
      await deps.authenticate(req);
      const rows = await deps
        .requireDb()
        .select({
          accountId: networkGameScores.accountId,
          displayName: networkAccounts.displayName,
          username: networkAccounts.username,
          bestScore: networkGameScores.bestScore,
          totalPoints: networkGameScores.totalPoints,
          gamesPlayed: networkGameScores.gamesPlayed,
        })
        .from(networkGameScores)
        .innerJoin(
          networkAccounts,
          eq(networkGameScores.accountId, networkAccounts.id),
        )
        .where(
          and(
            eq(networkGameScores.game, query.game),
            eq(networkAccounts.disabled, false),
          ),
        )
        .orderBy(
          desc(networkGameScores.totalPoints),
          desc(networkGameScores.bestScore),
          networkGameScores.accountId,
        )
        .limit(query.limit);
      res.json({ leaderboard: rows });
    }),
  );

  router.post(
    "/games/:game/score",
    routeLimiter(20),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      const game = parseOrFail(gameIdSchema, req.params.game, deps.fail);
      if (game === "tabu")
        return deps.fail(403, "tabu_scores_are_match_managed");
      const input = parseOrFail(scoreBody, req.body, deps.fail);
      const rules = GAME_RULES[game];
      if (
        input.score < 10 ||
        input.score > rules.maxScore ||
        input.score % 10 !== 0 ||
        input.score > input.durationSeconds * rules.maxPerSecond
      ) {
        return deps.fail(400, "invalid_game_score");
      }

      const db = deps.requireDb();
      const [previous] = await db
        .select({ updatedAt: networkGameScores.updatedAt })
        .from(networkGameScores)
        .where(
          and(
            eq(networkGameScores.game, game),
            eq(networkGameScores.accountId, auth.account.id),
          ),
        )
        .limit(1);
      if (previous && Date.now() - previous.updatedAt.getTime() < 10_000) {
        return deps.fail(429, "game_score_cooldown");
      }
      await db
        .insert(networkGameScores)
        .values({
          game,
          accountId: auth.account.id,
          bestScore: input.score,
          totalPoints: input.score,
          gamesPlayed: 1,
        })
        .onDuplicateKeyUpdate({
          set: {
            bestScore: sql`GREATEST(${networkGameScores.bestScore}, ${input.score})`,
            totalPoints: sql`${networkGameScores.totalPoints} + ${input.score}`,
            gamesPlayed: sql`${networkGameScores.gamesPlayed} + 1`,
            updatedAt: new Date(),
          },
        });
      res.json({ saved: true, game, score: input.score });
    }),
  );

  router.get(
    "/games/tabu/rooms",
    routeLimiter(),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      sweepRooms();
      const requestedClubId = req.query.clubId
        ? Number(req.query.clubId)
        : null;
      if (
        requestedClubId &&
        (!Number.isSafeInteger(requestedClubId) || requestedClubId <= 0)
      ) {
        return deps.fail(400, "invalid_club");
      }
      const visible: ReturnType<typeof roomListItem>[] = [];
      for (const room of rooms.values()) {
        if (room.stage === "finished") continue;
        if (requestedClubId && room.clubId !== requestedClubId) continue;
        if (room.clubId && !accountCanSkipMembership(auth.account)) {
          if (
            !(await isClubMember(
              deps.requireDb(),
              room.clubId,
              auth.account.id,
            ))
          )
            continue;
        }
        visible.push(roomListItem(room));
      }
      res.json({ rooms: visible });
    }),
  );

  router.post(
    "/games/tabu/rooms",
    routeLimiter(20),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      const input = parseOrFail(createRoomBody, req.body, deps.fail);
      sweepRooms();
      if (rooms.size >= MAX_ROOMS) return deps.fail(429, "too_many_game_rooms");
      if (input.clubId && !accountCanSkipMembership(auth.account)) {
        if (
          !(await isClubMember(deps.requireDb(), input.clubId, auth.account.id))
        ) {
          return deps.fail(403, "club_membership_required");
        }
      }
      const now = Date.now();
      const id = randomBytes(8).toString("hex");
      let code = randomBytes(4).toString("hex").toUpperCase();
      while (findRoomByCode(code)) {
        code = randomBytes(4).toString("hex").toUpperCase();
      }
      const room: GameRoom = {
        id,
        code,
        mode: input.mode,
        clubId: input.clubId ?? null,
        hostId: auth.account.id,
        createdAt: now,
        lastActivityAt: now,
        rounds: input.rounds,
        category: input.category,
        stage: "lobby",
        players: new Map([
          [
            auth.account.id,
            {
              accountId: auth.account.id,
              displayName: auth.account.displayName,
              team: "A",
              joinedAt: now,
            },
          ],
        ]),
        scores: [0, 0],
        deck: [],
        cardIndex: 0,
        turnIndex: 0,
        narratorId: null,
        currentCard: null,
        deadlineAt: null,
        scoreSaveState: "pending",
        lastActionAt: new Map(),
        timer: null,
        connections: new Map(),
      };
      rooms.set(room.id, room);
      res.status(201).json({
        room: roomListItem(room),
        ticket: issueTicket(room, auth.account.id),
      });
    }),
  );

  router.post(
    "/games/tabu/rooms/join",
    routeLimiter(30),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      const input = parseOrFail(joinRoomBody, req.body, deps.fail);
      sweepRooms();
      const room = findRoomByCode(input.code);
      if (!room) return deps.fail(404, "game_room_not_found");
      if (room.stage !== "lobby") return deps.fail(409, "game_already_started");
      if (room.players.size >= MAX_PLAYERS)
        return deps.fail(409, "game_room_full");
      if (room.clubId && !accountCanSkipMembership(auth.account)) {
        if (
          !(await isClubMember(deps.requireDb(), room.clubId, auth.account.id))
        ) {
          return deps.fail(403, "club_membership_required");
        }
      }
      if (
        await hasBlockedParticipant(deps.requireDb(), auth.account.id, [
          ...room.players.keys(),
        ])
      ) {
        return deps.fail(403, "blocked_participant");
      }
      const team =
        input.team ??
        ([...room.players.values()].filter((player) => player.team === "A")
          .length <=
        [...room.players.values()].filter((player) => player.team === "B")
          .length
          ? "A"
          : "B");
      const now = Date.now();
      room.players.set(auth.account.id, {
        accountId: auth.account.id,
        displayName: auth.account.displayName,
        team,
        joinedAt: now,
      });
      room.lastActivityAt = now;
      res.status(201).json({
        room: roomListItem(room),
        ticket: issueTicket(room, auth.account.id),
      });
      broadcastRoom(room);
    }),
  );

  router.post(
    "/games/tabu/rooms/:id/ticket",
    routeLimiter(30),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      sweepRooms();
      const room = rooms.get(String(req.params.id));
      if (!room) return deps.fail(404, "game_room_not_found");
      if (!room.players.has(auth.account.id))
        return deps.fail(403, "game_room_participant_required");
      if (
        room.clubId &&
        !accountCanSkipMembership(auth.account) &&
        !(await isClubMember(deps.requireDb(), room.clubId, auth.account.id))
      ) {
        return deps.fail(403, "club_membership_required");
      }
      room.lastActivityAt = Date.now();
      res.json({ ticket: issueTicket(room, auth.account.id) });
    }),
  );

  router.post(
    "/games/tabu/rooms/:id/leave",
    routeLimiter(30),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      const room = rooms.get(String(req.params.id));
      if (!room) {
        res.json({ ok: true });
        return;
      }
      room.players.delete(auth.account.id);
      const connection = room.connections.get(auth.account.id);
      if (connection?.readyState === WebSocket.OPEN)
        connection.close(1000, "player_left");
      room.connections.delete(auth.account.id);
      if (room.hostId === auth.account.id) {
        room.hostId = [...room.players.keys()][0] ?? 0;
      }
      if (!room.players.size) {
        if (room.timer) clearTimeout(room.timer);
        rooms.delete(room.id);
      } else {
        room.lastActivityAt = Date.now();
        broadcastRoom(room);
      }
      res.json({ ok: true });
    }),
  );

  router.get(
    "/games/tabu/rooms/:id",
    routeLimiter(),
    asyncRoute(async (req, res) => {
      const auth = await deps.authenticate(req);
      sweepRooms();
      const room = rooms.get(String(req.params.id));
      if (!room) return deps.fail(404, "game_room_not_found");
      if (
        room.clubId &&
        !accountCanSkipMembership(auth.account) &&
        !(await isClubMember(deps.requireDb(), room.clubId, auth.account.id))
      ) {
        return deps.fail(403, "club_membership_required");
      }
      const state = roomState(room, auth.account.id);
      if (!state) return deps.fail(403, "game_room_participant_required");
      res.json({ room: state });
    }),
  );

  return {
    attach(server) {
      const sockets = new WebSocketServer({
        noServer: true,
        maxPayload: 2_048,
        handleProtocols(protocols) {
          return protocols.has("network-game") ? "network-game" : false;
        },
      });

      server.on("upgrade", (request, socket, head) => {
        const requestPath = new URL(request.url ?? "/", "http://localhost")
          .pathname;
        if (requestPath !== "/api/network/games/live") return;
        const protocols = parseProtocols(request);
        const ticketProtocol = protocols.find((protocol) =>
          protocol.startsWith("ticket."),
        );
        const ticket = ticketProtocol?.slice("ticket.".length) ?? "";
        const identity = ticket ? consumeTicket(ticket) : undefined;
        const room = identity ? rooms.get(identity.roomId) : undefined;
        if (!identity || !room || !room.players.has(identity.accountId)) {
          socket.write(
            "HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n",
          );
          socket.destroy();
          return;
        }

        sockets.handleUpgrade(request, socket, head, (client) => {
          const previous = room.connections.get(identity.accountId);
          if (previous?.readyState === WebSocket.OPEN) {
            previous.close(4001, "reconnected");
          }
          room.connections.set(identity.accountId, client);
          room.lastActivityAt = Date.now();
          client.send(
            JSON.stringify({
              type: "state",
              room: roomState(room, identity.accountId),
            }),
          );
          client.on("message", (data) => {
            void handleSocketMessage(
              room,
              identity.accountId,
              client,
              data.toString(),
              deps,
            );
          });
          client.on("close", () => {
            if (room.connections.get(identity.accountId) === client) {
              room.connections.delete(identity.accountId);
            }
          });
          client.on("error", (error) => {
            console.error("[games] WebSocket failed", {
              code: "game_socket_error",
              message: error.message,
            });
          });
        });
      });
    },
  };
}

function parseProtocols(request: IncomingMessage): string[] {
  const header = request.headers["sec-websocket-protocol"];
  const raw = Array.isArray(header) ? header.join(",") : (header ?? "");
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function roomListItem(room: GameRoom) {
  return {
    id: room.id,
    code: room.code,
    mode: room.mode,
    clubId: room.clubId,
    hostId: room.hostId,
    stage: room.stage,
    rounds: room.rounds,
    category: room.category,
    playerCount: room.players.size,
    maxPlayers: MAX_PLAYERS,
    players: [...room.players.values()].map((player) => ({
      accountId: player.accountId,
      displayName: player.displayName,
      team: player.team,
    })),
  };
}

async function handleSocketMessage(
  room: GameRoom,
  accountId: number,
  client: WebSocket,
  raw: string,
  deps: GameRouteDeps,
): Promise<void> {
  if (client.readyState !== WebSocket.OPEN) return;
  if (raw.length > 1_000) {
    client.close(1009, "message_too_large");
    return;
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    client.send(
      JSON.stringify({ type: "error", error: "invalid_game_message" }),
    );
    return;
  }
  const parsed = socketMessage.safeParse(value);
  if (!parsed.success) {
    client.send(
      JSON.stringify({ type: "error", error: "invalid_game_message" }),
    );
    return;
  }
  const player = room.players.get(accountId);
  if (!player) {
    client.close(1008, "not_a_player");
    return;
  }
  const now = Date.now();
  if (parsed.data.type === "card") {
    const previousActionAt = room.lastActionAt.get(accountId) ?? 0;
    if (now - previousActionAt < 120) {
      client.send(
        JSON.stringify({ type: "error", error: "game_action_too_fast" }),
      );
      return;
    }
    room.lastActionAt.set(accountId, now);
  }
  room.lastActivityAt = now;

  if (parsed.data.type === "team") {
    if (room.stage !== "lobby") {
      client.send(
        JSON.stringify({ type: "error", error: "game_already_started" }),
      );
      return;
    }
    player.team = parsed.data.team;
    broadcastRoom(room);
    return;
  }
  if (parsed.data.type === "start") {
    if (room.hostId !== accountId) {
      client.send(
        JSON.stringify({ type: "error", error: "game_host_required" }),
      );
      return;
    }
    if (room.stage !== "lobby") {
      client.send(
        JSON.stringify({ type: "error", error: "game_already_started" }),
      );
      return;
    }
    if (
      ![...room.players.values()].some((entry) => entry.team === "A") ||
      ![...room.players.values()].some((entry) => entry.team === "B")
    ) {
      client.send(
        JSON.stringify({ type: "error", error: "both_teams_required" }),
      );
      return;
    }
    await startMatch(room, accountId, deps);
    return;
  }
  if (room.stage !== "playing" || room.narratorId !== accountId) {
    client.send(JSON.stringify({ type: "error", error: "narrator_only" }));
    return;
  }
  if (parsed.data.result === "correct") {
    room.scores[room.turnIndex % 2] += 1;
  } else if (parsed.data.result === "forbidden") {
    room.scores[room.turnIndex % 2] = Math.max(
      0,
      room.scores[room.turnIndex % 2] - 1,
    );
  }
  room.cardIndex++;
  if (room.cardIndex >= room.deck.length) {
    room.deck = shuffleCards(getTabuDeck(room.category));
    room.cardIndex = 0;
  }
  room.currentCard = room.deck[room.cardIndex] ?? null;
  broadcastRoom(room);
}

export function resetGameRoomsForTests(): void {
  for (const room of rooms.values()) {
    if (room.timer) clearTimeout(room.timer);
    for (const socket of room.connections.values()) {
      if (socket.readyState === WebSocket.OPEN) socket.close();
    }
  }
  rooms.clear();
  tickets.clear();
  rateBuckets.clear();
}
