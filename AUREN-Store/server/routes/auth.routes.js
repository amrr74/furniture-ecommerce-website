/**
 * =========================================================
 * server/routes/auth.routes.js
 * تسجيل حساب جديد، تسجيل الدخول، الصورة الشخصية، واستعادة كلمة المرور.
 * Every successful login/registration writes the user into data/users.json.
 * =========================================================
 */
import crypto from "node:crypto";
import { Router } from "express";
import { nextNumberId, readJson, updateJson } from "../lib/jsonFile.js";
import { hashPassword, signToken, verifyPassword, verifyToken } from "../lib/auth.js";
import { wrap } from "../lib/asyncHandler.js";
import { HttpError, badRequest, unauthorized } from "../lib/errors.js";
import {
  isValidEmail,
  isValidName,
  isValidPassword,
  normalizeEmail,
  normalizeName
} from "../lib/validate.js";
import { publicUser, requireUser } from "../middleware.js";

const router = Router();

// ----- password reset codes (kept in memory, they die with the server) -----
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;
const resetCodes = new Map(); // email -> { codeHash, expiresAt, attempts }

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

/**
 * POST /auth/register
 * Body: { name, email, password, avatar? }  ->  201 { token, user }
 */
router.post(
  "/auth/register",
  wrap(async (req, res) => {
    const name = normalizeName(req.body?.name);
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password ?? "");
    const avatar = typeof req.body?.avatar === "string" ? req.body.avatar : null;

    if (!isValidName(name) || !isValidEmail(email) || !isValidPassword(password)) {
      throw badRequest("Validation failed");
    }

    const user = await updateJson("users.json", [], (users) => {
      if (users.some((item) => item.email === email)) {
        throw new HttpError(409, "Email already registered");
      }
      const created = {
        id: nextNumberId(users, "usr"),
        name,
        email,
        password: hashPassword(password),
        role: "customer", // never taken from the browser
        avatar,
        createdAt: new Date().toISOString()
      };
      users.push(created);
      return created;
    });

    res.status(201).json({
      token: signToken({ sub: user.id, role: user.role }),
      user: publicUser(user)
    });
  })
);

/**
 * POST /auth/login
 * Body: { email, password }  ->  200 { token, user }
 */
router.post(
  "/auth/login",
  wrap(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password ?? "");
    if (!isValidEmail(email) || !password) throw badRequest("Validation failed");

    const users = await readJson("users.json", []);
    const user = users.find((item) => item.email === email);
    if (!user || !verifyPassword(password, user.password)) {
      throw unauthorized("Invalid email or password");
    }

    // Only a successful login moves this timestamp (the admin list shows it).
    const lastLoginAt = new Date().toISOString();
    await updateJson("users.json", [], (list) => {
      const found = list.find((item) => item.id === user.id);
      if (found) found.lastLoginAt = lastLoginAt;
    });
    user.lastLoginAt = lastLoginAt;

    res.json({
      token: signToken({ sub: user.id, role: user.role || "customer" }),
      user: publicUser(user)
    });
  })
);

/**
 * PATCH /auth/avatar
 * Body: { avatar: "data:image/jpeg;base64,..." | null }  ->  200 { avatar }
 */
router.patch(
  "/auth/avatar",
  requireUser,
  wrap(async (req, res) => {
    const avatar = req.body?.avatar ?? null;
    if (avatar !== null) {
      const looksLikeImage = typeof avatar === "string" && avatar.startsWith("data:image/");
      if (!looksLikeImage || avatar.length > 400_000) throw badRequest("Invalid image");
    }

    await updateJson("users.json", [], (users) => {
      const user = users.find((item) => item.id === req.user.id);
      if (!user) throw unauthorized();
      user.avatar = avatar;
    });

    res.json({ avatar });
  })
);

/**
 * POST /auth/forgot-password
 * Body: { email }
 * Always answers 200 so nobody can discover which emails are registered.
 * In this version the code is printed in the server terminal (no email service yet).
 */
router.post(
  "/auth/forgot-password",
  wrap(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!isValidEmail(email)) throw badRequest("Invalid email");

    const users = await readJson("users.json", []);
    const user = users.find((item) => item.email === email);
    if (user) {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
      resetCodes.set(email, {
        codeHash: sha256(code),
        expiresAt: Date.now() + RESET_CODE_TTL_MS,
        attempts: 0
      });
      console.log(`[auth] Password reset code for ${email}: ${code} (valid 10 minutes)`);
    }

    res.json({ success: true, expiresInSeconds: RESET_CODE_TTL_MS / 1000 });
  })
);

/**
 * POST /auth/verify-reset-code
 * Body: { email, code }  ->  200 { resetToken }
 */
router.post(
  "/auth/verify-reset-code",
  wrap(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = String(req.body?.code ?? "").trim();
    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) throw new HttpError(400, "Invalid code");

    const entry = resetCodes.get(email);
    if (!entry) throw new HttpError(400, "Invalid code");
    if (entry.expiresAt < Date.now()) {
      resetCodes.delete(email);
      throw new HttpError(410, "Expired code");
    }
    if (entry.attempts >= RESET_MAX_ATTEMPTS) {
      throw new HttpError(429, "Too many failed attempts");
    }
    if (sha256(code) !== entry.codeHash) {
      entry.attempts += 1;
      throw new HttpError(400, "Incorrect verification code");
    }

    // Short-lived, single-purpose token: it can only change this password.
    res.json({ resetToken: signToken({ sub: email, purpose: "reset" }, 10 * 60 * 1000) });
  })
);

/**
 * POST /auth/reset-password
 * Body: { email, resetToken, newPassword }  ->  200 { success: true }
 */
router.post(
  "/auth/reset-password",
  wrap(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const resetToken = String(req.body?.resetToken ?? "");
    const newPassword = String(req.body?.newPassword ?? "");

    if (!isValidEmail(email) || !isValidPassword(newPassword)) throw badRequest("Validation failed");

    const payload = verifyToken(resetToken);
    if (!payload || payload.purpose !== "reset" || payload.sub !== email) {
      throw new HttpError(400, "Invalid or expired reset token");
    }

    await updateJson("users.json", [], (users) => {
      const user = users.find((item) => item.email === email);
      if (!user) throw new HttpError(404, "User not found");
      user.password = hashPassword(newPassword);
      user.passwordChangedAt = new Date().toISOString();
    });

    resetCodes.delete(email);
    res.json({ success: true });
  })
);

export default router;
