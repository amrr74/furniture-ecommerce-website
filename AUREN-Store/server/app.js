/**
 * =========================================================
 * server/app.js  -  the Express app itself (no port, no listen).
 *
 * The same app is used in two places:
 *   - development: mounted inside the Vite dev server (scripts/vite-api-plugin.js)
 *                  so `npm run dev` is ONE process on ONE port (5173) and
 *                  /api/... works without a second terminal.
 *   - production:  server/index.js listens on port 4000 and serves dist/ too.
 * =========================================================
 */
import path from "node:path";
import express from "express";
import { DATA_DIR } from "./config.js";
import { attachUser } from "./middleware.js";
import authRoutes from "./routes/auth.routes.js";
import productRoutes from "./routes/products.routes.js";
import orderRoutes from "./routes/orders.routes.js";
import publicRoutes from "./routes/public.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import stateRoutes from "./routes/state.routes.js";
import aiRoutes from "./routes/ai.routes.js";

/**
 * Builds the app. `serveDist` adds the built site (dist/) in production only,
 * so the dev server can never be shadowed by an old build.
 */
export function createApp({ serveDist = false, distDir = null } = {}) {
  const app = express();

  app.use(express.json({ limit: "2mb" }));
  app.use(attachUser);

  app.get("/api/v1/health", (_req, res) => res.json({ ok: true, dataDir: DATA_DIR }));

  app.use("/api/v1", authRoutes, productRoutes, orderRoutes, publicRoutes, aiRoutes, stateRoutes);
  // The admin router is mounted on its own path: everything inside it is admin-only.
  app.use("/api/v1/admin", adminRoutes);

  // Unknown API path -> JSON 404 (never the HTML page).
  app.use("/api", (_req, res) => res.status(404).json({ message: "Not found" }));

  if (serveDist && distDir) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => res.sendFile(path.join(distDir, "index.html")));
  }

  // One place that turns errors into the JSON shape the frontend expects.
  app.use(errorHandler);

  return app;
}

/** Express error handler: always answers JSON, never an HTML error page. */
export function errorHandler(error, _req, res, _next) {
  const status = Number(error?.status) || 500;
  if (status >= 500) console.error("[server]", error);
  res.status(status).json({ message: status >= 500 ? "Server error" : error.message });
}
