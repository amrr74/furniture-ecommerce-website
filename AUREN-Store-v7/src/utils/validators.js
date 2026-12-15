/**
 * =========================================================
 * src/utils/validators.js
 * Form validation helpers (login, register, avatar, contact, checkout, newsletter).
 *
 * IMPORTANT FOR BACKEND: these checks only improve the user experience.
 * The server MUST validate every field again, because anyone can bypass
 * the browser and call the API directly.
 * =========================================================
 */

export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 50;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB before resizing
export const AVATAR_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Trim and collapse repeated spaces in a user's name. */
export const normalizeName = (value) =>
  String(value ?? "").trim().replace(/\s+/g, " ");

/** Trim and lowercase an email before validation or sending to the backend. */
export const normalizeEmail = (value) =>
  String(value ?? "").trim().toLowerCase();

/**
 * Full name: 3-50 chars, Arabic or English letters only (with optional spaces,
 * hyphens, or apostrophes between words). Rejects digits and random symbols.
 */
export function isValidName(value) {
  const clean = normalizeName(value);
  if (clean.length < NAME_MIN_LENGTH || clean.length > NAME_MAX_LENGTH) {
    return false;
  }
  return /^[A-Za-z\u0621-\u063A\u0641-\u064A]+(?:[ '\-][A-Za-z\u0621-\u063A\u0641-\u064A]+)*$/.test(
    clean
  );
}

/**
 * Standard ASCII email address across any valid provider (Gmail, Outlook, Yahoo, etc.).
 * Rejects Arabic characters, spaces, and consecutive dots.
 */
export function isValidEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254 || email.includes("..")) return false;
  return /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/.test(
    email
  );
}

/**
 * Detailed password rule checks (used both for live UI checklist and submit guard).
 * Allowed characters: printable ASCII only (\x21-\x7E) -> English letters, digits,
 * and standard symbols, with NO Arabic characters and NO spaces.
 */
export function getPasswordChecks(value) {
  const password = String(value ?? "");
  const hasInvalidChars = /[^\x21-\x7E]/.test(password);

  return {
    minLength: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    englishOnly: password.length > 0 && !hasInvalidChars,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
    hasInvalidChars
  };
}

export function isValidPassword(value) {
  const c = getPasswordChecks(value);
  return c.minLength && c.englishOnly && c.hasUpper && c.hasLower && c.hasNumber;
}

/** Validate an uploaded profile picture file before reading/resizing it. */
export function validateAvatarFile(file) {
  if (!file) return { ok: false, error: "invalidType" };
  if (!AVATAR_ALLOWED_TYPES.includes(file.type)) {
    return { ok: false, error: "invalidType" };
  }
  if (file.size > AVATAR_MAX_BYTES) {
    return { ok: false, error: "tooLarge" };
  }
  return { ok: true, error: null };
}

/**
 * Center-crop and resize a profile picture to a lightweight square JPEG data URL.
 * Keeps localStorage small in mock mode; when backend upload is added, send `file`
 * via FormData instead.
 */
export function processAvatarFile(file, size = 200) {
  const check = validateAvatarFile(file);
  if (!check.ok) {
    return Promise.reject(new Error(check.error));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error("loadFailed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("loadFailed"));
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("loadFailed"));
            return;
          }

          // Center-crop square
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;

          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        } catch {
          reject(new Error("loadFailed"));
        }
      };
      img.src = String(reader.result);
    };

    reader.readAsDataURL(file);
  });
}

/** 7-15 digits, may start with "+", may contain spaces, dashes, brackets. */
export function isValidPhone(value) {
  const text = String(value).trim();
  const digits = text.replace(/\D/g, "");
  return /^[+\d][\d\s\-()]*$/.test(text) && digits.length >= 7 && digits.length <= 15;
}

/** Luhn checksum used by every real card number (catches typing mistakes). */
export function passesLuhn(value) {
  const digits = String(value).replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

/** "MM/YY" that is not in the past. */
export function isValidExpiry(value, now = new Date()) {
  const match = /^(\d{2})\/(\d{2})$/.exec(String(value));
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  return year > currentYear || (year === currentYear && month >= currentMonth);
}