import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { parse as parseCookieHeader } from "cookie";
import type { CookieOptions, Request, Response } from "express";

/**
 * Web oturumu: HttpOnly çerez + CSRF belirteci (double-submit).
 *
 * Neden:
 *  - Web'de oturum belirtecini JavaScript'in okuyabildiği bir yerde (sessionStorage)
 *    tutmak, tek bir XSS ile oturumun tamamen çalınması demektir. HttpOnly çerez
 *    JavaScript tarafından okunamaz.
 *  - HttpOnly çerez tek başına CSRF'e açıktır; bu yüzden her durum değiştiren
 *    istekte ayrıca bir CSRF belirteci istenir. Belirteç iki parçalıdır:
 *      <rastgele>.<HMAC(rastgele, oturum belirteci)>
 *    Sunucu HMAC'i oturum belirtecinden yeniden üretir; başka bir oturumun
 *    belirteci bu oturumda kullanılamaz (oturuma bağlı belirteç).
 *  - Mobil uygulama bearer belirteci kullanmaya devam eder; çerez yalnızca web
 *    (tarayıcı) isteklerinde devreye girer.
 */

export const NETWORK_SESSION_COOKIE = "network_session";
export const NETWORK_CSRF_COOKIE = "network_csrf";
export const NETWORK_CSRF_HEADER = "x-network-csrf";

const CSRF_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}\.[A-Za-z0-9_-]{16,88}$/;

function isSecureRequest(req: Request): boolean {
  if (req.protocol === "https") return true;
  const forwarded = req.headers["x-forwarded-proto"];
  if (!forwarded) return false;
  const list = Array.isArray(forwarded) ? forwarded : forwarded.split(",");
  return list.some((value) => value.trim().toLowerCase() === "https");
}

/**
 * Çerez seçenekleri. HTTPS'te `__Host-` öneki kullanılır: yol "/" olmak ve
 * Domain verilmemek zorundadır; alt alan adlarından gelen sahte çerezler kabul
 * edilmez. HTTP (yalnızca yerel geliştirme) durumunda önek kullanılamaz.
 */
function cookieOptions(req: Request, maxAgeMs?: number): CookieOptions {
  const secure = isSecureRequest(req);
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? "lax" : "lax",
    path: "/",
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
  };
}

export function sessionCookieName(req: Request): string {
  return isSecureRequest(req)
    ? `__Host-${NETWORK_SESSION_COOKIE}`
    : NETWORK_SESSION_COOKIE;
}

function csrfCookieName(req: Request): string {
  return isSecureRequest(req)
    ? `__Host-${NETWORK_CSRF_COOKIE}`
    : NETWORK_CSRF_COOKIE;
}

function readCookie(req: Request, name: string): string | undefined {
  if (!req.headers.cookie) return undefined;
  try {
    return parseCookieHeader(req.headers.cookie)[name];
  } catch {
    return undefined;
  }
}

function csrfSecret(): string {
  return (
    process.env.NETWORK_CSRF_SECRET ||
    process.env.NETWORK_EMAIL_CODE_SECRET ||
    ""
  );
}

function csrfMac(sessionToken: string, nonce: string): string {
  return createHmac("sha256", csrfSecret())
    .update(`${nonce}:${sessionToken}`)
    .digest("base64url");
}

/** Oturuma bağlı CSRF belirteci üretir. */
export function createCsrfToken(sessionToken: string): string {
  const nonce = randomBytes(16).toString("base64url");
  return `${nonce}.${csrfMac(sessionToken, nonce)}`;
}

/** Belirtecin bu oturuma ait ve değiştirilmemiş olduğunu sabit zamanda doğrular. */
export function verifyCsrfToken(token: string, sessionToken: string): boolean {
  if (!CSRF_TOKEN_PATTERN.test(token)) return false;
  const [nonce, mac] = token.split(".");
  if (!nonce || !mac) return false;
  const expected = Buffer.from(csrfMac(sessionToken, nonce));
  const given = Buffer.from(mac);
  if (expected.length !== given.length) return false;
  return timingSafeEqual(expected, given);
}

export type WebSessionIssue = {
  sessionToken: string;
  csrfToken: string;
};

/** Oturumu HttpOnly çerez + JS'in okuyabildiği CSRF çerezi olarak yazar. */
export function setWebSessionCookies(
  req: Request,
  res: Response,
  issue: WebSessionIssue,
  ttlMs: number,
): void {
  res.cookie(sessionCookieName(req), issue.sessionToken, cookieOptions(req, ttlMs));
  res.cookie(csrfCookieName(req), issue.csrfToken, {
    ...cookieOptions(req, ttlMs),
    // CSRF çerezi JavaScript tarafından okunur; asıl sır çerezde değil,
    // oturum belirtecine bağlı HMAC doğrulamasındadır.
    httpOnly: false,
  });
}

export function clearWebSessionCookies(req: Request, res: Response): void {
  const options = cookieOptions(req);
  res.clearCookie(sessionCookieName(req), options);
  res.clearCookie(csrfCookieName(req), { ...options, httpOnly: false });
  // Eski (önekli olmayan) adlar da temizlenir.
  res.clearCookie(NETWORK_SESSION_COOKIE, options);
  res.clearCookie(NETWORK_CSRF_COOKIE, { ...options, httpOnly: false });
}

/** İstekteki oturum çerezini döndürür (yoksa undefined). */
export function sessionTokenFromCookie(req: Request): string | undefined {
  return readCookie(req, sessionCookieName(req)) ?? readCookie(req, NETWORK_SESSION_COOKIE);
}

/**
 * Tarayıcı isteği mi? Origin/Referer başlığı olan ya da oturum çerezi taşıyan
 * istekler tarayıcı sayılır; Authorization başlığı olan istekler istemci
 * (mobil) sayılır.
 */
export function isBrowserRequest(req: Request): boolean {
  if (sessionTokenFromCookie(req)) return true;
  return Boolean(req.headers.origin || req.headers.referer);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF doğrulaması: yalnızca çerez tabanlı oturum kullanan tarayıcı
 * isteklerinde ve yalnızca durum değiştiren metotlarda zorunludur.
 * Bearer belirteçli istekler (mobil) bundan muaftır: tarayıcı onlara
 * kendiliğinden kimlik bilgisi ekleyemez.
 */
export function csrfViolation(req: Request, sessionToken: string): string | null {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return null;
  const header = req.headers[NETWORK_CSRF_HEADER];
  const headerToken = typeof header === "string" ? header : "";
  const cookieToken = readCookie(req, csrfCookieName(req)) ?? readCookie(req, NETWORK_CSRF_COOKIE) ?? "";
  if (!headerToken) return "csrf_token_missing";
  if (!cookieToken) return "csrf_cookie_missing";
  if (headerToken.length !== cookieToken.length) return "csrf_token_mismatch";
  const a = Buffer.from(headerToken);
  const b = Buffer.from(cookieToken);
  if (!timingSafeEqual(a, b)) return "csrf_token_mismatch";
  if (!verifyCsrfToken(headerToken, sessionToken)) return "csrf_token_invalid";
  return null;
}

/** Testlerde saat/sır bağımsız doğrulama yapılabilmesi için. */
export function resetWebSessionStateForTests(): void {
  // Modül durum tutmuyor; API tutarlılığı için var.
}
