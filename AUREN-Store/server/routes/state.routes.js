/**
 * =========================================================
 * server/routes/state.routes.js
 * السلة والإعدادات محفوظة على السيرفر (مش في المتصفح).
 * The cart and the theme/language choice are saved in data/carts.json and
 * data/preferences.json, keyed by the request's owner (see lib/clientState.js).
 *
 *   GET /state/cart            -> { items: [...] }   prices always come from products.json
 *   PUT /state/cart            <- { items: [{ productId, quantity }] }
 *   GET /state/preferences     -> { theme, lang }
 *   PUT /state/preferences     <- { theme?, lang? }
 *
 * The browser only sends product ids and quantities. Prices, names and stock
 * are read from the product file every time, so a tampered request can never
 * change what an item costs.
 * =========================================================
 */
import { Router } from "express";
import { readJson } from "../lib/jsonFile.js";
import { wrap } from "../lib/asyncHandler.js";
import { badRequest } from "../lib/errors.js";
import {
  readCartRecord,
  readPreferences,
  resolveClientOwner,
  writeCartRecord,
  writePreferences
} from "../lib/clientState.js";
import { stockOf } from "../lib/products.js";

const router = Router();

const MAX_LINES = 50;
const MAX_QUANTITY = 99;
const THEMES = ["dark", "light"];
const LANGS = ["en", "ar"];

/** Adds the real name / price / image / stock from products.json. */
async function hydrate(items) {
  const products = await readJson("products.json", []);
  const byId = new Map(products.map((product) => [String(product.id), product]));
  const rows = [];

  for (const line of items) {
    const product = byId.get(String(line.productId));
    if (!product) continue; // the product was deleted: the line is dropped
    rows.push({
      productId: product.id,
      quantity: line.quantity,
      name: product.name ?? "",
      nameAr: product.nameAr ?? product.name ?? "",
      price: Number(product.price) || 0,
      image: product.image ?? "",
      stock: stockOf(product),
      inStock: product.inStock !== false && stockOf(product) > 0
    });
  }

  return rows;
}

/** Keeps only what the cart needs: known ids, whole quantities 1..99, no duplicates. */
function sanitizeItems(value) {
  if (!Array.isArray(value)) throw badRequest("Cart must be a list of items");

  const merged = new Map();
  for (const line of value.slice(0, MAX_LINES * 4)) {
    const productId = String(line?.productId ?? "").trim();
    const quantity = Math.floor(Number(line?.quantity));
    if (!productId || productId.length > 64) continue;
    if (!Number.isFinite(quantity) || quantity < 1) continue;
    const total = (merged.get(productId) ?? 0) + quantity;
    merged.set(productId, Math.min(MAX_QUANTITY, total));
  }
  if (merged.size > MAX_LINES) throw badRequest("Too many different items in the cart");

  return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
}

/* ------------------------------ cart ------------------------------ */

router.get(
  "/state/cart",
  wrap(async (req, res) => {
    const { owner } = await resolveClientOwner(req, res);
    const cart = await readCartRecord(owner);
    res.json({ items: await hydrate(cart.items) });
  })
);

router.put(
  "/state/cart",
  wrap(async (req, res) => {
    const { owner } = await resolveClientOwner(req, res);
    const items = sanitizeItems(req.body?.items);
    await writeCartRecord(owner, items);
    res.json({ items: await hydrate(items) });
  })
);

/* --------------------------- preferences -------------------------- */

router.get(
  "/state/preferences",
  wrap(async (req, res) => {
    const { owner } = await resolveClientOwner(req, res);
    const preferences = await readPreferences(owner);
    res.json({ theme: preferences.theme, lang: preferences.lang });
  })
);

router.put(
  "/state/preferences",
  wrap(async (req, res) => {
    const { owner } = await resolveClientOwner(req, res);
    const current = await readPreferences(owner);
    const next = { theme: current.theme, lang: current.lang };

    if (req.body?.theme !== undefined) {
      if (!THEMES.includes(req.body.theme)) throw badRequest("Invalid theme");
      next.theme = req.body.theme;
    }
    if (req.body?.lang !== undefined) {
      if (!LANGS.includes(req.body.lang)) throw badRequest("Invalid language");
      next.lang = req.body.lang;
    }

    const saved = await writePreferences(owner, next);
    res.json({ theme: saved.theme, lang: saved.lang });
  })
);

export default router;
