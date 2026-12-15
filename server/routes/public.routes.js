/**
 * =========================================================
 * server/routes/public.routes.js
 * رسائل "تواصل معنا" والاشتراك في النشرة البريدية.
 * Contact messages -> data/messages.json (Admin -> Messages)
 * Newsletter emails -> data/subscribers.json (Admin -> Subscribers)
 * =========================================================
 */
import { Router } from "express";
import { nextNumberId, updateJson } from "../lib/jsonFile.js";
import { wrap } from "../lib/asyncHandler.js";
import { badRequest } from "../lib/errors.js";
import { isValidEmail, normalizeEmail, text } from "../lib/validate.js";

const router = Router();

/** POST /contact  Body: { name, email, subject?, message, lang? } */
router.post(
  "/contact",
  wrap(async (req, res) => {
    const name = text(req.body?.name);
    const email = normalizeEmail(req.body?.email);
    const message = text(req.body?.message);
    const subject = text(req.body?.subject);
    const lang = text(req.body?.lang) === "ar" ? "ar" : "en";

    if (!name || !isValidEmail(email) || !message) throw badRequest("Validation failed");

    const saved = await updateJson("messages.json", [], (messages) => {
      const created = {
        id: nextNumberId(messages, "msg"),
        name,
        email,
        subject,
        message,
        lang,
        read: false,
        createdAt: new Date().toISOString()
      };
      messages.unshift(created);
      return created;
    });

    res.status(201).json({ success: true, id: saved.id });
  })
);

/** POST /newsletter  Body: { email, lang? } */
router.post(
  "/newsletter",
  wrap(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const lang = text(req.body?.lang) === "ar" ? "ar" : "en";
    if (!isValidEmail(email)) throw badRequest("Invalid email");

    const alreadySubscribed = await updateJson("subscribers.json", [], (subscribers) => {
      if (subscribers.some((item) => item.email === email)) return true;
      subscribers.unshift({
        id: nextNumberId(subscribers, "sub"),
        email,
        lang,
        createdAt: new Date().toISOString()
      });
      return false;
    });

    // Subscribing twice is not an error for the visitor: just say "done".
    res.status(201).json({ success: true, alreadySubscribed });
  })
);

export default router;
