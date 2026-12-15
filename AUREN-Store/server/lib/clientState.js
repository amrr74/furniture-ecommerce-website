/**
 * =========================================================
 * server/lib/clientState.js
 * مين صاحب السلة والإعدادات؟  Who owns the cart and the preferences?
 *
 * The browser keeps ONE localStorage item: currentUser (the login session).
 * Everything else the site remembers (cart, theme, language) lives here, in
 * the data/*.json files, and is looked up by an owner key:
 *
 *   user:<id>        a logged-in account. The id comes from the signed token,
 *                    never from the browser, so nobody can read or write
 *                    another account's cart by changing a request.
 *   guest:<random>   a visitor who is not logged in. The random id lives in an
 *                    httpOnly cookie, so page scripts cannot read it either.
 * =========================================================
 */
import crypto from "node:crypto";
import { readJson, updateJson } from "./jsonFile.js";

export const CLIENT_COOKIE = "auren_client";
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const SID_PATTERN = /^[a-f0-9]{32}$/;

const CART_FILE = "carts.json";
const PREFS_FILE = "preferences.json";

export const DEFAULT_PREFERENCES = { theme: "dark", lang: "en" };

/** Reads one cookie without the cookie-parser package. */
function cookieValue(req, name) {
  const header = String(req.headers?.cookie || "");
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * Resolves the owner of the request's saved state.
 * A valid login token wins; otherwise a guest cookie is created when missing.
 */
export async function resolveClientOwner(req, res) {
  const payload = req.auth || null;
  if (payload?.sub) {
    const users = await readJson("users.json", []);
    const user = users.find((item) => item.id === payload.sub);
    if (user) return { owner: `user:${user.id}`, user };
  }

  let sid = cookieValue(req, CLIENT_COOKIE);
  if (!SID_PATTERN.test(sid)) {
    sid = crypto.randomBytes(16).toString("hex");
    res.cookie(CLIENT_COOKIE, sid, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: ONE_YEAR_MS
    });
  }
  return { owner: `guest:${sid}`, sid };
}

/* ------------------------------ cart ------------------------------ */

export async function readCartRecord(owner) {
  const carts = await readJson(CART_FILE, []);
  const found = carts.find((cart) => cart.owner === owner);
  return {
    items: Array.isArray(found?.items) ? found.items : [],
    updatedAt: found?.updatedAt ?? null
  };
}

export async function writeCartRecord(owner, items) {
  return updateJson(CART_FILE, [], (carts) => {
    const updatedAt = new Date().toISOString();
    const found = carts.find((cart) => cart.owner === owner);
    if (found) {
      found.items = items;
      found.updatedAt = updatedAt;
      return found;
    }
    const created = { owner, items, updatedAt };
    carts.push(created);
    return created;
  });
}

/* --------------------------- preferences -------------------------- */

export async function readPreferences(owner) {
  const records = await readJson(PREFS_FILE, []);
  const found = records.find((record) => record.owner === owner);
  return {
    theme: found?.theme || DEFAULT_PREFERENCES.theme,
    lang: found?.lang || DEFAULT_PREFERENCES.lang,
    updatedAt: found?.updatedAt ?? null
  };
}

export async function writePreferences(owner, preferences) {
  return updateJson(PREFS_FILE, [], (records) => {
    const updatedAt = new Date().toISOString();
    const found = records.find((record) => record.owner === owner);
    if (found) {
      found.theme = preferences.theme;
      found.lang = preferences.lang;
      found.updatedAt = updatedAt;
      return found;
    }
    const created = { owner, theme: preferences.theme, lang: preferences.lang, updatedAt };
    records.push(created);
    return created;
  });
}
