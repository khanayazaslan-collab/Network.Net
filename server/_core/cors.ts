import type { Request, RequestHandler } from "express";
import { BlockList, isIP } from "node:net";

const LOOPBACK_IPS = new BlockList();
LOOPBACK_IPS.addSubnet("127.0.0.0", 8, "ipv4");
LOOPBACK_IPS.addAddress("::1", "ipv6");
LOOPBACK_IPS.addSubnet("::ffff:127.0.0.0", 104, "ipv6");

/**
 * Eski barındırma adresi artık varsayılan olarak GÜVENİLMEZ. Bir alan adı CORS izin
 * listesine yalnızca NETWORK_PUBLIC_URL ile açıkça yapılandırıldığında girer
 * (fail-closed). Eski davranış gerekirse NETWORK_TRUST_LEGACY_PUBLIC_ORIGIN=1 ile
 * bilinçli olarak açılır.
 */
const LEGACY_NETWORK_PUBLIC_ORIGIN = "https://networkapp-mxwz3qgp.manus.space";

function legacyOriginTrusted(): boolean {
  return process.env.NETWORK_TRUST_LEGACY_PUBLIC_ORIGIN === "1";
}

function configuredOrigin(
  name:
    | "EXPO_PACKAGER_PROXY_URL"
    | "EXPO_WEB_PREVIEW_URL"
    | "NETWORK_PUBLIC_URL",
): string | null {
  const value = process.env[name];
  if (!value) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      url.origin === value
      ? value
      : null;
  } catch {
    return null;
  }
}

function pairedPreviewOrigin(packagerOrigin: string): string | null {
  const url = new URL(packagerOrigin);
  const previewHostname = url.hostname.replace(/^8081-/, "8328-");
  if (previewHostname === url.hostname) return null;
  url.hostname = previewHostname;
  return url.origin;
}

export function trustedExpoWebOrigins(): Set<string> {
  const origins = new Set<string>();
  const packager = configuredOrigin("EXPO_PACKAGER_PROXY_URL");
  const preview = configuredOrigin("EXPO_WEB_PREVIEW_URL");
  const configuredPublic = configuredOrigin("NETWORK_PUBLIC_URL");
  const publicApp = configuredPublic
    ? configuredPublic
    : legacyOriginTrusted()
      ? LEGACY_NETWORK_PUBLIC_ORIGIN
      : null;
  // Loopback origins are request-local below. Never put one in this process-wide set: the
  // same starter can also be reached through a remote API host.
  for (const configured of [packager, preview, publicApp]) {
    if (!configured) continue;
    if (configured && !originHasLoopbackHostname(configured))
      origins.add(configured);
  }
  // Backward-compatible production fallback while every runtime starts injecting the explicit
  // 8328 origin. Localhost cannot use hostname prefix derivation and is handled only by exact env.
  if (packager && !originHasLoopbackHostname(packager)) {
    const paired = pairedPreviewOrigin(packager);
    if (paired) origins.add(paired);
  }
  return origins;
}

export function isLoopbackApiHost(hostname: string): boolean {
  const normalized = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
  if (normalized === "localhost" || normalized.endsWith(".localhost")) {
    return true;
  }
  const family = isIP(normalized);
  if (family === 0) return false;
  return LOOPBACK_IPS.check(normalized, family === 4 ? "ipv4" : "ipv6");
}

function originHasLoopbackHostname(origin: string): boolean {
  try {
    return isLoopbackApiHost(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function originMatchesRequestHost(
  origin: string,
  hostHeader: string | undefined,
  requestHostname: string,
): boolean {
  if (!hostHeader) return false;
  try {
    const parsed = new URL(origin);
    if (
      parsed.origin !== origin ||
      parsed.host.toLowerCase() !== hostHeader.trim().toLowerCase()
    ) {
      return false;
    }
    // Public application pages and their API share a host over HTTPS. Local HTTP
    // is allowed only for loopback development; public sites must use HTTPS.
    return (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && isLoopbackApiHost(requestHostname))
    );
  } catch {
    return false;
  }
}

function configuredLocalExpoWebOrigins(): Set<string> {
  const packager = configuredOrigin("EXPO_PACKAGER_PROXY_URL");
  const preview = configuredOrigin("EXPO_WEB_PREVIEW_URL");
  const origins = new Set<string>();
  // Keep the conventional Metro origins for local development only when the
  // runtime has not supplied explicit origins. Explicit configuration narrows
  // the allowlist to those exact origins.
  if (process.env.NODE_ENV !== "production" && !packager && !preview) {
    origins.add("http://localhost:8081");
    origins.add("http://127.0.0.1:8081");
  }
  for (const origin of [packager, preview]) {
    if (!origin) continue;
    const url = new URL(origin);
    if (url.protocol === "http:" && isLoopbackApiHost(url.hostname))
      origins.add(origin);
  }
  return origins;
}

/**
 * Tek bir kaynağın (Origin) bu istek için izinli olup olmadığını söyler.
 * Güvenlik duvarı (security-guard) da aynı kararı kullanır; böylece CORS ve
 * yazma isteği doğrulaması tek bir doğruluk kaynağından beslenir.
 */
export function createOriginPolicy(
  allowedOrigins = trustedExpoWebOrigins(),
  localApiRequest = (hostname: string) => isLoopbackApiHost(hostname),
): (origin: string, req: Request) => boolean {
  return (origin, req) => {
    const loopbackOrigin = originHasLoopbackHostname(origin);
    const allowedLocalOrigin =
      loopbackOrigin &&
      localApiRequest(req.hostname) &&
      configuredLocalExpoWebOrigins().has(origin);
    const allowedConfiguredOrigin =
      !loopbackOrigin && allowedOrigins.has(origin);
    const allowedSameOrigin = originMatchesRequestHost(
      origin,
      req.get("host"),
      req.hostname,
    );
    return allowedConfiguredOrigin || allowedLocalOrigin || allowedSameOrigin;
  };
}

export function createCorsMiddleware(
  allowedOrigins = trustedExpoWebOrigins(),
  localApiRequest = (hostname: string) => isLoopbackApiHost(hostname),
): RequestHandler {
  const originPolicy = createOriginPolicy(allowedOrigins, localApiRequest);
  return (req, res, next) => {
    const origin = req.headers.origin;
    res.vary("Origin");

    // Native Expo requests do not carry Origin and authenticate with a Bearer token.
    if (!origin) {
      next();
      return;
    }
    if (!originPolicy(origin, req)) {
      res.status(403).json({ error: "origin_not_allowed" });
      return;
    }

    res.header("Access-Control-Allow-Origin", origin);
    res.header(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    );
    res.header(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, Authorization, X-Requested-With",
    );
    res.header("Access-Control-Allow-Credentials", "true");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  };
}
