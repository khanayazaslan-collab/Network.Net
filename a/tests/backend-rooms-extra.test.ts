import { describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { registerRoomRoutes, resetRoomsForTests } from "../server/network/rooms";

function makeApp() {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  registerRoomRoutes(router, {
    authenticate: async (req) => {
      const id = Number(req.headers["x-test-user"]);
      return { account: { id, displayName: `U${id}`, avatarId: null } as never };
    },
    requireDb: () => ({ select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }) }) as never,
    fail: (status, code) => {
      throw Object.assign(new Error(code), { status, code });
    },
  });
  router.use((error: any, _q: express.Request, res: express.Response, _n: unknown) => {
    res.status(error.status ?? 500).json({ error: error.code ?? "error" });
  });
  app.use("/api", router);
  return app;
}

async function call(base: string, user: number, method: string, path: string, body?: unknown) {
  const r = await fetch(`${base}/api${path}`, {
    method,
    headers: { "content-type": "application/json", "x-test-user": String(user) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, json: (await r.json()) as any };
}

describe("şifreli ve yazılı odalar", () => {
  it("şifreli odaya yanlış parola ile girilmez, doğru parola ile girilir; yazılı oda mesajlaşır", async () => {
    resetRoomsForTests();
    const server = createServer(makeApp());
    await new Promise<void>((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const created = await call(base, 1, "POST", "/rooms", {
        name: "Gizli",
        kind: "text",
        password: "sifre1234",
      });
      expect(created.status).toBe(201);
      expect(created.json.room.locked).toBe(true);
      expect(JSON.stringify(created.json)).not.toContain("sifre1234");
      const id = created.json.room.id as string;

      expect((await call(base, 2, "POST", `/rooms/${id}/join`, {})).status).toBe(403);
      expect(
        (await call(base, 2, "POST", `/rooms/${id}/join`, { password: "yanlis" })).json.error,
      ).toBe("wrong_password");
      expect(
        (await call(base, 2, "POST", `/rooms/${id}/join`, { password: "sifre1234" })).status,
      ).toBe(200);

      await call(base, 1, "POST", `/rooms/${id}/messages`, { text: "merhaba" });
      const synced = await call(base, 2, "POST", `/rooms/${id}/sync`, {
        after: 0,
        afterMessage: 0,
        signals: [],
      });
      expect(synced.json.messages).toHaveLength(1);
      expect(synced.json.messages[0].text).toBe("merhaba");

      const later = await call(base, 2, "POST", `/rooms/${id}/sync`, {
        after: 0,
        afterMessage: synced.json.messages[0].id,
        signals: [],
      });
      expect(later.json.messages).toHaveLength(0);
    } finally {
      server.close();
    }
  });
});
