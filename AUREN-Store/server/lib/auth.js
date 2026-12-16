/**
 * =========================================================
 * server/lib/auth.js
 * تشفير الباسورد + توقيع توكن الدخول.
 * Passwords are hashed with scrypt (built into Node, no extra package)
 * and the login token is a small signed JWT (HS256) built with node:crypto.
 * =========================================================
 */
import crypto from "node:crypto";
import { JWT_SECRET, TOKEN_TTL_MS } from "../config.js";

const SCRYPT_KEY_LENGTH = 64;

/** "scrypt$<salt>$<hash>" - the salt is random for every user. */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hash] = parts;
  const expected = Buffer.from(hash, "hex");
  if (expected.length === 0) return false;
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

const toBase64Url = (value) => Buffer.from(value).toString("base64url");
const sign = (data) => crypto.createHmac("sha256", JWT_SECRET).update(data).digest("base64url");

/** Creates a signed token: header.payload.signature */
export function signToken(payload, ttlMs = TOKEN_TTL_MS) {
  const now = Date.now();
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = toBase64Url(JSON.stringify({ ...payload, iat: now, exp: now + ttlMs }));
  const data = `${header}.${body}`;
  return `${data}.${sign(data)}`;
}

/** Returns the payload, or null when the token is fake, edited or expired. */
export function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const data = `${parts[0]}.${parts[1]}`;
  const expected = sign(data);
  const received = parts[2];
  if (expected.length !== received.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!payload || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
