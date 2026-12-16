/**
 * =========================================================
 * scripts/preflight.js
 * فحص سريع قبل التشغيل: نسخة Node والباكتدج.
 *
 * Runs automatically before `npm run dev`. It only checks things that
 * actually stop the project from starting, and prints the exact fix.
 * =========================================================
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fail(lines) {
  console.error("");
  lines.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}

const [major, minor] = process.versions.node.split(".").map(Number);
const nodeOk =
  major > 22 || (major === 22 && minor >= 12) || (major === 20 && minor >= 19);

if (!nodeOk) {
  fail([
    `Node.js ${process.versions.node} is too old for this project.`,
    "It needs Node 20.19 or newer (Node 22 LTS is the safest choice).",
    "",
    "Fix: download the LTS installer from https://nodejs.org , install it,",
    "close this window, open a new one, and run `npm run dev` again."
  ]);
}

if (!existsSync(path.join(ROOT_DIR, "node_modules", "vite", "package.json"))) {
  fail([
    "The packages are not installed yet (node_modules is missing).",
    "",
    "Run this once, inside the project folder:",
    "",
    "    npm install",
    "",
    "Then start the project with:",
    "",
    "    npm run dev"
  ]);
}
