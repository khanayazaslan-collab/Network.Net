/**
 * NETWORK güvenlik duvarı: tek noktadan yönetilen istek güvenliği.
 *
 * Bu modül HTTP katmanında çalışır ve şunları uygular:
 *  - Güvenlik başlıkları (CSP, HSTS, COOP/CORP, Permissions-Policy...)
 *  - Anahtar bazlı hız limiti: IP başına + giriş yapmış hesap başına
 *  - Yazma isteklerinde Host/Origin kontrolü (CSRF ve DNS rebinding savunması)
 *  - İstek gövdesi boyutu sınırları (json, urlencoded, medya)
 *  - İstek kimliği (X-Request-Id) ve güvenlik olay günlüğü (secret sızdırmaz)
 *
 * Tasarım kuralı: bu modül hiçbir zaman yığın izi, bağlantı dizesi veya ortam
 * değişkeni değeri yazmaz; yalnızca olay kodu ve sayısal sayaç yazar.
 */
import { createHash, randomUUID } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { consumeRateLimitBucket, type RateLimitBucket } from "./rate-limit";
import {
  incrementSharedCounter,
  limiterStoreStatus,
  redisConfigured,
} from "./rate-limit-store";

export const SECURITY_VERSION = "network-guard-1.0.0";

/** İstemci tarafından en fazla bu kadar token özeti izlenir (bellek tavanı). */
const MAX_PRINCIPAL_BUCKETS = 20_000;

export type SecurityEventCode =
  | "origin_rejected"
  | "host_rejected"
  | "rate_limited"
  | "body_too_large"
  | "blocked_user_agent"
  | "cors_rejected"
  | "csrf_rejected";

export type SecurityEvent = {
  code: SecurityEventCode;
  at: string;
  ip: string;
  method: string;
  path: string;
  requestId: string;
};

const events: SecurityEvent[] = [];
const MAX_EVENTS = 500;

/** Son güvenlik olayları (en yeni önce). Yönetici paneli bunu okur. */
export function recentSecurityEvents(limit = 50): SecurityEvent[] {
  return events.slice(-Math.min(Math.max(limit, 1), MAX_EVENTS)).reverse();
}

/** Sayaç: olay kodu -> toplam adet. Süreç ömrü boyunca birikir. */
const counters = new Map<SecurityEventCode, number>();

export function securityCounters(): Record<string, number> {
  return Object.fromEntries(counters);
}

export function resetSecurityGuardForTests(): void {
  events.length = 0;
  counters.clear();
  sharedBuckets.length = 0;
  principalBuckets.clear();
  for (const buckets of perRouteBuckets.values()) buckets.clear();
  perRouteBuckets.clear();
}

export function recordSecurityEvent(
  req: Request,
  code: SecurityEventCode,
): void {
  counters.set(code, (counters.get(code) ?? 0) + 1);
  events.push({
    code,
    at: new Date().toISOString(),
    ip: requestIp(req),
    method: req.method,
    path: safePath(req),
    requestId: requestIdOf(req),
  });
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
}

function safePath(req: Request): string {
  // Sorgu dizesi (token taşıyabilir) asla günlüğe yazılmaz.
  return String(req.path || "/").slice(0, 200);
}

const requestIds = new WeakMap<Request, string>();

export function requestIdOf(req: Request): string {
  let id = requestIds.get(req);
  if (!id) {
    id = randomUUID();
    requestIds.set(req, id);
  }
  return id;
}

/** İstemci IP'si. Sunucu tek güvenilir proxy hop'u ile çalışır (trust proxy 1). */
export function requestIp(req: Request): string {
  const raw = req.ip ?? req.socket?.remoteAddress ?? "unknown";
  // IPv4-mapped IPv6 adresini sadeleştir (::ffff:1.2.3.4 -> 1.2.3.4).
  return raw.replace(/^::ffff:/, "").slice(0, 64);
}

/**
 * Giriş yapmış istemciyi temsil eden, sır sızdırmayan anahtar.
 * Bearer token'ın SHA-256 özetinin ilk 16 hex karakteri kullanılır; token'ın
 * kendisi hiçbir yerde tutulmaz.
 */
export function principalKey(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !/^Bearer\s+\S+$/.test(header)) return null;
  const token = header.slice("Bearer".length).trim();
  if (!token) return null;
  return createHash("sha256").update(token, "utf8").digest("hex").slice(0, 16);
}

export type RateRule = {
  windowMs: number;
  limit: number;
  /** Aynı hesap için ayrı (daha küçük) sınır: paylaşılan IP'lerde bir hesap diğerini kilitlemesin. */
  principalLimit?: number;
  /** Medya uç noktaları için ayrı kova anahtarı kullanılır. */
  scope?: string;
};

const sharedBuckets: RateLimitBucket[] = [];
const principalBuckets = new Map<string, RateLimitBucket>();
const perRouteBuckets = new Map<string, Map<string, RateLimitBucket>>();

function bucketsFor(scope: string): Map<string, RateLimitBucket> {
  let map = perRouteBuckets.get(scope);
  if (!map) {
    map = new Map<string, RateLimitBucket>();
    perRouteBuckets.set(scope, map);
  }
  return map;
}

/**
 * İki katmanlı sınır: IP (kaba kuvvet/DoS) ve oturum (tek hesap kötüye kullanımı).
 * Her ikisi de dolduğunda istek reddedilir.
 */
export function allowRequest(
  req: Request,
  rule: RateRule,
  now = Date.now(),
): boolean {
  const scope = rule.scope ?? "default";
  const ipOk = consumeRateLimitBucket(
    bucketsFor(scope),
    `ip:${requestIp(req)}`,
    now,
    rule.windowMs,
    rule.limit,
  );
  if (!ipOk) return false;
  if (!rule.principalLimit) return true;
  const principal = principalKey(req);
  if (!principal) return true;
  if (principalBuckets.size >= MAX_PRINCIPAL_BUCKETS) {
    // En eski girdiyi düşür: saldırgan kontrolündeki anahtarlar belleği şişirmesin.
    const oldest = principalBuckets.keys().next();
    if (!oldest.done) principalBuckets.delete(oldest.value);
  }
  return consumeRateLimitBucket(
    principalBuckets,
    `${scope}:${principal}`,
    now,
    rule.windowMs,
    rule.principalLimit,
  );
}

/**
 * Paylaşımlı (Redis) sayaçla iki katmanlı sınır. Redis yoksa `null` döner ve
 * çağıran bellek içi `allowRequest` ile devam eder (tek süreç davranışı aynen
 * korunur). Redis varsa sayaç tüm örneklerde ortaktır.
 */
async function allowRequestShared(
  req: Request,
  rule: RateRule,
): Promise<boolean | null> {
  if (!redisConfigured()) return null;
  const scope = rule.scope ?? "default";
  const ipCount = await incrementSharedCounter(
    `${scope}:ip:${requestIp(req)}`,
    rule.windowMs,
  );
  if (ipCount === null) return null;
  if (ipCount > rule.limit) return false;
  if (!rule.principalLimit) return true;
  const principal = principalKey(req);
  if (!principal) return true;
  const principalCount = await incrementSharedCounter(
    `${scope}:p:${principal}`,
    rule.windowMs,
  );
  if (principalCount === null) return null;
  return principalCount <= rule.principalLimit;
}

/** Hız limiti ara katmanı: aşıldığında 429 + Retry-After döner. */
export function rateLimit(rule: RateRule): RequestHandler {
  return (req, res, next) => {
    const reject = () => {
      recordSecurityEvent(req, "rate_limited");
      res.setHeader("Retry-After", String(Math.ceil(rule.windowMs / 1000)));
      res.status(429).json({ error: "rate_limited" });
    };
    if (!redisConfigured()) {
      if (!allowRequest(req, rule)) reject();
      else next();
      return;
    }
    void allowRequestShared(req, rule)
      .then((shared) => {
        const allowed = shared === null ? allowRequest(req, rule) : shared;
        if (allowed) next();
        else reject();
      })
      .catch(() => {
        // Depo hatası isteği asla düşürmesin.
        if (allowRequest(req, rule)) next();
        else reject();
      });
  };
}

const HOSTNAME_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

/** Host başlığını normalize eder; geçersizse null döner. */
export function normalizeHost(host: string | undefined): string | null {
  if (typeof host !== "string" || !host) return null;
  const value = host.trim().toLowerCase();
  // Port kısmını at (IPv6 köşeli parantezli biçim desteklenir).
  let hostname = value;
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    if (end === -1) return null;
    hostname = value.slice(0, end + 1);
  } else {
    const colon = value.indexOf(":");
    if (colon !== -1) hostname = value.slice(0, colon);
  }
  if (!hostname || hostname.length > 253) return null;
  if (hostname.startsWith("[")) return hostname;
  return HOSTNAME_PATTERN.test(hostname) ? hostname : null;
}

export function allowedHostsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Set<string> {
  const hosts = new Set<string>(["localhost", "127.0.0.1", "[::1]"]);
  const configured = [
    env.NETWORK_PUBLIC_URL,
    env.EXPO_PACKAGER_PROXY_URL,
    env.EXPO_WEB_PREVIEW_URL,
    ...(env.NETWORK_ALLOWED_HOSTS ?? "").split(","),
  ];
  for (const value of configured) {
    if (!value || !value.trim()) continue;
    const candidate = value.trim();
    try {
      const url = new URL(
        /^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)
          ? candidate
          : `https://${candidate}`,
      );
      const host = normalizeHost(url.host);
      if (host) hosts.add(host);
    } catch {
      const host = normalizeHost(candidate);
      if (host) hosts.add(host);
    }
  }
  return hosts;
}

export function hostAllowed(
  hostHeader: string | undefined,
  allowed: Set<string>,
): boolean {
  const host = normalizeHost(hostHeader);
  if (!host) return false;
  if (allowed.has(host)) return true;
  // IPv6 köşeli parantezli karşılaştırma.
  if (host.startsWith("[") && allowed.has(host.slice(1, -1))) return true;
  return false;
}

/**
 * Yazma isteklerinde Host doğrulaması. Tarayıcı tabanlı CSRF ve DNS rebinding
 * saldırılarına karşı ilk savunma hattıdır. Tarayıcı olmayan istemciler
 * (mobil uygulama) Origin göndermez; onlar bearer token ile doğrulanır.
 */
export function hostGuard(
  allowedHosts = allowedHostsFromEnv(),
): RequestHandler {
  return (req, res, next) => {
    // Sağlık kontrolü ve statik varlıklar için Host kontrolü gerekmez.
    if (!req.path.startsWith("/api/")) {
      next();
      return;
    }
    if (!hostAllowed(req.headers.host, allowedHosts)) {
      recordSecurityEvent(req, "host_rejected");
      res.status(421).json({ error: "host_not_allowed" });
      return;
    }
    next();
  };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Yazma isteğinde Origin varsa, isteğin kendi kaynağından gelmeli ya da
 * izin verilen kaynaklardan biri olmalıdır. Origin yoksa (mobil istemci)
 * bearer token zorunluluğu devreye girer: çerez tabanlı oturumla yapılan
 * yazma istekleri her zaman Origin taşımak zorundadır.
 */
export function originGuard(
  isAllowedOrigin: (origin: string, req: Request) => boolean,
): RequestHandler {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (typeof origin === "string" && origin) {
      if (!isAllowedOrigin(origin, req)) {
        recordSecurityEvent(req, "origin_rejected");
        res.status(403).json({ error: "origin_not_allowed" });
        return;
      }
      next();
      return;
    }
    next();
  };
}

/**
 * Güvenlik başlıkları. `isProduction` ile HSTS ve CSP etkinleşir;
 * geliştirmede Expo/Metro için gerekli gevşetmeler yapılır.
 */
export function securityHeaders(options: {
  isProduction: boolean;
  etag?: boolean;
}): RequestHandler {
  // express@4 bu başlığı varsayılan olarak kaldırır; güvenlik duvarı bunu geri koyar.
  const etagFor = (body: unknown): string => {
    if (body === undefined || body === null) return "";
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return `W/"${createHash("sha1").update(text, "utf8").digest("base64").slice(0, 27)}"`;
  };
  // HTML (web arayüzü) ve API için ayrı politikalar: API yanıtı hiçbir kaynak
  // yüklemez, bu yüzden en katı liste yeterlidir ve 'unsafe-*' içermez.
  const apiCsp = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "sandbox",
  ].join("; ");
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: data:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    // React Native Web / Expo çalışma zamanı satır içi bootstrap kullanır.
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "connect-src 'self' https: wss: ws:",
    "frame-src 'self' https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join("; ");
  return (req, res, next) => {
    const headers = res;
    headers.setHeader("X-Content-Type-Options", "nosniff");
    headers.setHeader("X-Frame-Options", "DENY");
    headers.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(self), geolocation=(), payment=()",
    );
    headers.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    headers.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    headers.setHeader("X-DNS-Prefetch-Control", "off");
    headers.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    headers.setHeader("X-Request-Id", requestIdOf(req));
    // API yanıtları hiçbir zaman tarayıcıda önbelleklenmemeli.
    if (req.path.startsWith("/api/")) {
      headers.setHeader("Cache-Control", "private, no-store");
    }
    // API yanıtları veri döner (HTML değil): geliştirmede de katı CSP uygulanır.
    // Gevşek (unsafe-eval) politika yalnızca tarayıcıya HTML sunulan
    // yollarda ve yalnızca geliştirmede gerekir.
    if (req.path.startsWith("/api/")) {
      headers.setHeader("Content-Security-Policy", apiCsp);
    } else if (options.isProduction) {
      headers.setHeader("Content-Security-Policy", csp);
    }
    // HSTS yalnızca HTTPS üzerinden verilir (HTTP'de anlamsız, tarayıcı yok sayar).
    if (req.secure || req.headers["x-forwarded-proto"] === "https") {
      headers.setHeader(
        "Strict-Transport-Security",
        "max-age=31536000; includeSubDomains",
      );
    }
    // express@4'ün kaldırdığı zayıf ETag'i geri koy: yalnızca 2xx JSON/gövde için.
    if (options.etag !== false) {
      const originalEnd = res.end.bind(res);
      res.end = ((chunk?: unknown, ...rest: unknown[]) => {
        if (
          !res.headersSent &&
          res.statusCode >= 200 &&
          res.statusCode < 300 &&
          !res.getHeader("ETag")
        ) {
          const tag = etagFor(chunk);
          if (tag) res.setHeader("ETag", tag);
        }
        return (originalEnd as (...args: unknown[]) => Response)(
          chunk,
          ...rest,
        );
      }) as typeof res.end;
    }
    next();
  };
}

/** Bot/spam tarayıcılarını ucuz yoldan reddeder (isteğe bağlı, boş liste = kapalı). */
export function blockedUserAgentGuard(
  patterns: RegExp[] = [],
): RequestHandler {
  return (req, res, next) => {
    if (!patterns.length || !req.path.startsWith("/api/")) {
      next();
      return;
    }
    const agent = req.headers["user-agent"] ?? "";
    if (typeof agent === "string" && patterns.some((pattern) => pattern.test(agent))) {
      recordSecurityEvent(req, "blocked_user_agent");
      res.status(403).json({ error: "client_not_allowed" });
      return;
    }
    next();
  };
}

/** 413 hatalarını saymak için sarmalayıcı. */
export function noteBodyTooLarge(req: Request): void {
  recordSecurityEvent(req, "body_too_large");
}

export type GuardSummary = {
  version: string;
  allowedHosts: string[];
  counters: Record<string, number>;
  recentEvents: SecurityEvent[];
  limiterStore: {
    mode: "redis" | "memory";
    configured: boolean;
    down: boolean;
    lastFailureAt: string | null;
  };
};

export function guardSummary(limit = 20): GuardSummary {
  return {
    version: SECURITY_VERSION,
    allowedHosts: [...allowedHostsFromEnv()].sort(),
    counters: securityCounters(),
    recentEvents: recentSecurityEvents(limit),
    // Tek süreç mi, çok örnekli (Redis) mi çalışıyor: limitlerin gerçekten
    // ortak sayılıp sayılmadığı buradan görülür.
    limiterStore: limiterStoreStatus(),
  };
}

/** Yanıt nesnesini kullanmayan sürümler için tip uyumu. */
export type { Request as GuardRequest, Response as GuardResponse };
