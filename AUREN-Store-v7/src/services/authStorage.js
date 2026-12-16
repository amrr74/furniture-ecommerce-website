/**
 * =========================================================
 * src/services/authStorage.js
 * ONE place that reads/writes the login session in the browser.
 * Used by:  AuthContext.jsx (login / logout)  and  api.js (adds the token to requests).
 * It lives in its own file to avoid a circular import between those two.
 *
 * SECURITY NOTE FOR BACKEND:
 *   Today the JWT is kept in localStorage (simple, works with the mock API).
 *   For production the safer option is an httpOnly + Secure + SameSite cookie
 *   set by the server: JavaScript can never read it, which blocks token theft
 *   through XSS. If the backend switches to cookies:
 *     1. send requests with  credentials: "include"  (in api.js),
 *     2. stop saving the token here (keep only the `user` object).
 * =========================================================
 */
const USER_KEY = "auren-user";
const TOKEN_KEY = "auren-token";

// api.js dispatches this event when the server answers 401 (token expired / invalid).
// AuthContext listens and logs the user out automatically.
export const AUTH_EXPIRED_EVENT = "auren:auth-expired";

// localStorage can throw (private mode, blocked cookies). Never crash the site because of it.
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

export function getToken() {
  return safeGet(TOKEN_KEY);
}

/** Returns the saved user, or null if missing / corrupted. */
export function getStoredUser() {
  const raw = safeGet(USER_KEY);
  if (!raw) return null;
  try {
    const user = JSON.parse(raw);
    return user && typeof user === "object" && typeof user.email === "string" ? user : null;
  } catch {
    safeRemove(USER_KEY);
    return null;
  }
}

export function saveSession({ token, user }) {
  if (token) safeSet(TOKEN_KEY, token);
  safeSet(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  safeRemove(TOKEN_KEY);
  safeRemove(USER_KEY);
}