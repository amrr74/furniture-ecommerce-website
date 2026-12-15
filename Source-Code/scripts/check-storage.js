/**
 * =========================================================
 * scripts/check-storage.js
 * فحص قاعدة التخزين: localStorage فيه عنصر واحد بس — currentUser.
 *
 *   npm run test:storage
 *
 * It reads the source (no browser needed) and fails when:
 *   - any file other than src/services/authStorage.js touches localStorage,
 *   - sessionStorage / indexedDB is used anywhere,
 *   - the saved key is not exactly "currentUser",
 *   - more than one localStorage.setItem exists (one key, one write path),
 *   - the legacy cleanup would remove anything but the known old Auren keys.
 * =========================================================
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "../server/config.js";

const SRC = path.join(ROOT_DIR, "src");
const STORAGE_FILE = path.join(SRC, "services", "authStorage.js");

let passed = 0;
const failures = [];

function check(name, ok, extra = "") {
  if (ok) {
    passed += 1;
    return;
  }
  failures.push(`${name}${extra ? ` (${extra})` : ""}`);
  console.log(`FAIL  ${name}${extra ? ` (${extra})` : ""}`);
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (/\.(js|jsx|ts|tsx)$/.test(entry)) files.push(full);
  }
  return files;
}

/** Removes line and block comments so documentation may mention localStorage. */
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

const files = walk(SRC);
const sources = new Map(files.map((file) => [file, stripComments(readFileSync(file, "utf8"))]));
const storage = sources.get(STORAGE_FILE);

check("authStorage.js exists", Boolean(storage));

const touchingStorage = [...sources].filter(([, text]) => /\blocalStorage\b/.test(text)).map(([file]) => path.relative(SRC, file));
check(
  "only authStorage.js touches localStorage",
  touchingStorage.length === 1 && touchingStorage[0] === path.join("services", "authStorage.js"),
  touchingStorage.join(", ")
);

const usesSessionStorage = [...sources].filter(([, text]) => /\bsessionStorage\b|\bindexedDB\b/.test(text));
check("no sessionStorage or indexedDB anywhere", usesSessionStorage.length === 0, usesSessionStorage.map(([f]) => path.relative(SRC, f)).join(", "));

check("the single key is currentUser", /SESSION_KEY\s*=\s*"currentUser"/.test(storage || ""));

const setItemCalls = (storage || "").match(/localStorage\.setItem\(/g) || [];
check("exactly one localStorage.setItem (one key, one place)", setItemCalls.length === 1, `${setItemCalls.length} found`);

const setCalls = (storage || "").match(/(?<!function )safeSet\([^)]*\)/g) || [];
check("every write goes through the one key", setCalls.every((call) => call.includes("SESSION_KEY")), setCalls.join(" | "));

const legacyBlock = (storage || "").match(/LEGACY_KEYS\s*=\s*\[([^\]]*)\]/)?.[1] ?? "";
const legacyKeys = [...legacyBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
check("legacy keys are listed explicitly", legacyKeys.length > 0, legacyBlock);
check(
  "legacy keys are all old Auren keys",
  legacyKeys.every((key) => key.startsWith("auren-")),
  legacyKeys.join(", ")
);
check(
  "legacy keys are only removed, never written",
  !legacyKeys.some((key) => new RegExp(`setItem\\([^)]*"${key}"`).test(storage || ""))
);

const cartLocal = [...sources].filter(([file, text]) => /auren-cart|auren-theme|auren-lang/.test(text) && path.basename(file) !== "authStorage.js");
check("the cart / theme / language are not saved in the browser", cartLocal.length === 0, cartLocal.map(([f]) => path.relative(SRC, f)).join(", "));

console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
