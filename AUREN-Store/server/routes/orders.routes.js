/**
 * =========================================================
 * server/routes/orders.routes.js
 * الطلبات (دفع عند الاستلام).
 * The browser only sends { productId, quantity }: the price and the total
 * are calculated here from data/products.json, never trusted from the client.
 * Creating an order also lowers the stock in products.json and saves the
 * order in data/orders.json.
 * =========================================================
 */
import { Router } from "express";
import { readJson, updateJson } from "../lib/jsonFile.js";
import { wrap } from "../lib/asyncHandler.js";
import { badRequest } from "../lib/errors.js";
import { isValidPhone, text } from "../lib/validate.js";

const router = Router();

const orderId = (existing) => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const id = `AUR-${Math.floor(100000 + Math.random() * 900000)}`;
    if (!existing.some((order) => order.id === id)) return id;
  }
  return `AUR-${Date.now()}`;
};

/**
 * POST /orders
 * Body: { items: [{ productId, quantity }], shipping: { address, city, phone } }
 * -> 201 { success: true, orderId }
 */
router.post(
  "/orders",
  wrap(async (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) throw badRequest("Cart is empty");

    const shipping = req.body?.shipping || {};
    const address = text(shipping.address);
    const city = text(shipping.city);
    const phone = text(shipping.phone);
    if (!address || !city || !phone) throw badRequest("Missing shipping details");
    if (!isValidPhone(phone)) throw badRequest("Invalid phone number");

    // 1) Check every line and take the price from the products file.
    const lines = [];
    await updateJson("products.json", [], (products) => {
      for (const item of items) {
        const product = products.find((p) => String(p.id) === String(item?.productId));
        const quantity = Number(item?.quantity);
        if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
          throw badRequest("Invalid item");
        }
        const stock = typeof product.stock === "number" ? product.stock : product.inStock === false ? 0 : 0;
        if (stock < quantity) {
          throw badRequest(
            stock === 0 ? `${product.name} is out of stock` : `Only ${stock} left of ${product.name}`
          );
        }
        lines.push({
          productId: product.id,
          name: product.name,
          nameAr: product.nameAr,
          image: product.image,
          price: product.price,
          quantity
        });
        product.stock = stock - quantity;
        product.inStock = product.stock > 0;
      }
    });

    // 2) Save the order.
    const users = req.auth?.sub ? await readJson("users.json", []) : [];
    const account = users.find((user) => user.id === req.auth.sub);
    const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

    const order = await updateJson("orders.json", [], (orders) => {
      const created = {
        id: orderId(orders),
        createdAt: new Date().toISOString(),
        status: "pending",
        paymentMethod: "cod",
        paymentStatus: "unpaid",
        customer: {
          id: account?.id ?? "guest",
          name: account?.name ?? "Customer",
          email: account?.email ?? "customer@example.com",
          phone
        },
        shipping: { address, city, phone },
        items: lines,
        total
      };
      orders.unshift(created);
      return created;
    });

    res.status(201).json({ success: true, orderId: order.id });
  })
);

export default router;
