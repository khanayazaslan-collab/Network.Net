import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express, { type Request, type Response } from "express";
import type { Server } from "node:http";
import {
  createCorsMiddleware,
  isLoopbackApiHost,
  trustedExpoWebOrigins,
} from "../server/_core/cors";
import {
  clearLegacySessionCookie,
  currentSessionCookie,
  getLegacySessionCookieOptions,
  getSessionCookieName,
  getSessionCookieOptions,
} from "../server/_core/cookies";
import { LEGACY_COOKIE_NAME, SESSION_COOKIE_SUFFIX } from "../shared/const";

let server: Server | null = null;

beforeEach(() => {
  // The real Mobile runtime injects both values. Each test owns its complete origin input so
  // a platform URL cannot leak into a case that intentionally exercises only loopback data.
  vi.stubEnv("EXPO_PACKAGER_PROXY_URL", "");
  vi.stubEnv("EXPO_WEB_PREVIEW_URL", "");
});

afterEach(async () => {
  vi.unstubAllEnvs();
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server?.close((error) => (error ? reject(error) : resolve()));
  });
  server = null;
});

async function testServer(
  localApi = true,
  allowedOrigins = new Set([
    "https://8081-sandbox.example.test",
    "https://8328-sandbox.example.test",
  ]),
): Promise<string> {
  const app = express();
  app.use(createCorsMiddleware(allowedOrigins, () => localApi));
  app.get("/read", (_req, res) => res.json({ ok: true }));
  app.post("/write", (_req, res) => res.json({ ok: true }));
  server = app.listen(0);
  await new Promise<void>((resolve) => server?.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("missing test port");
  return `http://127.0.0.1:${address.port}`;
}

describe("Mobile API origin and cookie isolation", () => {
  it("trusts the published app origin only when explicitly configured", () => {
    vi.stubEnv("NETWORK_PUBLIC_URL", "https://networkapp-mxwz3qgp.manus.space");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv(
      "EXPO_PACKAGER_PROXY_URL",
      "https://8081-sandbox.region.preview.example.test",
    );
    vi.stubEnv(
      "EXPO_WEB_PREVIEW_URL",
      "https://8328-sandbox.region.preview.example.test",
    );
    expect([...trustedExpoWebOrigins()].sort()).toEqual([
      "https://8081-sandbox.region.preview.example.test",
      "https://8328-sandbox.region.preview.example.test",
      "https://networkapp-mxwz3qgp.manus.space",
    ]);
  });

  it("uses an explicitly configured HTTPS public app origin when available", () => {
    vi.stubEnv("NETWORK_PUBLIC_URL", "https://network.example.com");
    expect(trustedExpoWebOrigins().has("https://network.example.com")).toBe(
      true,
    );
    expect(
      trustedExpoWebOrigins().has("https://networkapp-mxwz3qgp.manus.space"),
    ).toBe(false);
  });

  it.each(["GET", "POST", "OPTIONS"])(
    "rejects credentialed %s from an unpaired web origin",
    async (method) => {
      const base = await testServer();
      const response = await fetch(
        `${base}/${method === "GET" ? "read" : "write"}`,
        {
          method,
          headers: { Origin: "https://evil.example.test" },
        },
      );

      expect(response.status).toBe(403);
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    },
  );

  it.each([
    "https://3001-sandbox.example.test",
    "https://8328-other-sandbox.example.test",
    "https://evil.example.test",
  ])("rejects an unpaired preview origin: %s", async (origin) => {
    const base = await testServer();
    const response = await fetch(`${base}/read`, {
      headers: { Origin: origin },
    });
    expect(response.status).toBe(403);
  });

  it.each([
    "https://8081-sandbox.example.test",
    "https://8328-sandbox.example.test",
  ])("allows a paired Expo Web origin: %s", async (origin) => {
    const base = await testServer();
    const web = await fetch(`${base}/read`, {
      headers: { Origin: origin },
    });
    expect(web.status).toBe(200);
    expect(web.headers.get("access-control-allow-origin")).toBe(origin);
    expect(web.headers.get("access-control-allow-credentials")).toBe("true");
    expect(web.headers.get("vary")).toContain("Origin");
  });

  it("allows the published NETWORK site origin through the deployment proxy", async () => {
    const origin = "https://networkapp-mxwz3qgp.manus.space";
    vi.stubEnv("NETWORK_PUBLIC_URL", origin);
    const base = await testServer(false, trustedExpoWebOrigins());
    const response = await fetch(`${base}/write`, {
      method: "POST",
      headers: { Origin: origin },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
  });

  it("allows a same-origin write on a published application host", async () => {
    const base = await testServer(false);
    const response = await fetch(`${base}/write`, {
      method: "POST",
      headers: { Origin: base },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(base);
  });

  it("allows the exact same-host HTTPS origin behind TLS termination", () => {
    const origin = "https://networkapp.example.com";
    const headers = new Map<string, string>();
    let status = 200;
    let reachedRoute = false;
    const request = {
      headers: { origin },
      hostname: "networkapp.example.com",
      method: "POST",
      get: (name: string) =>
        name.toLowerCase() === "host" ? "networkapp.example.com" : undefined,
    } as unknown as Request;
    const responseObject = {
      vary: () => responseObject,
      header: (name: string, value: string) => {
        headers.set(name.toLowerCase(), value);
        return responseObject;
      },
      status: (code: number) => {
        status = code;
        return responseObject;
      },
      json: () => responseObject,
      sendStatus: (code: number) => {
        status = code;
        return responseObject;
      },
    } as unknown as Response;

    createCorsMiddleware(new Set(), () => false)(
      request,
      responseObject,
      () => {
        reachedRoute = true;
      },
    );

    expect(status).toBe(200);
    expect(reachedRoute).toBe(true);
    expect(headers.get("access-control-allow-origin")).toBe(origin);
  });

  it("allows only the exact dynamic packager and Dashboard origins for a loopback API", async () => {
    vi.stubEnv("EXPO_PACKAGER_PROXY_URL", "http://localhost:48081");
    vi.stubEnv("EXPO_WEB_PREVIEW_URL", "http://127.0.0.1:48328");
    const base = await testServer();
    for (const origin of ["http://localhost:48081", "http://127.0.0.1:48328"]) {
      const local = await fetch(`${base}/read`, {
        headers: { Origin: origin },
      });
      expect(local.status).toBe(200);
      expect(local.headers.get("access-control-allow-origin")).toBe(origin);
    }
    const guessed = await fetch(`${base}/read`, {
      headers: { Origin: "http://localhost:8081" },
    });
    expect(guessed.status).toBe(403);
    expect(isLoopbackApiHost("127.0.0.1")).toBe(true);
    expect(isLoopbackApiHost("127.0.0.42")).toBe(true);
    expect(isLoopbackApiHost("app.localhost.")).toBe(true);
    expect(isLoopbackApiHost("[::1]")).toBe(true);
    expect(isLoopbackApiHost("[::ffff:7f00:1]")).toBe(true);
    expect(isLoopbackApiHost("3000-sandbox.preview.example.test")).toBe(false);
  });

  it("rejects localhost for a remote API even in development mode", async () => {
    vi.stubEnv("EXPO_PACKAGER_PROXY_URL", "http://localhost:48081");
    vi.stubEnv("EXPO_WEB_PREVIEW_URL", "http://127.0.0.1:48328");
    const base = await testServer(false);
    for (const origin of ["http://localhost:48081", "http://127.0.0.1:48328"]) {
      const remote = await fetch(`${base}/read`, {
        headers: { Origin: origin },
      });
      expect(remote.status).toBe(403);
    }
  });

  it.each([
    "http://localhost.:8081",
    "http://app.localhost:8081",
    "http://127.0.0.42:8081",
    "http://2130706433:8081",
    "http://[0:0:0:0:0:0:0:1]:8081",
    "http://[::ffff:127.0.0.1]:8081",
    "https://localhost:8081",
    "http://127.0.0.42:9090",
    "https://[::ffff:127.0.0.1]:8081",
  ])(
    "never promotes a loopback-equivalent origin into the remote API allowlist: %s",
    async (origin) => {
      const previousPackager = process.env.EXPO_PACKAGER_PROXY_URL;
      try {
        process.env.EXPO_PACKAGER_PROXY_URL = origin;
        // Eski barındırma adresi artık varsayılan olarak güvenilmez (fail-closed):
        // açıkça yapılandırılmadıkça izin listesi boş kalır.
        expect([...trustedExpoWebOrigins()]).toEqual([]);
        const base = await testServer(false, new Set([origin]));
        const remote = await fetch(`${base}/read`, {
          headers: { Origin: origin },
        });
        expect(remote.status).toBe(403);
      } finally {
        if (previousPackager === undefined)
          delete process.env.EXPO_PACKAGER_PROXY_URL;
        else process.env.EXPO_PACKAGER_PROXY_URL = previousPackager;
      }
    },
  );

  it("keeps native no-Origin requests separate", async () => {
    const base = await testServer();
    const native = await fetch(`${base}/write`, { method: "POST" });
    expect(native.status).toBe(200);
    expect(native.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("keeps session cookies host-only across different sandbox API hosts", () => {
    for (const hostname of [
      "3000-sandbox-a.preview.example.test",
      "3000-sandbox-b.preview.example.test",
    ]) {
      const options = getSessionCookieOptions({
        protocol: "https",
        headers: {},
        hostname,
      } as Request);
      expect(options).not.toHaveProperty("domain");
      expect(options).toMatchObject({
        httpOnly: true,
        path: "/",
        sameSite: "none",
        secure: true,
      });
    }
  });

  it("ignores the old parent-domain cookie when the project cookie is also present", () => {
    const request = {
      protocol: "https",
      headers: {},
      hostname: "3000-sandbox.preview.example.test",
    } as Request;
    const currentName = getSessionCookieName(request);
    const tossableParentName = `manus_session_${SESSION_COOKIE_SUFFIX}`;
    expect(currentName.startsWith("__Host-")).toBe(true);
    expect(
      getSessionCookieName({ ...request, protocol: "http" } as Request),
    ).toBe(`manus_local_session_${SESSION_COOKIE_SUFFIX}`);
    for (const cookie of [
      `${LEGACY_COOKIE_NAME}=legacy-token; ${currentName}=current-project-token`,
      `${tossableParentName}=attacker-token; ${currentName}=current-project-token`,
      `${currentName}=current-project-token; ${LEGACY_COOKIE_NAME}=legacy-token`,
    ]) {
      expect(
        currentSessionCookie({
          ...request,
          headers: { cookie },
        } as Request),
      ).toBe("current-project-token");
    }
  });

  it("expires the legacy parent-domain cookie from a recognized preview API host", () => {
    const previousPackager = process.env.EXPO_PACKAGER_PROXY_URL;
    process.env.EXPO_PACKAGER_PROXY_URL =
      "https://8081-sandbox.preview.example.test";
    const cleared: Array<{ name: string; options: unknown }> = [];
    try {
      const middleware = clearLegacySessionCookie();
      middleware(
        {
          protocol: "https",
          headers: {},
          hostname: "3000-sandbox.preview.example.test",
        } as Request,
        {
          clearCookie: (name: string, options: unknown) => {
            cleared.push({ name, options });
          },
        } as never,
        () => {},
      );
    } finally {
      if (previousPackager === undefined)
        delete process.env.EXPO_PACKAGER_PROXY_URL;
      else process.env.EXPO_PACKAGER_PROXY_URL = previousPackager;
    }
    expect(cleared).toEqual([
      {
        name: LEGACY_COOKIE_NAME,
        options: expect.objectContaining({
          domain: ".example.test",
          path: "/",
          secure: true,
        }),
      },
    ]);
  });

  it("does not synthesize a parent Domain outside a recognized preview API host", () => {
    const previousPackager = process.env.EXPO_PACKAGER_PROXY_URL;
    process.env.EXPO_PACKAGER_PROXY_URL =
      "https://8081-sandbox.preview.example.test";
    const options = getLegacySessionCookieOptions({
      protocol: "https",
      headers: {},
      hostname: "api.customer.example",
    } as Request);
    expect(options.domain).toBeUndefined();
    if (previousPackager === undefined)
      delete process.env.EXPO_PACKAGER_PROXY_URL;
    else process.env.EXPO_PACKAGER_PROXY_URL = previousPackager;
  });
});
