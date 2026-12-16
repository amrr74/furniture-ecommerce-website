/**
 * =========================================================
 * server/lib/jsonFile.js
 * قراءة وكتابة ملفات الـ JSON بأمان.
 * The data folder IS the database: one JSON file per collection.
 *
 * Two rules make this safe enough for a small store:
 *   1. writeJson writes a temporary file first, then renames it.
 *      A crash in the middle can never leave a half-written JSON file.
 *   2. updateJson runs one change at a time per file (a queue), so two
 *      requests at the same moment cannot overwrite each other.
 * =========================================================
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "../config.js";

const COLLECTIONS = [
  "products.json",
  "users.json",
  "orders.json",
  "messages.json",
  "subscribers.json",
  "carts.json",
  "preferences.json"
];

// One promise chain per file name.
const queues = new Map();

export const filePath = (name) => path.join(DATA_DIR, name);

/** Creates the data folder and any missing collection file (empty array). */
export async function ensureDataFiles() {
  await mkdir(DATA_DIR, { recursive: true });
  for (const name of COLLECTIONS) {
    try {
      await readFile(filePath(name), "utf8");
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
      await writeJson(name, []);
    }
  }
}

/** Reads a collection. A missing file counts as an empty list. */
export async function readJson(name, fallback = []) {
  let text;
  try {
    text = await readFile(filePath(name), "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return structuredClone(fallback);
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch {
    // Better to stop than to overwrite a file a human is editing by hand.
    throw new Error(`${name} is not valid JSON. Fix it (or delete it) and restart the server.`);
  }
}

/** Writes a collection atomically (temp file + rename), pretty-printed for humans. */
export async function writeJson(name, value) {
  await mkdir(DATA_DIR, { recursive: true });
  const target = filePath(name);
  const temp = `${target}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temp, target);
}

/**
 * Read -> change -> save, one change at a time.
 *   await updateJson("users.json", [], (users) => { users.push(user); });
 * If `updater` throws, nothing is written.
 */
export function updateJson(name, fallback, updater) {
  const previous = queues.get(name) ?? Promise.resolve();
  const next = previous.then(async () => {
    const data = await readJson(name, fallback);
    const result = await updater(data);
    await writeJson(name, data);
    return result;
  });
  // Keep the queue alive even when this change fails.
  queues.set(
    name,
    next.then(
      () => {},
      () => {}
    )
  );
  return next;
}

/** "usr-7" -> 7, used to build the next readable id. */
export function nextNumberId(list, prefix) {
  const max = list.reduce((highest, item) => {
    const number = Number(String(item?.id ?? "").replace(/\D/g, ""));
    return Number.isFinite(number) ? Math.max(highest, number) : highest;
  }, 0);
  return `${prefix}-${max + 1}`;
}
