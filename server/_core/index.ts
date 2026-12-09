import "dotenv/config";
import express from "express";
import { existsSync } from "node:fs";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { createCorsMiddleware, createOriginPolicy } from "./cors";
import { clearLegacySessionCookie } from "./cookies";
import { registerNetworkRoutes, errorCode } from "../network/routes";
import { seedProtectedOwner } from "../network/owner";
import { MAX_MEDIA_JSON_BODY_BYTES } from "../../shared/media-limits";
import {
  blockedUserAgentGuard,
  hostGuard,
  noteBodyTooLarge,
  rateLimit,
  securityHeaders,
} from "../network/security-guard";

async function startServer() {
  await seedProtectedOwner();
  const app = express();
  const server = createServer(app);
  const isProduction = process.env.NODE_ENV === "production";

  // Only the local tunnel containers can reach this service, through one proxy hop.
  // Trusting that hop gives request limits the real client IP instead of one shared key.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  // ETag kapatılır: oturum/CSRF yanıtları ara bellekte tutulmasın.
  app.disable("etag");

  // Güvenlik duvarı katmanları: başlıklar -> Host -> Origin -> gövde -> hız limiti.
  app.use(securityHeaders({ isProduction }));
  app.use(hostGuard());
  const originPolicy = createOriginPolicy();
  const corsMiddleware = createCorsMiddleware();
  app.use(corsMiddleware);
  app.use(clearLegacySessionCookie());
  app.use(
    blockedUserAgentGuard(
      (process.env.NETWORK_BLOCKED_USER_AGENTS ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => {
          try {
            return new RegExp(value, "i");
          } catch {
            return null;
          }
        })
        .filter((value): value is RegExp => value !== null),
    ),
  );
  // Tüm API için geniş güvenlik ağı (uç nokta bazlı sınırlar bunun üstüne eklenir).
  app.use(
    "/api",
    rateLimit({ windowMs: 60_000, limit: 600, principalLimit: 600, scope: "api-global" }),
  );

  app.use(
    "/api/network/media",
    express.json({ limit: MAX_MEDIA_JSON_BODY_BYTES }),
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "100kb", extended: true, parameterLimit: 1000 }));
  app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (error && typeof error === "object" && "status" in error) {
      const status = Number((error as { status?: unknown }).status);
      if (status === 413) {
        noteBodyTooLarge(req);
        res.status(413).json({ error: "request_too_large" });
        return;
      }
      if (status === 400) {
        res.status(400).json({ error: "invalid_request_body" });
        return;
      }
    }
    next(error);
  });

  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerNetworkRoutes(app, { originPolicy, server });
  registerNetworkRoutes(app, { originPolicy });

  // Son yakalayıcı: hiçbir hata yanıtsız kalmaz (aksi halde istek asılı kalır).
  // /api/network rotalarındaki beklenmeyen hatalar (örn. veritabanı erişilemez)
  // tek bir yerde karşılanır: istemciye sır sızdırmayan kod, günlüğe kısa tanı.
  app.use(
    (
      error: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (res.headersSent) {
        next(error);
        return;
      }
      const code = errorCode(error);
      const unavailable =
        code.startsWith("ER_") || code === "ECONNREFUSED" || code === "ETIMEDOUT";
      console.error("[api] unhandled error", {
        code,
        path: req.path,
        message: error instanceof Error ? error.message : String(error),
      });
      res
        .status(unavailable ? 503 : 500)
        .json({ error: unavailable ? "database_unavailable" : "internal_error" });
    },
  );

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  const webRoot = `${process.cwd()}/web-dist`;
  if (isProduction) {
    app.use(
      express.static(webRoot, {
        index: "index.html",
        setHeaders(response, filePath) {
          response.setHeader("Cache-Control", "no-store");
          if (filePath.endsWith("service-worker.js")) {
            response.setHeader("Service-Worker-Allowed", "/");
          }
        },
      }),
    );
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/") || !req.accepts("html")) {
        next();
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      // Yol adıyla eşleşen bir sayfa varsa onu sun (`/stream` → `stream.html`),
      // yoksa uygulama kabuğuna düş. Aksi hâlde `/stream` ana sayfayı açıyor ve
      // yeni sekme adresi elle yazılmadıkça görünmüyordu.
      const clean = req.path.replace(/^\/+/, "").replace(/\/+$/, "");
      const candidates = [
        `${webRoot}/${clean}.html`,
        `${webRoot}/${clean}/index.html`,
        `${webRoot}/(tabs)/${clean}.html`,
      ];
      for (const candidate of candidates) {
        if (!clean || !existsSync(candidate)) continue;
        res.sendFile(candidate, (error) => {
          if (error) next(error);
        });
        return;
      }
      res.sendFile(`${webRoot}/index.html`, (error) => {
        if (error) next(error);
      });
    });
  }

  const port = parseInt(process.env.PORT || "8081");
  server.listen(port, () => {
    console.log("[api] server listening");
  });
}

startServer().catch(() => {
  console.error("[api] server failed to start");
});
