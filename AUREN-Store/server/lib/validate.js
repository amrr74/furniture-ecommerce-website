/**
 * =========================================================
 * server/lib/validate.js
 * نفس قواعد الفاليديشن اللي في الفرونت إند (src/utils/validators.js).
 * The browser checks are only a convenience: the server checks again,
 * because anyone can call the API without the browser.
 * =========================================================
 */
export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 50;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

export const text = (value) => String(value ?? "").trim();
export const normalizeName = (value) => text(value).replace(/\s+/g, " ");
export const normalizeEmail = (value) => text(value).toLowerCase();

const NAME_PATTERN = /^[A-Za-z\u0621-\u063A\u0641-\u064A]+(?:[ '-][A-Za-z\u0621-\u063A\u0641-\u064A]+)*$/;
const EMAIL_PATTERN =
  /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

export function isValidName(value) {
  const clean = normalizeName(value);
  if (clean.length < NAME_MIN_LENGTH || clean.length > NAME_MAX_LENGTH) return false;
  return NAME_PATTERN.test(clean);
}

export function isValidEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254 || email.includes("..")) return false;
  return EMAIL_PATTERN.test(email);
}

export function isValidPassword(value) {
  const password = String(value ?? "");
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) return false;
  if (/[^\x21-\x7E]/.test(password)) return false; // printable English characters only, no spaces
  return /[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password);
}

export function isValidPhone(value) {
  const raw = text(value);
  const digits = raw.replace(/\D/g, "");
  return /^[+\d][\d\s\-()]*$/.test(raw) && digits.length >= 7 && digits.length <= 15;
}
