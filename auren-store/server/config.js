/**
 * =========================================================
 * server/config.js
 * كل إعدادات السيرفر في مكان واحد.
 * All server settings live here (port, data folder, secret, categories).
 * =========================================================
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Optional file: server/.env  (PORT, JWT_SECRET, GROQ_API_KEY, DATA_DIR)
// Node 22 can read it for us, so we do not need the dotenv package.
if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(path.join(ROOT_DIR, "server", ".env"));
  } catch {
    // no .env file -> the defaults below are used
  }
}

// Port of the API server (the React dev server runs on 5173 and proxies /api here).
export const PORT = Number(process.env.PORT) || 4000;

// Folder that holds products.json, users.json, orders.json, messages.json, subscribers.json.
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, "data");

// Secret used to sign login tokens. CHANGE IT in server/.env before going live.
export const JWT_SECRET = process.env.JWT_SECRET || "auren-dev-secret-change-me";

// How long a login token stays valid (7 days).
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Optional: lets the AI assistant talk to Groq. Without it the assistant still
// answers, using a simple search over products.json instead of the AI model.
export const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
export const GROQ_MODEL = process.env.GROQ_MODEL || "";

export const LOW_STOCK_THRESHOLD = 5;

// The four categories the admin form allows, with their Arabic labels.
export const CATEGORY_AR = {
  Living: "غرف المعيشة",
  Bedroom: "غرف النوم",
  Dining: "غرف الطعام",
  Lighting: "الإضاءة"
};

export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];
