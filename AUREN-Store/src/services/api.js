/**
 * =========================================================================
 * src/services/api.js - THE ONLY FILE THAT TALKS TO THE BACKEND
 * الملف الوحيد في الفرونت إند اللي بيكلم الباك إند (الـ API)
 * =========================================================================
 *
 * The backend is server/index.js. It saves everything in the JSON files
 * inside the data/ folder, so nothing is lost when you refresh the page.
 *
 * - Base URL: VITE_API_BASE_URL in .env.local (default: /api/v1)
 *   Vite proxies /api to http://localhost:4000 while you develop.
 * - Auth Header: Authorization: Bearer <TOKEN> (sent automatically when auth = true)
 * - Error Format: the server answers JSON { "message": "..." } with a status code
 *   (400/401/404/409/422/429). request() turns that into an ApiError.
 * - On 401 Unauthorized: the user is logged out automatically (AUTH_EXPIRED_EVENT).
 * =========================================================================
 */
import { AUTH_EXPIRED_EVENT, getToken } from "./authStorage";
import {
  isValidEmail,
  isValidName,
  isValidPassword,
  normalizeEmail,
  normalizeName
} from "../utils/validators";

// ----- Configuration (set in .env.local, see .env.example) -----
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

const REQUEST_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
  } catch (error) {
    throw new ApiError(error?.name === "AbortError" ? "Request timed out" : "Network error", 0);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  let data = null;
  let parseFailed = false;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      parseFailed = true;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token) window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    throw new ApiError(data?.message || response.statusText || "Request failed", response.status, data);
  }
  if (parseFailed) throw new ApiError("The server did not return JSON", response.status);
  return data;
}

function toList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  throw new ApiError("Unexpected response from the server", 200);
}

/* =========================================================================
 * 1. PRODUCTS (المنتجات) - read from data/products.json
 * ========================================================================= */

/**
 * GET /products?category=Living | Bedroom | Dining | Lighting (optional)
 * Response 200: Product[]  OR  { items: Product[] }
 */
export async function fetchProducts(category = "All") {
  const query = category && category !== "All" ? `?category=${encodeURIComponent(category)}` : "";
  return toList(await request(`/products${query}`));
}

/**
 * GET /products/:id -> Product
 * Error 404: the product does not exist (the page shows "not found")
 */
export async function fetchProductById(id) {
  const data = await request(`/products/${encodeURIComponent(id)}`);
  if (!data || typeof data !== "object") throw new ApiError("Unexpected response from the server", 200);
  return data;
}

/* =========================================================================
 * 2. AI SHOPPING ASSISTANT (مساعد التسوق بالذكاء الاصطناعي)
 * The Groq key lives in server/.env, so it is never downloaded by the browser.
 * ========================================================================= */
const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY;
const CONFIGURED_GROQ_MODEL = import.meta.env.VITE_GROQ_MODEL || "";
let cachedGroqModel = CONFIGURED_GROQ_MODEL || null;

async function resolveGroqModel() {
  if (cachedGroqModel) return cachedGroqModel;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${GROQ_API_KEY}` }
    });
    if (res.ok) {
      const data = await res.json();
      const models = Array.isArray(data?.data) ? data.data : [];
      const preferred =
        models.find((m) => /llama-3\.3|llama-3\.1|qwen|mixtral|gemma/i.test(m.id)) ||
        models[0];
      if (preferred?.id) {
        cachedGroqModel = preferred.id;
        return cachedGroqModel;
      }
    }
  } catch {
    // fallback below
  }
  cachedGroqModel = "llama-3.1-8b-instant";
  return cachedGroqModel;
}

function buildCatalogSummary(products) {
  return products.map((p) => ({
    id: String(p.id),
    name: p.name,
    nameAr: p.nameAr || p.name,
    category: p.category,
    categoryAr: p.categoryAr || p.category,
    subCategory: p.subCategory || "",
    subCategoryAr: p.subCategoryAr || "",
    description: p.description || "",
    descriptionAr: p.descriptionAr || "",
    price: p.price,
    inStock: p.inStock !== false,
    options: p.options || p.variants || p.colors || p.materials || null
  }));
}

function parseAiJsonResponse(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error("Invalid JSON returned from AI model");
  }
}

function normalizeAiResult(rawResult, catalog = []) {
  const rawRecs = Array.isArray(rawResult?.recommendations)
    ? rawResult.recommendations
    : Array.isArray(rawResult?.recommendedProducts)
    ? rawResult.recommendedProducts
    : [];

  const recommendations = rawRecs
    .map((item) => {
      if (item && typeof item === "object" && item.id !== undefined) {
        return catalog.find((p) => String(p.id) === String(item.id)) || item;
      }
      return catalog.find((p) => String(p.id) === String(item).trim()) || null;
    })
    .filter(Boolean)
    .slice(0, 4);

  const reply =
    typeof rawResult?.reply === "string" && rawResult.reply.trim()
      ? rawResult.reply.trim()
      : typeof rawResult?.message === "string" && rawResult.message.trim()
      ? rawResult.message.trim()
      : "";

  return { reply, recommendations };
}

async function askGroqDirect({ query = "", maxBudget, room = "All", lang = "ar", history = [] }) {
  const isAr = lang === "ar";
  const trimmedQuery = String(query || "").trim();

  if (!GROQ_API_KEY) {
    throw new ApiError(
      isAr
        ? "مفتاح Groq API غير موجود في ملف .env.local (VITE_GROQ_API_KEY)."
        : "Missing VITE_GROQ_API_KEY in .env.local.",
      500
    );
  }

  let catalog = [];
  try {
    catalog = await fetchProducts("All");
  } catch {
    catalog = [];
  }

  const hasArabicChars = /[\u0600-\u06FF]/.test(trimmedQuery);
  const targetLang = trimmedQuery ? (hasArabicChars ? "ar" : "en") : lang;

  const catalogJson = JSON.stringify(buildCatalogSummary(catalog), null, 2);
  const systemPrompt = [
    "You are the AI Shopping Advisor for AUREN furniture store.",
    'Reply strictly in JSON with this exact shape: {"message": string, "recommendedProducts": string[]}.',
    'If the user sends a greeting or general question not asking for products, reply warmly and helpfully in "message" and set "recommendedProducts": [].',
    "recommendedProducts may contain ONLY exact product `id` strings from the catalog below (0 to 4 items), or [] if nothing matches.",
    "Never invent products, prices, or IDs outside the catalog.",
    room && room !== "All" ? `Selected room filter: ${room}` : "Room filter: All",
    Number(maxBudget) > 0 ? `Maximum budget (USD): ${Number(maxBudget)}` : "Maximum budget: none",
    targetLang === "ar"
      ? 'Write "message" in clear, natural Arabic matching the user\'s question.'
      : 'Write "message" in clear, natural English matching the user\'s question.',
    "Catalog:",
    catalogJson
  ].join("\n");

  const userMessage = trimmedQuery
    ? trimmedQuery
    : targetLang === "ar"
    ? `رشّح لي أفضل قطع الأثاث المناسبة${room && room !== "All" ? ` لغرفة ${room}` : ""}${Number(maxBudget) > 0 ? ` في حدود ميزانية ${Number(maxBudget)}` : ""}.`
    : `Recommend the best matching furniture pieces${room && room !== "All" ? ` for ${room}` : ""}${Number(maxBudget) > 0 ? ` within a budget of ${Number(maxBudget)}` : ""}.`;

  let sanitizedHistory = Array.isArray(history)
    ? history
        .filter(
          (m) =>
            m &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            m.content.trim()
        )
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content.trim() }))
    : [];

  while (sanitizedHistory.length > 0 && sanitizedHistory[0].role !== "user") {
    sanitizedHistory.shift();
  }

  const activeModel = await resolveGroqModel();
  const endpoint = "https://api.groq.com/openai/v1/chat/completions";
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: activeModel,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          ...sanitizedHistory,
          { role: "user", content: userMessage }
        ]
      })
    });
  } catch {
    throw new ApiError(
      isAr ? "تعذر الاتصال بخدمة المساعد الذكي حالياً." : "Unable to reach the AI assistant service right now.",
      0
    );
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Groq Error Response:", response.status, payload);
    const apiMsg = payload?.error?.message || "Groq API request failed";
    throw new ApiError(apiMsg, response.status, payload);
  }

  const rawText = payload?.choices?.[0]?.message?.content || "";
  const parsed = parseAiJsonResponse(rawText);
  const normalized = normalizeAiResult(parsed, catalog);

  return {
    reply:
      normalized.reply ||
      (targetLang === "ar"
        ? "إليك أفضل الترشيحات المتاحة من كتالوج أورين:"
        : "Here are the best matching recommendations from the AUREN catalog:"),
    recommendations: normalized.recommendations
  };
}

export async function askAiAssistant({ query = "", maxBudget, room = "All", lang = "ar", history = [] } = {}) {
  try {
    return await askGroqDirect({ query, maxBudget, room, lang, history });
  } catch (groqError) {
    try {
      const backendRes = await request("/ai/recommend", {
        method: "POST",
        auth: false,
        body: { query, room, maxBudget, lang, history }
      });
      let catalog = [];
      try {
        catalog = await fetchProducts("All");
      } catch {
        catalog = [];
      }
      const normalized = normalizeAiResult(backendRes, catalog);
      if (normalized.reply || normalized.recommendations.length > 0) {
        return normalized;
      }
    } catch {
      // ignore fallback error and throw the Groq error
    }
    throw groqError;
  }
}

/* =========================================================================
 * 3. AUTHENTICATION (تسجيل الدخول، إنشاء حساب، وتحديث الصورة)
 * Every registration is written into data/users.json.
 * ========================================================================= */

/**
 * POST /auth/login
 * Request Body: { email, password }
 * Response 200: { token, user: { id, name, email, role, avatar } }
 * Error 401:    wrong email or password
 */
export async function loginUserApi({ email, password }) {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail) || !password) throw new ApiError("Invalid credentials", 422);
  return request("/auth/login", { method: "POST", body: { email: cleanEmail, password }, auth: false });
}

/**
 * POST /auth/register
 * Request Body: { name, email, password, avatar? }
 * Response 201: { token, user }
 * Error 409:    email already registered
 */
export async function registerUserApi({ name, email, password, avatar = null }) {
  const cleanName = normalizeName(name);
  const cleanEmail = normalizeEmail(email);
  if (!isValidName(cleanName) || !isValidEmail(cleanEmail) || !isValidPassword(password)) {
    throw new ApiError("Validation failed", 422);
  }
  const body = { name: cleanName, email: cleanEmail, password };
  if (avatar) body.avatar = avatar;
  return request("/auth/register", { method: "POST", body, auth: false });
}

/**
 * PATCH /auth/avatar
 * Request Body: { avatar: string | null }  (small data URL, null removes it)
 * Response 200: { avatar }
 */
export async function updateUserAvatarApi(avatar) {
  return request("/auth/avatar", { method: "PATCH", body: { avatar: avatar || null } });
}

/* =========================================================================
 * 3B. FORGOT PASSWORD (3-STEP OTP FLOW)
 * The server prints the 6-digit code in its terminal (no email service yet).
 * ========================================================================= */

/** POST /auth/forgot-password  Body: { email } -> { success, expiresInSeconds } */
export async function requestPasswordResetApi({ email, lang = "en" }) {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail)) throw new ApiError("Invalid email", 422);
  return request("/auth/forgot-password", { method: "POST", body: { email: cleanEmail, lang }, auth: false });
}

/** POST /auth/verify-reset-code  Body: { email, code } -> { resetToken } */
export async function verifyResetCodeApi({ email, code }) {
  const cleanEmail = normalizeEmail(email);
  const cleanCode = String(code || "").trim();
  if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) throw new ApiError("Invalid code", 400);
  return request("/auth/verify-reset-code", {
    method: "POST",
    body: { email: cleanEmail, code: cleanCode },
    auth: false
  });
}

/** POST /auth/reset-password  Body: { email, resetToken, newPassword } -> { success } */
export async function resetPasswordApi({ email, resetToken, newPassword }) {
  const cleanEmail = normalizeEmail(email);
  if (!isValidEmail(cleanEmail) || !resetToken || !isValidPassword(newPassword)) {
    throw new ApiError("Validation failed", 422);
  }
  return request("/auth/reset-password", {
    method: "POST",
    body: { email: cleanEmail, resetToken, newPassword },
    auth: false
  });
}

/* =========================================================================
 * 4. ORDERS (الطلبات - الدفع عند الاستلام فقط)
 * ========================================================================= */

/**
 * POST /orders
 * Request Body: { items: [{ productId, quantity }], shipping: { address, city, phone } }
 * Response 201: { success: true, orderId }
 * The server reads the prices from products.json, lowers the stock and saves
 * the order in data/orders.json.
 */
export async function createOrderApi(payload) {
  const cleanPayload = { ...payload, paymentMethod: "cod" };
  delete cleanPayload.paymentToken;

  const items = cleanPayload?.items;
  if (!Array.isArray(items) || items.length === 0) throw new ApiError("Cart is empty", 422);

  const shipping = cleanPayload?.shipping;
  if (!shipping?.address || !shipping?.city || !shipping?.phone) {
    throw new ApiError("Missing shipping details", 422);
  }

  const data = await request("/orders", { method: "POST", body: cleanPayload });
  return { ...data, success: data?.success ?? Boolean(data?.orderId) };
}

/* =========================================================================
 * 5. CONTACT FORM + NEWSLETTER (تواصل معنا + النشرة البريدية)
 * ========================================================================= */

/** POST /contact -> saved in data/messages.json (Admin -> Messages) */
export async function submitContactForm(formData, lang = "en") {
  if (
    !isValidEmail(formData?.email) ||
    !String(formData?.name || "").trim() ||
    !String(formData?.message || "").trim()
  ) {
    throw new ApiError("Validation failed", 422);
  }
  return request("/contact", { method: "POST", body: { ...formData, lang }, auth: false });
}

/** POST /newsletter -> saved in data/subscribers.json (Admin -> Subscribers) */
export async function subscribeNewsletter(email, lang = "en") {
  if (!isValidEmail(email)) throw new ApiError("Invalid email", 422);
  return request("/newsletter", { method: "POST", body: { email, lang }, auth: false });
}

/* =========================================================================
 * 6. SAVED STATE ON THE SERVER (cart, theme, language)
 * localStorage keeps ONE item only (currentUser, see authStorage.js).
 * Everything else the site remembers is stored in the data/*.json files and
 * reached through these two endpoints. Prices in the cart always come back
 * from products.json, never from the browser.
 * ========================================================================= */

/** GET /state/cart -> { items: [{ productId, quantity, name, nameAr, price, image, stock, inStock }] } */
export async function fetchCartApi() {
  return request("/state/cart");
}

/** PUT /state/cart  Body: { items: [{ productId, quantity }] } */
export async function saveCartApi(items = []) {
  const clean = (Array.isArray(items) ? items : [])
    .map((item) => ({
      productId: item?.id ?? item?.productId,
      quantity: Math.floor(Number(item?.quantity))
    }))
    .filter((item) => item.productId !== undefined && Number.isFinite(item.quantity) && item.quantity > 0);

  return request("/state/cart", { method: "PUT", body: { items: clean } });
}

/** GET /state/preferences -> { theme: "dark" | "light", lang: "en" | "ar" } */
export async function fetchPreferencesApi() {
  return request("/state/preferences");
}

/** PUT /state/preferences  Body: { theme?, lang? } */
export async function savePreferencesApi({ theme, lang } = {}) {
  const body = {};
  if (theme === "dark" || theme === "light") body.theme = theme;
  if (lang === "en" || lang === "ar") body.lang = lang;
  return request("/state/preferences", { method: "PUT", body });
}
