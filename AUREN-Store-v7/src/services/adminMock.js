/**
 * =========================================================
 * src/services/adminMock.js
 * MOCK MODE ONLY: in-memory admin backend (Cash on Delivery only).
 * Starts empty for orders, customers, messages, and subscribers
 * so new activity comes directly from storefront actions.
 * Safe to delete once VITE_USE_MOCK_DATA=false.
 * =========================================================
 */
import { MOCK_PRODUCTS } from "./mockData";
import { mockOrders } from "./mockStore";
import { ApiError } from "./api";

export const LOW_STOCK_THRESHOLD = 5;
const DAY = 86400000;
export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];
const CATEGORY_AR = { Living: "غرف المعيشة", Bedroom: "غرف النوم", Dining: "غرف الطعام", Lighting: "الإضاءة" };

let seeded = false;
let customers = [];
let messages = [];
let subscribers = [];

/** Initializes stock flags once without generating fake orders, customers, messages, or subscribers. */
export function ensureSeed() {
  if (seeded) return;
  seeded = true;

  MOCK_PRODUCTS.forEach((p) => {
    if (typeof p.stock !== "number") p.stock = p.inStock === false ? 0 : 15;
    p.inStock = p.stock > 0;
  });

  customers = [];
  messages = [];
  subscribers = [];
}

/* ---------- helpers ---------- */
function paginate(list, { page = 1, pageSize = 10 } = {}) {
  const size = Math.min(1000, Math.max(1, Number(pageSize) || 10));
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, Number(page) || 1), pages);
  return { items: list.slice((current - 1) * size, current * size), total: list.length, page: current, pageSize: size };
}
const matches = (text, q) => String(text ?? "").toLowerCase().includes(String(q).trim().toLowerCase());
const stockOf = (p) => (typeof p.stock === "number" ? p.stock : p.inStock === false ? 0 : 99);
const nonCancelled = (o) => o.status !== "cancelled";

/* ---------- dashboard ---------- */
export function getStats() {
  ensureSeed();
  const now = Date.now();
  const inWindow = (o, from, to) => {
    const t = Date.parse(o.createdAt);
    return t >= now - from * DAY && t < now - to * DAY;
  };
  const sum = (list) => list.reduce((s, o) => s + o.total, 0);
  const pct = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

  const cur = mockOrders.filter((o) => nonCancelled(o) && inWindow(o, 30, 0));
  const prev = mockOrders.filter((o) => nonCancelled(o) && inWindow(o, 60, 30));
  const newCustomers = customers.filter((c) => Date.parse(c.joinedAt) >= now - 30 * DAY).length;
  const prevCustomers = customers.filter((c) => {
    const t = Date.parse(c.joinedAt);
    return t >= now - 60 * DAY && t < now - 30 * DAY;
  }).length;

  const byDay = new Map();
  for (let i = 29; i >= 0; i -= 1) byDay.set(new Date(now - i * DAY).toISOString().slice(0, 10), { revenue: 0, orders: 0 });
  cur.forEach((o) => {
    const d = byDay.get(o.createdAt.slice(0, 10));
    if (d) {
      d.revenue += o.total;
      d.orders += 1;
    }
  });

  const ordersByStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]));
  mockOrders.filter((o) => inWindow(o, 30, 0)).forEach((o) => {
    ordersByStatus[o.status] += 1;
  });

  const sold = new Map();
  cur.forEach((o) =>
    o.items.forEach((l) => {
      const row = sold.get(l.productId) || { id: l.productId, name: l.name, nameAr: l.nameAr, image: l.image, sold: 0, revenue: 0 };
      row.sold += l.quantity;
      row.revenue += l.price * l.quantity;
      sold.set(l.productId, row);
    })
  );

  return {
    revenue: { value: sum(cur), changePct: pct(sum(cur), sum(prev)) },
    orders: { value: cur.length, changePct: pct(cur.length, prev.length) },
    customers: { value: customers.length, newThisPeriod: newCustomers, changePct: pct(newCustomers, prevCustomers) },
    products: { value: MOCK_PRODUCTS.length, lowStock: MOCK_PRODUCTS.filter((p) => stockOf(p) <= LOW_STOCK_THRESHOLD).length },
    salesByDay: [...byDay].map(([date, v]) => ({ date, ...v })),
    ordersByStatus,
    topProducts: [...sold.values()].sort((a, b) => b.sold - a.sold).slice(0, 5),
    lowStock: MOCK_PRODUCTS.filter((p) => stockOf(p) <= LOW_STOCK_THRESHOLD)
      .sort((a, b) => stockOf(a) - stockOf(b))
      .slice(0, 6)
      .map((p) => ({ id: p.id, name: p.name, nameAr: p.nameAr, image: p.image, stock: stockOf(p) })),
    recentOrders: [...mockOrders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  };
}

/* ---------- orders ---------- */
export function listOrders({ status, q, ...paging } = {}) {
  ensureSeed();
  let list = [...mockOrders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (status && status !== "all") list = list.filter((o) => o.status === status);
  if (q && String(q).trim()) list = list.filter((o) => matches(o.id, q) || matches(o.customer.name, q) || matches(o.customer.email, q));
  return paginate(list, paging);
}

export function setOrderStatus(id, status) {
  ensureSeed();
  if (!ORDER_STATUSES.includes(status)) throw new ApiError("Invalid status", 422);
  const order = mockOrders.find((o) => o.id === id);
  if (!order) throw new ApiError("Order not found", 404);
  order.status = status;
  order.paymentStatus = status === "delivered" ? "paid" : "unpaid";
  return order;
}

/* ---------- products ---------- */
export function listProducts({ q, category, stock, ...paging } = {}) {
  ensureSeed();
  let list = MOCK_PRODUCTS;
  if (q && String(q).trim()) list = list.filter((p) => matches(p.name, q) || matches(p.nameAr, q) || matches(p.id, q));
  if (category && category !== "all") list = list.filter((p) => p.category === category);
  if (stock === "out") list = list.filter((p) => stockOf(p) === 0);
  if (stock === "low") list = list.filter((p) => stockOf(p) > 0 && stockOf(p) <= LOW_STOCK_THRESHOLD);
  if (stock === "in") list = list.filter((p) => stockOf(p) > LOW_STOCK_THRESHOLD);
  return paginate(list, paging);
}

function cleanProduct(data) {
  const text = (v) => String(v ?? "").trim();
  const price = Number(data.price);
  const stock = Number(data.stock);
  const oldPrice = data.oldPrice === "" || data.oldPrice == null ? undefined : Number(data.oldPrice);
  if (!text(data.name) || !text(data.nameAr) || !CATEGORY_AR[data.category] || !text(data.subCategory)) {
    throw new ApiError("Missing required fields", 422);
  }
  if (!(price > 0)) throw new ApiError("Invalid price", 422);
  if (!Number.isInteger(stock) || stock < 0) throw new ApiError("Invalid stock", 422);
  if (oldPrice !== undefined && !(oldPrice > price)) throw new ApiError("Old price must be higher than the price", 422);
  return {
    name: text(data.name),
    nameAr: text(data.nameAr),
    category: data.category,
    categoryAr: CATEGORY_AR[data.category],
    subCategory: text(data.subCategory),
    subCategoryAr: text(data.subCategoryAr) || text(data.subCategory),
    price,
    oldPrice,
    stock,
    inStock: stock > 0,
    badge: text(data.badge),
    badgeAr: text(data.badgeAr),
    featured: Boolean(data.featured),
    image: text(data.image),
    model3dUrl: text(data.model3dUrl),
    description: text(data.description),
    descriptionAr: text(data.descriptionAr)
  };
}

export function createProduct(data) {
  ensureSeed();
  const next = Math.max(0, ...MOCK_PRODUCTS.map((p) => Number(String(p.id).replace(/\D/g, "")) || 0)) + 1;
  const product = { id: `prod-${next}`, ...cleanProduct(data) };
  MOCK_PRODUCTS.push(product);
  return product;
}

export function updateProduct(id, data) {
  ensureSeed();
  const product = MOCK_PRODUCTS.find((p) => p.id === id);
  if (!product) throw new ApiError("Product not found", 404);
  Object.assign(product, cleanProduct(data));
  if (product.oldPrice === undefined) delete product.oldPrice;
  return product;
}

export function deleteProduct(id) {
  ensureSeed();
  const index = MOCK_PRODUCTS.findIndex((p) => p.id === id);
  if (index === -1) throw new ApiError("Product not found", 404);
  MOCK_PRODUCTS.splice(index, 1);
  return { success: true };
}

/* ---------- customers ---------- */
export function listCustomers({ q, ...paging } = {}) {
  ensureSeed();
  const byEmail = new Map(customers.map((c) => [c.email, { ...c }]));
  mockOrders.forEach((o) => {
    if (!byEmail.has(o.customer.email)) {
      byEmail.set(o.customer.email, { ...o.customer, city: o.shipping.city, joinedAt: o.createdAt });
    }
  });
  const rows = [...byEmail.values()].map((c) => {
    const own = mockOrders.filter((o) => o.customer.email === c.email && nonCancelled(o));
    return {
      ...c,
      ordersCount: own.length,
      totalSpent: own.reduce((s, o) => s + o.total, 0),
      lastOrderAt: own[0]?.createdAt ?? null
    };
  });
  let list = rows.sort((a, b) => b.totalSpent - a.totalSpent);
  if (q && String(q).trim()) list = list.filter((c) => matches(c.name, q) || matches(c.email, q) || matches(c.phone, q));
  return paginate(list, paging);
}

/* ---------- messages ---------- */
export function listMessages({ status } = {}) {
  ensureSeed();
  const list = status === "unread" ? messages.filter((m) => !m.read) : messages;
  return {
    items: [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    total: list.length,
    unread: messages.filter((m) => !m.read).length
  };
}

export function setMessageRead(id, read) {
  ensureSeed();
  const message = messages.find((m) => m.id === id);
  if (!message) throw new ApiError("Message not found", 404);
  message.read = Boolean(read);
  return message;
}

export function deleteMessage(id) {
  ensureSeed();
  const index = messages.findIndex((m) => m.id === id);
  if (index === -1) throw new ApiError("Message not found", 404);
  messages.splice(index, 1);
  return { success: true };
}

/* ---------- subscribers ---------- */
export function listSubscribers({ q, ...paging } = {}) {
  ensureSeed();
  const list = q && String(q).trim() ? subscribers.filter((s) => matches(s.email, q)) : subscribers;
  return paginate(list, paging);
}

export function deleteSubscriber(id) {
  ensureSeed();
  const index = subscribers.findIndex((s) => s.id === id);
  if (index === -1) throw new ApiError("Subscriber not found", 404);
  subscribers.splice(index, 1);
  return { success: true };
}