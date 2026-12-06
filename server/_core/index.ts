import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { createCorsMiddleware } from "./cors";
import { clearLegacySessionCookie } from "./cookies";
import { registerNetworkRoutes } from "../network/routes";
import { seedProtectedOwner } from "../network/owner";
import { MAX_MEDIA_JSON_BODY_BYTES } from "../../shared/media-limits";

async function startServer() {
  await seedProtectedOwner();
  const app = express();
  const server = createServer(app);

  // Only the local tunnel containers can reach this service, through one proxy hop.
  // Trusting that hop gives request limits the real client IP instead of one shared key.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'self' https://musteri.verisunucu.net",
    );
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
    if (req.secure) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    next();
  });

  app.use(createCorsMiddleware());
  app.use(clearLegacySessionCookie());

  app.use(
    "/api/network/media",
    express.json({ limit: MAX_MEDIA_JSON_BODY_BYTES }),
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "100kb", extended: true, parameterLimit: 1000 }));
  app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (error && typeof error === "object" && "status" in error) {
      const status = Number((error as { status?: unknown }).status);
      if (status === 413) {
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
  registerNetworkRoutes(app, server);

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
  if (process.env.NODE_ENV === "production") {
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
