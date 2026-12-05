import { describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { registerRoomRoutes, resetRoomsForTests } from "../server/network/rooms";

// Kimlik doğrulaması test için başlıktan okunur; veritabanına dokunulmaz.
function makeApp() {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  registerRoomRoutes(router, {
    authenticate: async (req) => {
      const id = Number(req.headers["x-test-user"]);
      if (!id) throw Object.assign(new Error("auth"), { status: 401 });
      return {
        account: { id, displayName: `U${id}`, avatarId: null } as never,
      };
    },
    requireDb: () =>
      ({
        select: (projection?: Record<string, unknown>) => ({
          from: () => ({
            where: () => ({
              limit: async () =>
                projection && "tier" in projection ? [{ tier: "netter" }] : [],
            }),
          }),
        }),
      }) as never,
    fail: (status, code) => {
      throw Object.assign(new Error(code), { status, code });
    },
  });
  router.use(
    (error: any, _req: express.Request, res: express.Response, _n: unknown) => {
      res.status(error.status ?? 500).json({ error: error.code ?? "error" });
    },
  );
  app.use("/api", router);
  return app;
}

async function call(
  base: string,
  user: number,
  method: string,
  path: string,
  body?: unknown,
) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: { "content-type": "application/json", "x-test-user": String(user) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, json: (await response.json()) as any };
}

describe("oda sinyalleşme sunucusu", () => {
  it("oda oluşturma, katılma, sinyal iletme ve ayrılma", async () => {
    resetRoomsForTests();
    const server = createServer(makeApp());
    await new Promise<void>((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const created = await call(base, 1, "POST", "/rooms", {
        name: "Sohbet",
        kind: "video",
      });
      expect(created.status).toBe(201);
      const roomId = created.json.room.id as string;

      const joined = await call(base, 2, "POST", `/rooms/${roomId}/join`);
      expect(joined.json.room.count).toBe(2);

      await call(base, 1, "POST", `/rooms/${roomId}/sync`, {
        after: 0,
        signals: [{ to: 2, type: "offer", payload: "{}" }],
      });
      const incoming = await call(base, 2, "POST", `/rooms/${roomId}/sync`, {
        after: 0,
        signals: [],
      });
      expect(incoming.json.signals).toHaveLength(1);
      expect(incoming.json.signals[0].from).toBe(1);

      const acked = await call(base, 2, "POST", `/rooms/${roomId}/sync`, {
        after: incoming.json.signals[0].id,
        signals: [],
      });
      expect(acked.json.signals).toHaveLength(0);

      const outsider = await call(base, 3, "POST", `/rooms/${roomId}/sync`, {
        after: 0,
        signals: [],
      });
      expect(outsider.status).toBe(403);

      await call(base, 1, "POST", `/rooms/${roomId}/leave`);
      await call(base, 2, "POST", `/rooms/${roomId}/leave`);
      const list = await call(base, 1, "GET", "/rooms");
      expect(list.json.rooms).toHaveLength(0);
    } finally {
      server.close();
    }
  });
});
