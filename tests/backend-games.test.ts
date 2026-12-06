import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { WebSocket } from "ws";
import { afterEach, describe, expect, it } from "vitest";
import {
  registerGameRoutes,
  resetGameRoomsForTests,
} from "../server/network/games";

const servers: ReturnType<typeof createServer>[] = [];

function makeServer() {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  const db = {
    select() {
      const query = {
        from() {
          return query;
        },
        innerJoin() {
          return query;
        },
        where() {
          return query;
        },
        orderBy() {
          return query;
        },
        limit: async () => [],
      };
      return query;
    },
    insert() {
      return {
        values() {
          return {
            onDuplicateKeyUpdate: async () => undefined,
          };
        },
      };
    },
  };
  const runtime = registerGameRoutes(router, {
    authenticate: async (req) => {
      const id = Number(req.headers["x-test-user"]);
      if (!id) throw Object.assign(new Error("auth"), { status: 401 });
      return {
        account: { id, displayName: `User ${id}`, role: "member" },
      };
    },
    requireDb: () => db as never,
    fail: (status, code) => {
      throw Object.assign(new Error(code), { status, code });
    },
  });
  router.use(
    (
      error: any,
      _req: express.Request,
      res: express.Response,
      _next: unknown,
    ) => {
      res.status(error.status ?? 500).json({ error: error.code ?? "error" });
    },
  );
  app.use("/api/network", router);
  const server = createServer(app);
  runtime.attach(server);
  servers.push(server);
  return server;
}

async function postJson(
  base: string,
  user: number,
  path: string,
  body: unknown,
) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-test-user": String(user),
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, json: (await response.json()) as any };
}

async function openGameSocket(base: string, ticket: string) {
  const socket = new WebSocket(
    `${base.replace(/^http/, "ws")}/api/network/games/live`,
    ["network-game", `ticket.${ticket}`],
  );
  const messages: any[] = [];
  socket.on("message", (data) => messages.push(JSON.parse(data.toString())));
  await new Promise<void>((resolve, reject) => {
    socket.once("open", resolve);
    socket.once("error", reject);
  });
  return {
    socket,
    waitFor(predicate: (message: any) => boolean) {
      const existing = messages.find(predicate);
      if (existing) return Promise.resolve(existing);
      return new Promise<any>((resolve) => {
        const handler = (data: Buffer) => {
          const message = JSON.parse(data.toString());
          if (!predicate(message)) return;
          socket.off("message", handler);
          resolve(message);
        };
        socket.on("message", handler);
      });
    },
  };
}

afterEach(async () => {
  resetGameRoomsForTests();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          if (!server.listening) return resolve();
          server.close(() => resolve());
        }),
    ),
  );
});

describe("real-time Tabu rooms", () => {
  it("accepts bounded scores and serves per-game leaderboards", async () => {
    const server = makeServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const saved = await postJson(
      base,
      1,
      "/api/network/games/network-race/score",
      { score: 60, durationSeconds: 10 },
    );
    const rejected = await postJson(
      base,
      1,
      "/api/network/games/network-race/score",
      { score: 3000, durationSeconds: 5 },
    );
    const leaderboard = await fetch(
      `${base}/api/network/games/leaderboard?game=network-race`,
      { headers: { "x-test-user": "1" } },
    );

    expect(saved.status).toBe(200);
    expect(saved.json).toMatchObject({
      saved: true,
      game: "network-race",
      score: 60,
    });
    expect(rejected.status).toBe(400);
    expect((await leaderboard.json()).leaderboard).toEqual([]);
  });

  it("does not allow a non-member to create a club room", async () => {
    const server = makeServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const response = await postJson(base, 1, "/api/network/games/tabu/rooms", {
      mode: "club",
      clubId: 99,
      rounds: 1,
      category: "Tümü",
    });

    expect(response.status).toBe(403);
    expect(response.json.error).toBe("club_membership_required");
  });

  it("authenticates tickets and keeps the active card private to the narrator", async () => {
    const server = makeServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const created = await postJson(base, 1, "/api/network/games/tabu/rooms", {
      mode: "team",
      rounds: 1,
      category: "Tümü",
    });
    expect(created.status).toBe(201);
    const host = await openGameSocket(base, created.json.ticket);
    const replayStatus = await new Promise<number>((resolve) => {
      const replay = new WebSocket(
        `${base.replace(/^http/, "ws")}/api/network/games/live`,
        ["network-game", `ticket.${created.json.ticket}`],
      );
      replay.once("unexpected-response", (_request, response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
      replay.once("error", () => resolve(0));
    });
    expect(replayStatus).toBe(401);

    const joined = await postJson(
      base,
      2,
      "/api/network/games/tabu/rooms/join",
      {
        code: created.json.room.code,
      },
    );
    expect(joined.status).toBe(201);
    const guest = await openGameSocket(base, joined.json.ticket);

    try {
      host.socket.send(JSON.stringify({ type: "start" }));
      const hostTurn = await host.waitFor(
        (message) =>
          message.type === "state" && message.room.stage === "playing",
      );
      const guestTurn = await guest.waitFor(
        (message) =>
          message.type === "state" && message.room.stage === "playing",
      );
      expect(hostTurn.room.card).toEqual(
        expect.objectContaining({ word: expect.any(String) }),
      );
      expect(guestTurn.room.card).toBeNull();

      guest.socket.send(JSON.stringify({ type: "card", result: "correct" }));
      const rejected = await guest.waitFor(
        (message) =>
          message.type === "error" && message.error === "narrator_only",
      );
      expect(rejected.error).toBe("narrator_only");

      await new Promise((resolve) => setTimeout(resolve, 130));
      host.socket.send(JSON.stringify({ type: "card", result: "correct" }));
      const updated = await host.waitFor(
        (message) =>
          message.type === "state" &&
          message.room.stage === "playing" &&
          message.room.scores.A === 1,
      );
      expect(updated.room.scores.A).toBe(1);
    } finally {
      host.socket.close();
      guest.socket.close();
    }
  });
});
