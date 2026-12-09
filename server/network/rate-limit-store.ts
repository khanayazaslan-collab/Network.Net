import { createClient, type RedisClientType } from "redis";

/**
 * Çok örnekli (yatay ölçekli) kurulumlar için paylaşımlı sayaç deposu.
 *
 * Neden: varsayılan sayaçlar süreç belleğinde tutulur. Birden fazla Node
 * süreci/konteyneri aynı API'yi sunduğunda her süreç kendi kovasını sayar ve
 * gerçek sınır "limit × örnek sayısı" olur. Bu modül aynı sabit pencere
 * sayaçlarını Redis üzerinde atomik olarak (INCR + PEXPIRE, Lua ile) tutar.
 *
 * Kullanım: NETWORK_REDIS_URL ayarlanırsa otomatik devreye girer; ayarlanmazsa
 * bellek içi sayaçlar kullanılır. Redis erişilemezse istek BLOKLANMAZ
 * (fail-open): hız limiti yüzünden tüm siteyi düşürmek daha büyük bir açık olur,
 * bunun yerine olay günlüğüne "rate_limit_store_down" düşülür ve bellek içi
 * yedek sayaç devreye girer.
 */

type RedisLike = {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
  incr(key: string): Promise<number>;
  pExpire(key: string, ms: number): Promise<unknown>;
};

let client: RedisLike | null = null;
let connectPromise: Promise<RedisLike | null> | null = null;
let lastFailureAt = 0;
export let limiterStoreDown = false;

/** Sabit pencere: anahtar yoksa 1'dir, ilk artışta pencere kurulur. Atomik. */
const INCR_WITH_TTL = `
local count = redis.call('INCR', KEYS[1])
if tonumber(count) == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

export function redisConfigured(): boolean {
  return Boolean(process.env.NETWORK_REDIS_URL);
}

async function getClient(): Promise<RedisLike | null> {
  if (!redisConfigured()) return null;
  if (client) return client;
  if (connectPromise) return connectPromise;
  connectPromise = (async () => {
    try {
      const created = createClient({
        url: process.env.NETWORK_REDIS_URL,
        socket: { connectTimeout: 2_000, reconnectStrategy: (retries) => Math.min(retries * 200, 5_000) },
      }) as unknown as RedisClientType & RedisLike;
      created.on("error", () => {
        limiterStoreDown = true;
        lastFailureAt = Date.now();
      });
      created.on("ready", () => {
        limiterStoreDown = false;
      });
      await created.connect();
      client = created;
      return client;
    } catch {
      limiterStoreDown = true;
      lastFailureAt = Date.now();
      connectPromise = null;
      return null;
    }
  })();
  return connectPromise;
}

/** Testlerde ve kapanışta bağlantıyı bırakır. */
export async function closeLimiterStore(): Promise<void> {
  const current = client as unknown as { quit?: () => Promise<unknown> } | null;
  client = null;
  connectPromise = null;
  limiterStoreDown = false;
  if (current?.quit) await current.quit().catch(() => undefined);
}

/**
 * Redis üzerinde atomik sayaç. Depo yoksa `null` döner ve çağıran bellek içi
 * sayaca düşer. Pencere başına artış sayısı döner.
 */
export async function incrementSharedCounter(
  key: string,
  windowMs: number,
): Promise<number | null> {
  const redis = await getClient();
  if (!redis) return null;
  try {
    const result = await redis.eval(INCR_WITH_TTL, {
      keys: [`network:rl:${key}`],
      arguments: [String(windowMs)],
    });
    const count = Number(result);
    if (!Number.isFinite(count)) return null;
    limiterStoreDown = false;
    return count;
  } catch {
    limiterStoreDown = true;
    lastFailureAt = Date.now();
    return null;
  }
}

export function limiterStoreStatus(): {
  mode: "redis" | "memory";
  configured: boolean;
  down: boolean;
  lastFailureAt: string | null;
} {
  return {
    mode: redisConfigured() ? "redis" : "memory",
    configured: redisConfigured(),
    down: limiterStoreDown,
    lastFailureAt: lastFailureAt ? new Date(lastFailureAt).toISOString() : null,
  };
}
