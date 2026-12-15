/**
 * =========================================================
 * server/middleware.js
 * مين اللي بيكلمنا: زائر ولا يوزر ولا أدمن؟
 * Reads the "Authorization: Bearer <token>" header and loads the user
 * from data/users.json, so a removed user or a demoted admin loses
 * access immediately instead of when the token expires.
 * =========================================================
 */
import { readJson } from "./lib/jsonFile.js";
import { verifyToken } from "./lib/auth.js";
import { forbidden, unauthorized } from "./lib/errors.js";

/** The user shape we send to the browser (never the password hash). */
export const publicUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role || "customer",
  avatar: user.avatar ?? null
});

function tokenFrom(req) {
  const header = String(req.headers.authorization || "");
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/** Adds req.auth (the token payload) when the request has a valid token. Never blocks. */
export function attachUser(req, _res, next) {
  req.auth = verifyToken(tokenFrom(req)) || null;
  next();
}

async function loadUser(req) {
  const payload = req.auth || verifyToken(tokenFrom(req));
  if (!payload?.sub) throw unauthorized();
  const users = await readJson("users.json", []);
  const user = users.find((item) => item.id === payload.sub);
  if (!user) throw unauthorized();
  return user;
}

/** Login required (401 when missing). */
export async function requireUser(req, _res, next) {
  try {
    req.user = await loadUser(req);
    next();
  } catch (err) {
    next(err);
  }
}

/** Login required AND role === "admin" (401 / 403). */
export async function requireAdmin(req, _res, next) {
  try {
    const user = await loadUser(req);
    if (user.role !== "admin") throw forbidden();
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
