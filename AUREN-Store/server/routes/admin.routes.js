/**
 * =========================================================
 * server/routes/admin.routes.js
 * كل حاجة لوحة الأدمن محتاجاها. كل الراوتس دي للأدمن بس
 * (router.use(requireAdmin) تحت) وكل تعديل بيتحفظ في ملف JSON.
 * This router is mounted at /api/v1/admin, so the paths below start with "/".
 *
 *   GET    /admin/stats
 *   GET    /admin/orders?status&q&page&pageSize
 *   PATCH  /admin/orders/:id            { status }
 *   GET    /admin/products?q&category&stock&page&pageSize
 *   POST   /admin/products              ProductForm
 *   PUT    /admin/products/:id          ProductForm
 *   DELETE /admin/products/:id
 *   GET    /admin/customers?q&page&pageSize
 *   GET    /admin/users?q&role=all|admin|customer&page&pageSize
 *   POST   /admin/users/admins         { name, email, password }
 *   PATCH  /admin/users/:id/role       { role: "admin" | "customer" }
 *   GET    /admin/messages?status=all|unread
 *   PATCH  /admin/messages/:id          { read }
 *   DELETE /admin/messages/:id
 *   GET    /admin/subscribers?q&page&pageSize
 *   DELETE /admin/subscribers/:id
 * =========================================================
 */
import { Router } from "express";
import { nextNumberId, readJson, updateJson } from "../lib/jsonFile.js";
import { wrap } from "../lib/asyncHandler.js";
import { HttpError, badRequest, notFound } from "../lib/errors.js";
import { matches, paginate } from "../lib/paging.js";
import { isLowStock, normalizeProduct, stockOf, withGallery } from "../lib/products.js";
import { isValidEmail, isValidName, isValidPassword, normalizeEmail, normalizeName } from "../lib/validate.js";
import { hashPassword } from "../lib/auth.js";
import { publicUser, requireAdmin } from "../middleware.js";
import { LOW_STOCK_THRESHOLD, ORDER_STATUSES } from "../config.js";

const router = Router();
router.use(requireAdmin);

const DAY = 86_400_000;
const nonCancelled = (order) => order.status !== "cancelled";

/* =========================== dashboard =========================== */
router.get(
  "/stats",
  wrap(async (_req, res) => {
    const [products, orders, users] = await Promise.all([
      readJson("products.json", []),
      readJson("orders.json", []),
      readJson("users.json", [])
    ]);

    const now = Date.now();
    const inWindow = (order, fromDays, toDays) => {
      const time = Date.parse(order.createdAt);
      return time >= now - fromDays * DAY && time < now - toDays * DAY;
    };
    const totalOf = (list) => list.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
    const pct = (current, previous) =>
      previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;

    const current = orders.filter((order) => nonCancelled(order) && inWindow(order, 30, 0));
    const previous = orders.filter((order) => nonCancelled(order) && inWindow(order, 60, 30));
    const customers = users.filter((user) => user.role !== "admin");
    const newCustomers = customers.filter((user) => Date.parse(user.createdAt) >= now - 30 * DAY).length;
    const previousCustomers = customers.filter((user) => {
      const time = Date.parse(user.createdAt);
      return time >= now - 60 * DAY && time < now - 30 * DAY;
    }).length;

    const byDay = new Map();
    for (let i = 29; i >= 0; i -= 1) {
      byDay.set(new Date(now - i * DAY).toISOString().slice(0, 10), { revenue: 0, orders: 0 });
    }
    current.forEach((order) => {
      const day = byDay.get(String(order.createdAt).slice(0, 10));
      if (day) {
        day.revenue += Number(order.total) || 0;
        day.orders += 1;
      }
    });

    const ordersByStatus = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
    orders.filter((order) => inWindow(order, 30, 0)).forEach((order) => {
      if (ordersByStatus[order.status] !== undefined) ordersByStatus[order.status] += 1;
    });

    const sold = new Map();
    current.forEach((order) =>
      (order.items || []).forEach((line) => {
        const row = sold.get(line.productId) || {
          id: line.productId,
          name: line.name,
          nameAr: line.nameAr,
          image: line.image,
          sold: 0,
          revenue: 0
        };
        row.sold += line.quantity;
        row.revenue += line.price * line.quantity;
        sold.set(line.productId, row);
      })
    );

    const adminCount = users.filter((user) => user.role === "admin").length;
    const newestUsers = [...users]
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .slice(0, 6)
      .map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role === "admin" ? "admin" : "customer",
        createdAt: user.createdAt || null
      }));

    res.json({
      revenue: { value: totalOf(current), changePct: pct(totalOf(current), totalOf(previous)) },
      orders: { value: current.length, changePct: pct(current.length, previous.length) },
      customers: {
        value: customers.length,
        newThisPeriod: newCustomers,
        changePct: pct(newCustomers, previousCustomers)
      },
      products: {
        value: products.length,
        lowStock: products.filter((product) => stockOf(product) <= LOW_STOCK_THRESHOLD).length
      },
      users: {
        total: users.length,
        admins: adminCount,
        customers: customers.length,
        newThisPeriod: newCustomers,
        newest: newestUsers
      },
      salesByDay: [...byDay].map(([date, value]) => ({ date, ...value })),
      ordersByStatus,
      topProducts: [...sold.values()].sort((a, b) => b.sold - a.sold).slice(0, 5),
      lowStock: products
        .filter(isLowStock)
        .sort((a, b) => stockOf(a) - stockOf(b))
        .slice(0, 6)
        .map((product) => ({
          id: product.id,
          name: product.name,
          nameAr: product.nameAr,
          image: product.image,
          stock: stockOf(product)
        })),
      recentOrders: [...orders]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 6)
    });
  })
);

/* ============================= orders ============================= */
router.get(
  "/orders",
  wrap(async (req, res) => {
    const orders = await readJson("orders.json", []);
    let list = [...orders].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const status = String(req.query.status || "all");
    if (status !== "all") list = list.filter((order) => order.status === status);

    const query = String(req.query.q || "").trim();
    if (query) {
      list = list.filter(
        (order) =>
          matches(order.id, query) ||
          matches(order.customer?.name, query) ||
          matches(order.customer?.email, query)
      );
    }

    res.json(paginate(list, req.query));
  })
);

router.patch(
  "/orders/:id",
  wrap(async (req, res) => {
    const status = String(req.body?.status || "");
    if (!ORDER_STATUSES.includes(status)) throw badRequest("Invalid status");

    const order = await updateJson("orders.json", [], (orders) => {
      const found = orders.find((item) => item.id === req.params.id);
      if (!found) throw notFound("Order not found");
      found.status = status;
      found.paymentStatus = status === "delivered" ? "paid" : "unpaid";
      return found;
    });

    res.json(order);
  })
);

/* ============================ products ============================ */
router.get(
  "/products",
  wrap(async (req, res) => {
    const products = await readJson("products.json", []);
    let list = products;

    const query = String(req.query.q || "").trim();
    if (query) {
      list = list.filter(
        (product) => matches(product.name, query) || matches(product.nameAr, query) || matches(product.id, query)
      );
    }
    const category = String(req.query.category || "all");
    if (category !== "all") list = list.filter((product) => product.category === category);

    const stock = String(req.query.stock || "all");
    if (stock === "out") list = list.filter((product) => stockOf(product) === 0);
    if (stock === "low") {
      list = list.filter((product) => stockOf(product) > 0 && stockOf(product) <= LOW_STOCK_THRESHOLD);
    }
    if (stock === "in") list = list.filter((product) => stockOf(product) > LOW_STOCK_THRESHOLD);

    res.json(paginate(list, req.query));
  })
);

router.post(
  "/products",
  wrap(async (req, res) => {
    const fields = normalizeProduct(req.body || {});

    const product = await updateJson("products.json", [], (products) => {
      const created = { id: nextNumberId(products, "prod"), ...fields };
      withGallery(created, fields.image, null);
      created.createdAt = new Date().toISOString();
      products.push(created);
      return created;
    });

    res.status(201).json(product);
  })
);

router.put(
  "/products/:id",
  wrap(async (req, res) => {
    const fields = normalizeProduct(req.body || {});

    const product = await updateJson("products.json", [], (products) => {
      const found = products.find((item) => String(item.id) === String(req.params.id));
      if (!found) throw notFound("Product not found");

      const previousImage = found.image;
      Object.assign(found, fields);
      if (fields.oldPrice === undefined) delete found.oldPrice;
      withGallery(found, fields.image, previousImage);
      found.updatedAt = new Date().toISOString();
      return found;
    });

    res.json(product);
  })
);

router.delete(
  "/products/:id",
  wrap(async (req, res) => {
    await updateJson("products.json", [], (products) => {
      const index = products.findIndex((item) => String(item.id) === String(req.params.id));
      if (index === -1) throw notFound("Product not found");
      products.splice(index, 1);
    });
    res.json({ success: true });
  })
);

/* ============================ customers ============================ */
router.get(
  "/customers",
  wrap(async (req, res) => {
    const [users, orders] = await Promise.all([readJson("users.json", []), readJson("orders.json", [])]);

    // Registered accounts first, then guests who ordered without an account.
    const rows = new Map();
    users
      .filter((user) => user.role !== "admin")
      .forEach((user) => {
        rows.set(user.email, {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: "",
          city: "",
          joinedAt: user.createdAt || null
        });
      });

    orders.forEach((order) => {
      const email = order.customer?.email;
      if (!email || email === "customer@example.com") return;
      if (!rows.has(email)) {
        rows.set(email, {
          id: order.customer.id || email,
          name: order.customer.name || "Customer",
          email,
          phone: order.shipping?.phone || "",
          city: order.shipping?.city || "",
          joinedAt: order.createdAt
        });
      }
      const row = rows.get(email);
      if (!row.phone) row.phone = order.shipping?.phone || "";
      if (!row.city) row.city = order.shipping?.city || "";
    });

    let list = [...rows.values()].map((customer) => {
      const own = orders.filter((order) => order.customer?.email === customer.email && nonCancelled(order));
      return {
        ...customer,
        ordersCount: own.length,
        totalSpent: own.reduce((sum, order) => sum + (Number(order.total) || 0), 0),
        lastOrderAt: own[0]?.createdAt ?? null
      };
    });

    list.sort((a, b) => b.totalSpent - a.totalSpent);

    const query = String(req.query.q || "").trim();
    if (query) {
      list = list.filter(
        (customer) =>
          matches(customer.name, query) || matches(customer.email, query) || matches(customer.phone, query)
      );
    }

    res.json(paginate(list, req.query));
  })
);

/* ============================== users ============================== */
/**
 * The account list. Unlike /admin/customers (which is about buying), this shows
 * EVERY registered account, admins included, with the role written on the row.
 * The password hash is never selected here, so it can never reach the browser.
 */
const userRow = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role === "admin" ? "admin" : "customer",
  avatar: user.avatar ?? null,
  createdAt: user.createdAt || null,
  lastLoginAt: user.lastLoginAt || null
});

router.get(
  "/users",
  wrap(async (req, res) => {
    const users = await readJson("users.json", []);
    const counts = {
      total: users.length,
      admins: users.filter((user) => user.role === "admin").length,
      customers: users.filter((user) => user.role !== "admin").length
    };

    let list = users.map(userRow);

    const role = String(req.query.role || "all");
    if (role === "admin" || role === "customer") list = list.filter((user) => user.role === role);

    const query = String(req.query.q || "").trim();
    if (query) {
      list = list.filter(
        (user) => matches(user.name, query) || matches(user.email, query) || matches(user.id, query)
      );
    }

    // Admins first, newest accounts after that: the roles are visible at a glance.
    list.sort((a, b) => {
      if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });

    res.json({ ...paginate(list, req.query), counts });
  })
);

/**
 * POST /admin/users/admins
 * An existing admin creates another admin account. The new password is typed by
 * the admin, hashed here, and never sent back in any response.
 */
router.post(
  "/users/admins",
  wrap(async (req, res) => {
    const name = normalizeName(req.body?.name);
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password ?? "");

    if (!isValidName(name) || !isValidEmail(email) || !isValidPassword(password)) {
      throw badRequest("Validation failed");
    }

    const created = await updateJson("users.json", [], (users) => {
      if (users.some((user) => user.email === email)) {
        throw new HttpError(409, "Email already registered");
      }
      const user = {
        id: nextNumberId(users, "usr"),
        name,
        email,
        password: hashPassword(password),
        role: "admin",
        avatar: null,
        createdAt: new Date().toISOString(),
        createdBy: req.user.id
      };
      users.push(user);
      return user;
    });

    res.status(201).json({ user: publicUser(created) });
  })
);

/**
 * PATCH /admin/users/:id/role  { role }
 * Promote a customer or demote an admin. Two rules keep the shop reachable:
 * an admin cannot change their own role, and the last admin cannot be demoted.
 */
router.patch(
  "/users/:id/role",
  wrap(async (req, res) => {
    const role = String(req.body?.role || "");
    if (role !== "admin" && role !== "customer") throw badRequest("Invalid role");
    if (String(req.params.id) === String(req.user.id)) {
      throw new HttpError(409, "You cannot change your own role");
    }

    const updated = await updateJson("users.json", [], (users) => {
      const found = users.find((user) => String(user.id) === String(req.params.id));
      if (!found) throw notFound("User not found");

      const admins = users.filter((user) => user.role === "admin");
      if (found.role === "admin" && role !== "admin" && admins.length <= 1) {
        throw new HttpError(409, "The store must keep at least one admin");
      }

      found.role = role;
      found.roleChangedAt = new Date().toISOString();
      return found;
    });

    res.json(publicUser(updated));
  })
);

/* ============================= messages ============================= */
router.get(
  "/messages",
  wrap(async (req, res) => {
    const messages = await readJson("messages.json", []);
    const status = String(req.query.status || "all");
    const list = status === "unread" ? messages.filter((message) => !message.read) : messages;

    res.json({
      items: [...list].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
      total: list.length,
      unread: messages.filter((message) => !message.read).length
    });
  })
);

router.patch(
  "/messages/:id",
  wrap(async (req, res) => {
    const read = Boolean(req.body?.read);
    const message = await updateJson("messages.json", [], (messages) => {
      const found = messages.find((item) => item.id === req.params.id);
      if (!found) throw notFound("Message not found");
      found.read = read;
      return found;
    });
    res.json(message);
  })
);

router.delete(
  "/messages/:id",
  wrap(async (req, res) => {
    await updateJson("messages.json", [], (messages) => {
      const index = messages.findIndex((item) => item.id === req.params.id);
      if (index === -1) throw notFound("Message not found");
      messages.splice(index, 1);
    });
    res.json({ success: true });
  })
);

/* ============================ subscribers ============================ */
router.get(
  "/subscribers",
  wrap(async (req, res) => {
    const subscribers = await readJson("subscribers.json", []);
    const query = String(req.query.q || "").trim();
    const list = query ? subscribers.filter((item) => matches(item.email, query)) : subscribers;
    res.json(paginate(list, req.query));
  })
);

router.delete(
  "/subscribers/:id",
  wrap(async (req, res) => {
    await updateJson("subscribers.json", [], (subscribers) => {
      const index = subscribers.findIndex((item) => item.id === req.params.id);
      if (index === -1) throw notFound("Subscriber not found");
      subscribers.splice(index, 1);
    });
    res.json({ success: true });
  })
);

export default router;
