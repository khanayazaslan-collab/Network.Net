import { describe, expect, it } from "vitest";
import type { Request } from "express";
import {
  createCsrfToken,
  csrfViolation,
  isBrowserRequest,
  sessionCookieName,
  sessionTokenFromCookie,
  verifyCsrfToken,
} from "../server/network/web-session";

function makeRequest(
  overrides: {
    method?: string;
    cookie?: string;
    csrfHeader?: string;
    authorization?: string;
    origin?: string;
    protocol?: string;
  } = {},
): Request {
  return {
    method: overrides.method ?? "GET",
    protocol: overrides.protocol ?? "http",
    headers: {
      ...(overrides.cookie ? { cookie: overrides.cookie } : {}),
      ...(overrides.csrfHeader ? { "x-network-csrf": overrides.csrfHeader } : {}),
      ...(overrides.authorization ? { authorization: overrides.authorization } : {}),
      ...(overrides.origin ? { origin: overrides.origin } : {}),
    },
  } as unknown as Request;
}

describe("web session: HttpOnly çerez + CSRF", () => {
  it("üretilen CSRF belirteci yalnızca kendi oturumunda geçerlidir", () => {
    const token = createCsrfToken("session-a");
    expect(verifyCsrfToken(token, "session-a")).toBe(true);
    expect(verifyCsrfToken(token, "session-b")).toBe(false);
    expect(verifyCsrfToken("garbage", "session-a")).toBe(false);
    expect(verifyCsrfToken("", "session-a")).toBe(false);
  });

  it("kurcalanmış CSRF belirtecini reddeder", () => {
    const token = createCsrfToken("session-a");
    const [nonce, mac] = token.split(".");
    const tampered = `${nonce}.${mac.slice(0, -2)}AA`;
    expect(verifyCsrfToken(tampered, "session-a")).toBe(false);
  });

  it("CSRF başlığı olmayan yazma isteğini reddeder", () => {
    const token = createCsrfToken("session-a");
    const req = makeRequest({ method: "POST", cookie: `network_csrf=${token}` });
    expect(csrfViolation(req, "session-a")).toBe("csrf_token_missing");
  });

  it("çerezdeki belirteç ile başlıktaki belirteç aynı olmalı", () => {
    const token = createCsrfToken("session-a");
    const other = createCsrfToken("session-a");
    const req = makeRequest({
      method: "POST",
      cookie: `network_csrf=${token}`,
      csrfHeader: other,
    });
    expect(csrfViolation(req, "session-a")).toBe("csrf_token_mismatch");
  });

  it("başka oturumun CSRF belirtecini kabul etmez", () => {
    const foreign = createCsrfToken("session-b");
    const req = makeRequest({
      method: "POST",
      cookie: `network_csrf=${foreign}`,
      csrfHeader: foreign,
    });
    expect(csrfViolation(req, "session-a")).toBe("csrf_token_invalid");
  });

  it("geçerli başlık + çerez çiftini kabul eder ve GET muaf tutulur", () => {
    const token = createCsrfToken("session-a");
    const post = makeRequest({
      method: "POST",
      cookie: `network_csrf=${token}`,
      csrfHeader: token,
    });
    expect(csrfViolation(post, "session-a")).toBeNull();
    const get = makeRequest({ method: "GET", cookie: `network_csrf=${token}` });
    expect(csrfViolation(get, "session-a")).toBeNull();
  });

  it("HTTPS'te __Host- önekli çerez adı kullanır ve çerezi okur", () => {
    const secure = makeRequest({ protocol: "https", cookie: "__Host-network_session=abc" });
    expect(sessionCookieName(secure)).toBe("__Host-network_session");
    expect(sessionTokenFromCookie(secure)).toBe("abc");

    const local = makeRequest({ cookie: "network_session=xyz" });
    expect(sessionCookieName(local)).toBe("network_session");
    expect(sessionTokenFromCookie(local)).toBe("xyz");
  });

  it("tarayıcı isteğini bearer belirteçli istemci isteğinden ayırır", () => {
    expect(isBrowserRequest(makeRequest({ cookie: "network_session=abc" }))).toBe(true);
    expect(isBrowserRequest(makeRequest({ origin: "https://example.test" }))).toBe(true);
    expect(isBrowserRequest(makeRequest({ authorization: "Bearer abc" }))).toBe(false);
  });
});
