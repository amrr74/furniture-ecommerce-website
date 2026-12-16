/**
 * =========================================================
 * server/index.js  -  runs the API as a normal Node server.
 *
 *   npm run server      API only, http://localhost:4000
 *   npm start           after `npm run build`: the site + the API on 4000
 *
 * You do NOT need this file to develop: `npm run dev` already serves the API
 * from the Vite dev server (see scripts/vite-api-plugin.js).
 * =========================================================
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { DATA_DIR, GROQ_API_KEY, PORT, ROOT_DIR } from "./config.js";
import { createApp } from "./app.js";
import { ensureDataFiles, readJson } from "./lib/jsonFile.js";

// In production the built site (dist/) is served by this same server.
const distDir = path.join(ROOT_DIR, "dist");
const serveDist = existsSync(path.join(distDir, "index.html"));

const app = createApp({ serveDist, distDir });

async function start() {
  await ensureDataFiles();

  const server = app.listen(PORT);

  server.on("listening", async () => {
    const users = await readJson("users.json", []);
    const admins = users.filter((user) => user.role === "admin");

    console.log("");
    console.log(`  AUREN STORE    http://localhost:${PORT}`);
    console.log(`  AUREN API      http://localhost:${PORT}/api/v1`);
    console.log(`  Data folder    ${DATA_DIR}`);
    console.log(`  Admin accounts ${admins.length}${admins.length ? ` (${admins.map((a) => a.email).join(", ")})` : ""}`);
    if (!serveDist) {
      console.log("  Site           no dist/ yet - run `npm run build` to serve the site from here too");
    }
    if (admins.length === 0) {
      console.log("  No admin yet   run:  npm run create-admin");
    }
    if (!GROQ_API_KEY) {
      console.log("  AI assistant   no GROQ_API_KEY -> using the built-in product search");
    }
    console.log("");
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      console.error("");
      console.error(`  Port ${PORT} is already in use.`);
      console.error("  Another copy of the server is probably still running.");
      console.error("  Close that terminal (or the other program using the port) and try again.");
      console.error("  To use a different port, put PORT=4001 in server/.env");
      console.error("");
      process.exit(1);
    }
    console.error("Could not start the server:", error);
    process.exit(1);
  });
}

start().catch((error) => {
  console.error("Could not start the server:", error);
  process.exit(1);
});
