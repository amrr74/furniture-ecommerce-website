/**
 * =========================================================
 * server/routes/products.routes.js
 * المنتجات اللي المتجر بيعرضها (قراءة فقط للزوار).
 * The storefront reads products from data/products.json on every request,
 * so anything the admin saves shows up immediately after a refresh.
 * =========================================================
 */
import { Router } from "express";
import { readJson } from "../lib/jsonFile.js";
import { wrap } from "../lib/asyncHandler.js";
import { notFound } from "../lib/errors.js";

const router = Router();

/** GET /products?category=Living -> Product[] */
router.get(
  "/products",
  wrap(async (req, res) => {
    const products = await readJson("products.json", []);
    const category = String(req.query.category || "All");
    const list = category && category !== "All" ? products.filter((p) => p.category === category) : products;
    res.json(list);
  })
);

/** GET /products/:id -> Product (404 when it does not exist) */
router.get(
  "/products/:id",
  wrap(async (req, res) => {
    const products = await readJson("products.json", []);
    const product = products.find((item) => String(item.id) === String(req.params.id));
    if (!product) throw notFound("Product not found");
    res.json(product);
  })
);

export default router;
