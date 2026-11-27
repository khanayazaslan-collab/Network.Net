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

async function startServer() {
  await seedProtectedOwner();
  const app = express();
  const server = createServer(app);

  app.use(createCorsMiddleware());
  app.use(clearLegacySessionCookie());

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerNetworkRoutes(app);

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

  const port = parseInt(process.env.PORT || "3000");
  server.listen(port, () => {
    console.log("[api] server listening");
  });
}

startServer().catch(() => {
  console.error("[api] server failed to start");
});
