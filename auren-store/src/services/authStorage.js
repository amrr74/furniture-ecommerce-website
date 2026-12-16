/**
 * =========================================================
 * src/services/authStorage.js
 * ONE place that reads/writes the login session in the browser.
 * Used by:  AuthContext.jsx (login / logout)  and  api.js (adds the token to requests).
 *
 * STORAGE RULE FOR THIS PROJECT
 *   localStorage holds exactly ONE item: `currentUser`.
 *   It contains the signed-in account and its login token, nothing else.
 *   The cart, the theme and the language are saved on the server
 *   (data/carts.json and data/preferences.json), never in the browser.
 *
 * SECURITY NOTE FOR BACKEND:
 *   The token is kept in localStorage because this project talks to the API
 *   with an Authorization header. For production the safer option is an
 *   httpOnly + Secure + SameSite cookie set by the server: JavaScript can never
 *   read it, which blocks token theft through XSS. If the backend switches to
 *   cookies: send requests with credentials "include" (in api.js) and stop
 *   saving the token here.
 * =========================================================
 */
export const SESSION_KEY = "currentUser";

// Keys used by older versions of THIS project. They are the only things ever
// removed from storage: nothing else on localhost belongs to this app, so no
// other site's data is touched.
export const LEGACY_KEYS = ["auren-user", "auren-token", "auren-cart", "auren-theme", "auren-lang"];

// api.js dispatches this event when the server answers 401 (token expired / invalid).
// AuthContext listens and logs the user out automatically.
export const AUTH_EXPIRED_EVENT = "auren:auth-expired";

// localStorage can throw (private mode, blocked storage). Never crash the site because of it.
function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: the session will simply not survive a refresh */
  }
}
function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Removes the keys older versions wrote. Safe to call on every start. */
export function cleanupLegacyStorage() {
  LEGACY_KEYS.forEach(safeRemove);
}

/** The whole saved session: { id, name, email, role, avatar, token } or null. */
export function getSession() {
  const raw = safeGet(SESSION_KEY);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return null;
    if (typeof saved.email !== "string" || typeof saved.token !== "string" || !saved.token) {
      safeRemove(SESSION_KEY);
      return null;
    }
    return saved;
  } catch {
    safeRemove(SESSION_KEY);
    return null;
  }
}

export function getToken() {
  return getSession()?.token ?? "";
}

/** Returns the saved user (without the token), or null if missing / corrupted. */
export function getStoredUser() {
  const session = getSession();
  if (!session) return null;
  const { token: _token, ...user } = session;
  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email,
    role: user.role === "admin" ? "admin" : "customer",
    avatar: user.avatar ?? null
  };
}

/** Saves the session as the single `currentUser` item. */
export function saveSession({ token, user }) {
  if (!token || !user) return;
  const saved = {
    id: user.id,
    name: user.name ?? "",
    email: user.email,
    role: user.role === "admin" ? "admin" : "customer",
    avatar: user.avatar ?? null,
    token
  };
  safeSet(SESSION_KEY, JSON.stringify(saved));
}

export function clearSession() {
  safeRemove(SESSION_KEY);
}
