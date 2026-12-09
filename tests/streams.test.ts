import { describe, expect, it } from "vitest";
import { canStream, registerStreamRoutes, resetStreamsForTests } from "../server/network/streams";
import type { NetworkDb } from "../server/network/db";

/**
 * Yayın odası kuralları — doğrudan yönlendirici üzerinden test edilir.
 * Veritabanı sahte (stub) bir nesneyle taklit edilir: bu testler şema/SQL
 * doğruluğunu değil, yetki ve moderasyon kurallarını doğrular.
 */

type Handler = (req: unknown, res: unknown) => unknown;

/** Testte `fail`: kaydeder ve hata fırlatır (rota işleyicisi durur). */
function failWith(status: number, code: string): never {
  // Vite/ESBuild `Error` alt sınıflarının alanlarını klonlarken kaybedebiliyor;
  // bu yüzden düz bir nesne kullanılır (gerçek `HttpError` ile aynı alanlar).
  throw Object.assign(new Error(code), { status, code });
}

/** Testte `next`e düşen hatayı `{ status, code }` olarak okur. */
function errorInfo(error: unknown): { status?: number; code?: string } {
  if (!error || typeof error !== "object") return {};
  const record = error as { status?: unknown; code?: unknown; message?: unknown };
  const status = typeof record.status === "number" ? record.status : undefined;
  const code = typeof record.code === "string" ? record.code : undefined;
  return { status, code };
}

/** Yönlendiricinin son işleyicisini döndürür: asıl iş orada yapılır. */
function lastHandler(handlers: Handler[]): Handler {
  return handlers[handlers.length - 1];
}

function makeRouter() {
  const routes = new Map<string, Handler>();
  const key = (method: string, path: string) => `${method} ${path}`;
  // `this` korunmalı: işleyiciler `void ... .catch()` ile başlıyor ve Express
  // bağlamı olmadan çöküyor. Sahte yönlendirici yalnızca kayıt tutar.
  const router = {
    get(path: string, ...handlers: Handler[]) {
      routes.set(key("GET", path), lastHandler(handlers));
    },
    post(path: string, ...handlers: Handler[]) {
      routes.set(key("POST", path), lastHandler(handlers));
    },
    patch(path: string, ...handlers: Handler[]) {
      routes.set(key("PATCH", path), lastHandler(handlers));
    },
  };
  return { router, routes };
}


/**
 * Sahte veritabanı: drizzle'ın `db.select().from(t).where(...).limit(n)`
 * zincirini taklit eder. Sorgu bağlamı (hangi hesap, hangi hedef) `ctx`
 * üzerinden verilir; tablo adı drizzle sembolünden okunur.
 */
type FakeContext = { currentAccountId: number; targetAccountId: number };

function makeFakeDb(
  accounts: Account[],
  premium: Record<number, string | null>,
  blocks: Array<[number, number]>,
  ctx: FakeContext,
) {
  const tableName = (table: unknown): string => {
    const symbol = Object.getOwnPropertySymbols(table ?? {}).find((item) =>
      item.toString().includes("drizzle:Name"),
    );
    return symbol ? String((table as never)[symbol]) : "";
  };
  const rowsFor = (table: unknown): unknown[] => {
    const name = tableName(table);
    if (name === "network_entitlements") {
      const tier = premium[ctx.currentAccountId];
      return tier ? [{ tier }] : [];
    }
    if (name === "network_accounts")
      return accounts.filter((item) => item.id === ctx.targetAccountId).slice(0, 1);
    if (name === "network_blocks")
      return blocks.some(
        ([blocker, blocked]) =>
          (blocker === ctx.currentAccountId && blocked === ctx.targetAccountId) ||
          (blocker === ctx.targetAccountId && blocked === ctx.currentAccountId),
      )
        ? [{ id: 1 }]
        : [];
    return [];
  };
  const query = (table: unknown) => {
    const result = rowsFor(table);
    const chain = {
      where: () => chain,
      limit: async () => result,
      then: (
        onFulfilled?: (value: unknown[]) => unknown,
        onRejected?: (error: unknown) => unknown,
      ) => Promise.resolve(result).then(onFulfilled, onRejected),
    };
    return chain;
  };
  return {
    select: () => ({ from: query }),
    insert: () => ({
      values: () => ({
        onDuplicateKeyUpdate: async () => ({ affectedRows: 1 }),
        then: (resolve?: (value: unknown) => unknown) =>
          Promise.resolve([{ insertId: 1 }]).then(resolve),
      }),
    }),
    delete: () => ({ where: async () => ({ affectedRows: 1 }) }),
  } as unknown as NetworkDb;
}

type Account = {
  id: number;
  displayName: string;
  role: "member" | "moderator" | "admin" | "owner";
  username: string | null;
  avatarId: number | null;
};

function makeDeps(
  accounts: Account[],
  premium: Record<number, string | null>,
  blocks: Array<[number, number]> = [],
) {
  const ctx: FakeContext = { currentAccountId: 0, targetAccountId: 0 };
  const db = makeFakeDb(accounts, premium, blocks, ctx);
  const { router, routes } = makeRouter();
  registerStreamRoutes(router as never, {
    authenticate: async (req: unknown) => {
      const account = accounts.find(
        (item) => item.id === (req as { accountId?: number }).accountId,
      );
      if (!account) throw new Error("unauthenticated");
      ctx.currentAccountId = account.id;
      return { account: account as never };
    },
    requireDb: () => db,
    fail: failWith,
  });
  return { routes, db, accounts, premium, blocks, ctx };
}

/** Yönlendiricinin son işleyicisini döndürür: asıl iş orada yapılır. */





/**
 * Sahte veritabanı: drizzle'ın `db.select().from(t).where(...).limit(n)`
 * zincirini taklit eder. Sorgu bağlamı (hangi hesap, hangi hedef) `ctx`
 * üzerinden verilir; tablo adı drizzle sembolünden okunur.
 */




/** Test yanıt nesnesi: durumu ve gövdeyi toplar. */
type TestRes = {
  statusCode: number;
  body: unknown;
  status(code: number): TestRes;
  json(body: unknown): TestRes;
};

function makeTestRes(): TestRes {
  const res: TestRes = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
  };
  return res;
}

type InvokeResult = { status: number; body: Record<string, unknown> };

async function invoke(
  ctx: ReturnType<typeof makeDeps>,
  method: string,
  path: string,
  accountId: number,
  body: unknown = {},
  params: Record<string, string> = {},
) {
  const handler = ctx.routes.get(`${method} ${path}`);
  if (!handler) throw new Error(`rota yok: ${method} ${path}`);
  // `loadAccount` çağrısı için hedef hesap: gövdedeki accountId ya da oturum.
  ctx.ctx.targetAccountId =
    typeof (body as { accountId?: number })?.accountId === "number"
      ? (body as { accountId: number }).accountId
      : accountId;
  const res = makeTestRes();
  const req = {
    accountId,
    body,
    params,
    query: {},
    method,
    path,
    ip: "127.0.0.1",
    headers: {},
  };
  // Express işleyicisi `void handler(...).catch(next)` döndürür: söz beklenmez,
  // hata birkaç mikro görev sonra `next`e düşer. Bu yüzden tur beklenir.
  const failures: Array<{ status?: number; code?: string }> = [];
  const handle = handler as unknown as (
    request: unknown,
    response: unknown,
    next: (error?: unknown) => void,
  ) => void;
  handle(req, res, (next?: unknown) => {
    // Express `next(error)` çağırır; hata nesnesi olduğu gibi saklanır.
    failures.push(next as { status?: number; code?: string });
  });
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  const caught = errorInfo(failures[0]);
  if (caught.status || caught.code)
    return { status: caught.status ?? 500, body: { error: caught.code ?? "unknown" } };
  return { status: res.statusCode, body: (res.body ?? {}) as Record<string, unknown> };
}

const HOST: Account = { id: 1, displayName: "Yayıncı", role: "member", username: "yayinci", avatarId: null };
const VIEWER: Account = { id: 2, displayName: "İzleyici", role: "member", username: "izleyici", avatarId: null };
const OTHER: Account = { id: 3, displayName: "Diğer", role: "member", username: "diger", avatarId: null };
const ADMIN: Account = { id: 4, displayName: "Yönetici", role: "admin", username: "yonetici", avatarId: null };

function fresh() {
  resetStreamsForTests();
  return makeDeps([HOST, VIEWER, OTHER, ADMIN], { 1: "netrunner", 2: null, 3: null, 4: null });
}

describe("yayın odası: erişim kuralları", () => {
  it("netrunner olmayan yayın açamaz", async () => {
    const ctx = fresh();
    const result = await invoke(ctx, "POST", "/streams", VIEWER.id, { title: "Deneme" });
    expect(result.status).toBe(403);
    expect(result.body.error).toBe("premium_stream_required");
  });

  it("netrunner yayın açar ve aynı anda ikinci yayını engellenir", async () => {
    const ctx = fresh();
    const created = await invoke(ctx, "POST", "/streams", HOST.id, { title: "Canlı test" });
    expect(created.status).toBe(201);
    const id = (created.body.stream as { id: string }).id;
    expect(id).toBeTruthy();
    const again = await invoke(ctx, "POST", "/streams", HOST.id, { title: "İkinci" });
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("stream_already_live");
  });

  it("başlık doğrulanır", async () => {
    const ctx = fresh();
    const bad = await invoke(ctx, "POST", "/streams", HOST.id, { title: "a" });
    expect(bad.status).toBe(400);
  });

  it("katılmadan sohbet edilemez", async () => {
    const ctx = fresh();
    const created = await invoke(ctx, "POST", "/streams", HOST.id, { title: "Sohbet" });
    const id = (created.body.stream as { id: string }).id;
    const result = await invoke(ctx, "POST", "/streams/:id/chat", VIEWER.id, { text: "selam" }, { id });
    expect(result.status).toBe(403);
    expect(result.body.error).toBe("stream_join_required");
  });
});

describe("yayın odası: sohbet moderasyonu", () => {
  async function liveStream() {
    const ctx = fresh();
    const created = await invoke(ctx, "POST", "/streams", HOST.id, { title: "Mod testi" });
    expect(created.status).toBe(201);
    const id = (created.body.stream as { id: string }).id;
    const joinViewer = await invoke(ctx, "POST", "/streams/:id/join", VIEWER.id, {}, { id });
    expect(joinViewer.status).toBe(200);
    const joinOther = await invoke(ctx, "POST", "/streams/:id/join", OTHER.id, {}, { id });
    expect(joinOther.status).toBe(200);
    return { ctx, id };
  }

  it("yayıncı moderatör atar, moderatör yazabilir", async () => {
    const { ctx, id } = await liveStream();
    const promote = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      HOST.id,
      { action: "promote", accountId: VIEWER.id },
      { id },
    );
    expect(promote.status).toBe(200);
    expect(promote.body.role).toBe("moderator");
    const chat = await invoke(ctx, "POST", "/streams/:id/chat", VIEWER.id, { text: "mod mesajı" }, { id });
    expect(chat.status).toBe(201);
  });

  it("moderatör başka moderatör atayamaz (yalnızca yayıncı)", async () => {
    const { ctx, id } = await liveStream();
    await invoke(ctx, "POST", "/streams/:id/moderate", HOST.id, { action: "promote", accountId: VIEWER.id }, { id });
    const attempt = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      VIEWER.id,
      { action: "promote", accountId: OTHER.id },
      { id },
    );
    expect(attempt.status).toBe(403);
    expect(attempt.body.error).toBe("stream_host_required");
  });

  it("yazma yasağı (mute) sohbeti engeller, kaldırılınca açılır", async () => {
    const { ctx, id } = await liveStream();
    const mute = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      HOST.id,
      { action: "mute", accountId: VIEWER.id, seconds: 60 },
      { id },
    );
    expect(mute.status).toBe(200);
    const blocked = await invoke(ctx, "POST", "/streams/:id/chat", VIEWER.id, { text: "yazamıyorum" }, { id });
    expect(blocked.status).toBe(403);
    expect(String(blocked.body.error)).toContain("stream_muted");
    await invoke(ctx, "POST", "/streams/:id/moderate", HOST.id, { action: "unmute", accountId: VIEWER.id }, { id });
    const allowed = await invoke(ctx, "POST", "/streams/:id/chat", VIEWER.id, { text: "yazabiliyorum" }, { id });
    expect(allowed.status).toBe(201);
  });

  it("engellenen kişi sohbete yazamaz ve tekrar katılamaz", async () => {
    const { ctx, id } = await liveStream();
    const ban = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      HOST.id,
      { action: "ban", accountId: VIEWER.id },
      { id },
    );
    expect(ban.status).toBe(200);
    const chat = await invoke(ctx, "POST", "/streams/:id/chat", VIEWER.id, { text: "x" }, { id });
    expect(chat.status).toBe(403);
    const rejoin = await invoke(ctx, "POST", "/streams/:id/join", VIEWER.id, {}, { id });
    expect(rejoin.status).toBe(403);
    expect(rejoin.body.error).toBe("stream_banned");
  });

  it("moderatör yayıncıyı engelleyemez, yönetimi engelleyemez", async () => {
    const { ctx, id } = await liveStream();
    await invoke(ctx, "POST", "/streams/:id/moderate", HOST.id, { action: "promote", accountId: VIEWER.id }, { id });
    await invoke(ctx, "POST", "/streams/:id/join", ADMIN.id, {}, { id });
    const hostBan = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      VIEWER.id,
      { action: "ban", accountId: HOST.id },
      { id },
    );
    expect(hostBan.status).toBe(403);
    const adminBan = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      VIEWER.id,
      { action: "ban", accountId: ADMIN.id },
      { id },
    );
    expect(adminBan.status).toBe(403);
  });

  it("kendini hedefleyemez", async () => {
    const { ctx, id } = await liveStream();
    const self = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      HOST.id,
      { action: "ban", accountId: HOST.id },
      { id },
    );
    expect(self.status).toBe(400);
    expect(self.body.error).toBe("cannot_target_self");
  });

  it("mesaj silme: moderatör yayıncının mesajını silemez", async () => {
    const { ctx, id } = await liveStream();
    const hostMessage = await invoke(ctx, "POST", "/streams/:id/chat", HOST.id, { text: "yayıncı mesajı" }, { id });
    const messageId = (hostMessage.body.message as { id: number }).id;
    await invoke(ctx, "POST", "/streams/:id/moderate", HOST.id, { action: "promote", accountId: VIEWER.id }, { id });
    const denied = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      VIEWER.id,
      { action: "delete_message", messageId },
      { id },
    );
    expect(denied.status).toBe(403);
    const allowed = await invoke(
      ctx,
      "POST",
      "/streams/:id/moderate",
      HOST.id,
      { action: "delete_message", messageId },
      { id },
    );
    expect(allowed.status).toBe(200);
  });

  it("yayıncı ayrılınca yayın biter ve yeni mesaj kabul edilmez", async () => {
    const { ctx, id } = await liveStream();
    await invoke(ctx, "POST", "/streams/:id/leave", HOST.id, {}, { id });
    const chat = await invoke(ctx, "POST", "/streams/:id/chat", VIEWER.id, { text: "geç" }, { id });
    expect(chat.status).toBe(409);
    expect(chat.body.error).toBe("stream_ended");
  });
});

describe("canStream", () => {
  it("yalnızca netrunner için true döner", async () => {
    const db = {
      select: () => ({
        from: () => ({
          where: () => ({ limit: async () => [] }),
        }),
      }),
    } as unknown as NetworkDb;
    expect(await canStream(db, { id: 1, role: "member", username: "a" })).toBe(false);
  });
});
