import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "../config.js";

const IS_VERCEL = Boolean(process.env.VERCEL);
const RUNTIME_DIR = IS_VERCEL ? path.join("/tmp", "auren-data") : DATA_DIR;

const COLLECTIONS = [
  "products.json",
  "users.json",
  "orders.json",
  "messages.json",
  "subscribers.json",
  "carts.json",
  "preferences.json"
];

const queues = new Map();

export const filePath = (name) => path.join(RUNTIME_DIR, name);
const seedFilePath = (name) => path.join(DATA_DIR, name);

export async function ensureDataFiles() {
  await mkdir(RUNTIME_DIR, { recursive: true });
  for (const name of COLLECTIONS) {
    try {
      await readFile(filePath(name), "utf8");
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
      if (IS_VERCEL) {
        try {
          const seedText = await readFile(seedFilePath(name), "utf8");
          await writeFile(filePath(name), seedText, "utf8");
          continue;
        } catch (seedErr) {
          if (seedErr.code !== "ENOENT") throw seedErr;
        }
      }
      await writeJson(name, []);
    }
  }
}

export async function readJson(name, fallback = []) {
  let text;
  try {
    text = await readFile(filePath(name), "utf8");
  } catch (err) {
    if (err.code === "ENOENT" && IS_VERCEL) {
      try {
        text = await readFile(seedFilePath(name), "utf8");
      } catch (seedErr) {
        if (seedErr.code === "ENOENT") return structuredClone(fallback);
        throw seedErr;
      }
    } else if (err.code === "ENOENT") {
      return structuredClone(fallback);
    } else {
      throw err;
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${name} is not valid JSON. Fix it (or delete it) and restart the server.`);
  }
}

export async function writeJson(name, value) {
  await mkdir(RUNTIME_DIR, { recursive: true });
  const target = filePath(name);
  const temp = `${target}.tmp`;
  await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temp, target);
}

export function updateJson(name, fallback, updater) {
  const previous = queues.get(name) ?? Promise.resolve();
  const next = previous.then(async () => {
    const data = await readJson(name, fallback);
    const result = await updater(data);
    await writeJson(name, data);
    return result;
  });
  queues.set(
    name,
    next.then(
      () => {},
      () => {}
    )
  );
  return next;
}

export function nextNumberId(list, prefix) {
  const max = list.reduce((highest, item) => {
    const number = Number(String(item?.id ?? "").replace(/\D/g, ""));
    return Number.isFinite(number) ? Math.max(highest, number) : highest;
  }, 0);
  return `${prefix}-${max + 1}`;
}