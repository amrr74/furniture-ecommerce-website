/**
 * =========================================================
 * scripts/vite-api-plugin.js
 * يشغّل الـ API جوه سيرفر Vite نفسه.
 *
 * This is what makes `npm run dev` enough on its own: the Express app from
 * server/app.js is mounted as middleware inside the Vite dev server, so the
 * site and /api/v1/... answer on the same port (5173). No second terminal,
 * no proxy, no "the API is not running" errors.
 * =========================================================
 */
import { createApp } from "../server/app.js";
import { DATA_DIR, GROQ_API_KEY } from "../server/config.js";
import { ensureDataFiles, readJson } from "../server/lib/jsonFile.js";

export function aurenApiPlugin() {
  return {
    name: "auren-api",
    apply: "serve",
    async configureServer(server) {
      await ensureDataFiles();

      // Express handles /api/... first; every other request falls through to Vite.
      server.middlewares.use(createApp());

      const users = await readJson("users.json", []);
      const admins = users.filter((user) => user.role === "admin");

      console.log("");
      console.log("  AUREN API      /api/v1  (served by this same server, same address as the site)");
      console.log(`  Data folder    ${DATA_DIR}`);
      console.log(`  Admin accounts ${admins.length}${admins.length ? ` (${admins.map((a) => a.email).join(", ")})` : ""}`);
      if (admins.length === 0) {
        console.log("  No admin yet   run:  npm run create-admin");
      }
      if (!GROQ_API_KEY) {
        console.log("  AI assistant   no GROQ_API_KEY -> using the built-in product search");
      }
      console.log("");
    }
  };
}
