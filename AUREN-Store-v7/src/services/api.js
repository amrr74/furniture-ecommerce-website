/**
 * =========================================================================
 * src/services/api.js - THE ONLY FILE THAT TALKS TO THE BACKEND
 * الملف الوحيد في الفرونت إند اللي بيكلم الباك إند (الـ API)
 * =========================================================================
 *
 * BACKEND INTEGRATION QUICK GUIDE (دليل الربط السريع للباك إند):
 * - Base URL: Configured via VITE_API_BASE_URL in .env.local (default: /api/v1)
 * - Switch to Real API: Set VITE_USE_MOCK_DATA=false in .env.local
 * - Auth Header: Authorization: Bearer <JWT_TOKEN> (sent automatically when auth = true)
 * - Error Format: Return JSON { "message": "Human readable error" } with HTTP status (400/401/404/409/422/429)
 * - On 401 Unauthorized: Frontend automatically logs out the user & triggers AUTH_EXPIRED_EVENT.
 *
 * ملخص الربط للباك إند:
 * - الرابط الأساسي بيتحدد من .env.local (الافتراضي: /api/v1).
 * - لتشغيل السيرفر الحقيقي بدل البيانات الوهمية: خلي VITE_USE_MOCK_DATA=false في .env.local.
 * - التوكن بيتبعت تلقائياً في الهيدر: Authorization: Bearer <token>.
 * - في حالة أي خطأ، السيرفر يرجّع JSON فيه { "message": "رسالة الخطأ" } مع كود الحالة المناسب.
 * =========================================================================
 */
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
import { AUTH_EXPIRED_EVENT, getStoredUser, getToken } from "./authStorage";
import { MOCK_PRODUCTS } from "./mockData";
import { recordMockOrder } from "./mockStore";
import {
  isValidEmail,
  isValidName,
  isValidPassword,
  normalizeEmail,
  normalizeName
} from "../utils/validators";

// ----- Configuration (set in .env.local, see .env.example) -----
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");
export const USE_MOCK_DATA = import.meta.env.VITE_USE_MOCK_DATA !== "false";

const REQUEST_TIMEOUT_MS = 15000;
const MOCK_LATENCY_MS = import.meta.env.MODE === "test" ? 0 : 350;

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

export const wait = (ms = MOCK_LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));

/* =========================================================================
 * 1. PRODUCTS (المنتجات)
 * ========================================================================= */

/**
 * Fetch all products or filter by room/category.
 * جلب كل المنتجات أو الفلترة حسب الغرفة/القسم.
 *
 * Endpoint:     GET /api/v1/products
 * Query Params: ?category=Living | Bedroom | Dining | Lighting (optional / اختياري)
 * Auth:         Public (لا يحتاج تسجيل دخول)
 * Response 200: Product[]  OR  { items: Product[] }
 */
export async function fetchProducts(category = "All") {
  if (USE_MOCK_DATA) {
    await wait();
    return category === "All" ? [...MOCK_PRODUCTS] : MOCK_PRODUCTS.filter((p) => p.category === category);
  }
  const query = category && category !== "All" ? `?category=${encodeURIComponent(category)}` : "";
  return toList(await request(`/products${query}`));
}

/**
 * Fetch a single product's full details by ID.
 * جلب تفاصيل منتج واحد بالـ ID بتاعه.
 *
 * Endpoint:     GET /api/v1/products/:id
 * Auth:         Public (لا يحتاج تسجيل دخول)
 * Response 200: Product object (id, name, nameAr, price, category, images, inStock, ...)
 * Error 404:    Product not found (المنتج غير موجود)
 */
export async function fetchProductById(id) {
  if (USE_MOCK_DATA) {
    await wait();
    const product = MOCK_PRODUCTS.find((p) => String(p.id) === String(id));
    if (!product) throw new ApiError("Product not found", 404);
    return product;
  }
  const data = await request(`/products/${encodeURIComponent(id)}`);
  if (!data || typeof data !== "object") throw new ApiError("Unexpected response from the server", 200);
  return data;
}

/* =========================================================================
 * 2. AI SHOPPING ASSISTANT (مساعد التسوق بالذكاء الاصطناعي)
 * ========================================================================= */
export async function askAiAssistant({ query = "", maxBudget, room = "All", lang = "ar", history = [] } = {}) {
  if (USE_MOCK_DATA) {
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

    const hasArabicChars = /[\u0600-\u06FF]/.test(trimmedQuery);
    const targetLang = trimmedQuery ? (hasArabicChars ? "ar" : "en") : lang;

    const catalogJson = JSON.stringify(buildCatalogSummary(MOCK_PRODUCTS), null, 2);
    const systemPrompt = [
      "You are the AI Shopping Advisor for AUREN furniture store.",
      "Reply strictly in JSON with this exact shape: {\"message\": string, \"recommendedProducts\": string[]}.",
      "If the user sends a greeting or general question not asking for products, reply warmly and helpfully in \"message\" and set \"recommendedProducts\": [].",
      "recommendedProducts may contain ONLY exact product `id` strings from the catalog below (0 to 4 items), or [] if nothing matches.",
      "Never invent products, prices, or IDs outside the catalog.",
      room && room !== "All" ? `Selected room filter: ${room}` : "Room filter: All",
      Number(maxBudget) > 0 ? `Maximum budget (USD): ${Number(maxBudget)}` : "Maximum budget: none",
      targetLang === "ar"
        ? "Write \"message\" in clear, natural Arabic matching the user's question."
        : "Write \"message\" in clear, natural English matching the user's question.",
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

    const validIds = Array.isArray(parsed?.recommendedProducts)
      ? parsed.recommendedProducts.map((id) => String(id).trim())
      : [];

    const recommendations = validIds
      .map((id) => MOCK_PRODUCTS.find((p) => String(p.id) === id))
      .filter(Boolean)
      .slice(0, 4);

    const reply =
      typeof parsed?.message === "string" && parsed.message.trim()
        ? parsed.message.trim()
        : targetLang === "ar"
        ? "إليك أفضل الترشيحات المتاحة من كتالوج أورين:"
        : "Here are the best matching recommendations from the AUREN catalog:";

    return { reply, recommendations };
  }

  return request("/ai/recommend", { method: "POST", body: { query, room, maxBudget, lang, history } });
}
/* =========================================================================
 * 3. AUTHENTICATION (تسجيل الدخول، إنشاء حساب، وتحديث الصورة)
 * Mock admin login: email "admin@auren.com" + any valid English password
 * ========================================================================= */

/**
 * Login existing user (Customer or Admin).
 * تسجيل دخول مستخدم حالي (عميل أو أدمن).
 *
 * Endpoint:     POST /api/v1/auth/login
 * Auth:         Public (auth: false)
 * Request Body: { email: string, password: string }
 * Response 200: {
 *   token: string, // JWT token
 *   user: { id: string, name: string, email: string, role: "customer" | "admin", avatar: string | null }
 * }
 * Error 401:    Invalid email or password (بيانات الدخول غير صحيحة)
 * Security:     Backend MUST verify password hash (bcrypt/Argon2) and apply Rate Limiting.
 * أمان:         الباك إند لازم يتحقق من الباسورد المشفر ويطبّق Rate Limit لمنع التخمين.
 */
export async function loginUserApi({ email, password }) {
  const cleanEmail = normalizeEmail(email);
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidEmail(cleanEmail) || !password || /[^\x21-\x7E]/.test(String(password))) {
      throw new ApiError("Invalid credentials", 422);
    }
    if (password === "wrong-password") throw new ApiError("Invalid credentials", 401);
    const isAdmin = cleanEmail === "admin@auren.com";
    return {
      token: "mock-jwt-token",
      user: {
        id: isAdmin ? "u-admin" : "u-1",
        name: isAdmin ? "Auren Admin" : cleanEmail.split("@")[0],
        email: cleanEmail,
        role: isAdmin ? "admin" : "customer",
        avatar: null
      }
    };
  }
  return request("/auth/login", { method: "POST", body: { email: cleanEmail, password }, auth: false });
}

/**
 * Register a new customer account.
 * إنشاء حساب عميل جديد.
 *
 * Endpoint:     POST /api/v1/auth/register
 * Auth:         Public (auth: false)
 * Request Body: { name: string, email: string, password: string, avatar?: string }
 * Response 201: {
 *   token: string,
 *   user: { id: string, name: string, email: string, role: "customer", avatar: string | null }
 * }
 * Error 409:    Email already registered (الإيميل مسجّل بالفعل)
 * Error 422:    Validation failed (البيانات غير صالحة)
 * Security:     Always assign role = "customer" on the backend (never trust role from client).
 * أمان:         دايماً خلّي الصلاحية "customer" من الباك إند (متقبلش role من الفرونت إند).
 */
export async function registerUserApi({ name, email, password, avatar = null }) {
  const cleanName = normalizeName(name);
  const cleanEmail = normalizeEmail(email);
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidName(cleanName) || !isValidEmail(cleanEmail) || !isValidPassword(password)) {
      throw new ApiError("Validation failed", 422);
    }
    if (cleanEmail === "taken@example.com") throw new ApiError("Email already registered", 409);
    return {
      token: "mock-jwt-token",
      user: {
        id: "u-2",
        name: cleanName,
        email: cleanEmail,
        role: "customer",
        avatar: avatar || null
      }
    };
  }
  const body = { name: cleanName, email: cleanEmail, password };
  if (avatar) body.avatar = avatar;
  return request("/auth/register", { method: "POST", body, auth: false });
}

/**
 * Update or remove the logged-in user's profile avatar.
 * تحديث أو حذف الصورة الشخصية للمستخدم المسجّل.
 *
 * Endpoint:     PATCH /api/v1/auth/avatar
 * Auth:         Required (Bearer Token)
 * Request Body: { avatar: string | null } // Base64 DataURL or uploaded image URL, null to remove
 * Response 200: { avatar: string | null }
 */
export async function updateUserAvatarApi(avatar) {
  if (USE_MOCK_DATA) {
    await wait(150);
    return { avatar: avatar || null };
  }
  return request("/auth/avatar", { method: "PATCH", body: { avatar: avatar || null } });
}

/* =========================================================================
 * 3B. FORGOT PASSWORD (3-STEP OTP FLOW) - FOR BACKEND DEVELOPER
 * استعادة كلمة المرور عبر كود التحقق (OTP) على الإيميل - دليل الباك إند
 * =========================================================================
 *
 * SECURITY RULES (قواعد الأمان المطلوبة في الباك إند):
 * 1. Generate a 6-digit cryptographically random OTP and store its HASH (not plain text).
 *    ولّد كود عشوائي آمن من 6 أرقام واحفظه مشفر (Hash) في قاعدة البيانات مش نص عادي.
 * 2. Expire the OTP after 5-10 minutes and allow max 5 wrong attempts.
 *    خلي صلاحية الكود من 5 لـ 10 دقائق، وبحد أقصى 5 محاولات غلط.
 * 3. Apply Rate Limiting on /auth/forgot-password (e.g., max 3 requests per 15 min per email/IP).
 *    اعمل Rate Limit لمنع إرسال أكواد متكررة (مثلاً 3 مرات كل 15 دقيقة).
 * 4. Always return 200 OK on /auth/forgot-password even if the email does not exist
 *    (prevents attackers from knowing which emails are registered).
 *    رجّع دايماً 200 OK حتى لو الإيميل مش مسجّل عشان محدش يعرف مين مسجّل في الموقع.
 * 5. After verifying OTP, return a short-lived one-time `resetToken` (valid 10 min)
 *    used ONLY to call /auth/reset-password, then invalidate it immediately.
 *    بعد التأكد من الكود، رجّع `resetToken` مؤقت يستخدم مرة واحدة بس لتغيير الباسورد وبعدها يتلغي.
 * ========================================================================= */

/**
 * Step 1: Request OTP code to be sent to user's email (Gmail / Email).
 * الخطوة 1: إرسال كود تحقق من 6 أرقام على إيميل المستخدم.
 *
 * Endpoint:     POST /api/v1/auth/forgot-password
 * Auth:         Public (auth: false)
 * Request Body: { email: string, lang: "ar" | "en" }
 * Response 200: { success: true, expiresInSeconds: 300 }
 * Error 429:    Too many requests (Rate Limit)
 */
export async function requestPasswordResetApi({ email, lang = "en" }) {
  const cleanEmail = normalizeEmail(email);
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidEmail(cleanEmail)) throw new ApiError("Invalid email", 422);
    // In mock mode, demo OTP is always "123456"
    return { success: true, expiresInSeconds: 300 };
  }
  return request("/auth/forgot-password", {
    method: "POST",
    body: { email: cleanEmail, lang },
    auth: false
  });
}

/**
 * Step 2: Verify the 6-digit OTP code entered by the user.
 * الخطوة 2: التحقق من صحة كود الـ 6 أرقام اللي المستخدم دخّله.
 *
 * Endpoint:     POST /api/v1/auth/verify-reset-code
 * Auth:         Public (auth: false)
 * Request Body: { email: string, code: string }   // code is 6 digits e.g. "482910"
 * Response 200: { resetToken: string }            // short-lived one-time token
 * Error 400:    Invalid code (كود غلط)
 * Error 410:    Expired code (الكود انتهت صلاحيته)
 * Error 429:    Too many failed attempts (محاولات غلط كتير)
 */
export async function verifyResetCodeApi({ email, code }) {
  const cleanEmail = normalizeEmail(email);
  const cleanCode = String(code || "").trim();
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
      throw new ApiError("Invalid code", 400);
    }
    if (cleanCode !== "123456") {
      throw new ApiError("Incorrect verification code", 400);
    }
    return { resetToken: "mock-reset-token-one-time" };
  }
  return request("/auth/verify-reset-code", {
    method: "POST",
    body: { email: cleanEmail, code: cleanCode },
    auth: false
  });
}

/**
 * Step 3: Save the new password using the one-time resetToken.
 * الخطوة 3: حفظ كلمة المرور الجديدة باستخدام الـ resetToken المؤقت.
 *
 * Endpoint:     POST /api/v1/auth/reset-password
 * Auth:         Public (auth: false)
 * Request Body: { email: string, resetToken: string, newPassword: string }
 * Response 200: { success: true }
 * Error 400/410: Invalid or expired resetToken
 * Error 422:    Password does not meet security rules
 */
export async function resetPasswordApi({ email, resetToken, newPassword }) {
  const cleanEmail = normalizeEmail(email);
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidEmail(cleanEmail) || !resetToken || !isValidPassword(newPassword)) {
      throw new ApiError("Validation failed", 422);
    }
    return { success: true };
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
 * Create a new order (Cash on Delivery only).
 * إنشاء طلب جديد (الدفع عند الاستلام فقط).
 *
 * Endpoint:     POST /api/v1/orders
 * Auth:         Optional or Required based on business rule (Bearer Token sent if logged in)
 * Request Body: {
 *   items: Array<{ productId: string, quantity: number }>,
 *   shipping: { fullName?: string, address: string, city: string, phone: string, notes?: string },
 *   paymentMethod: "cod"
 * }
 * Response 201: { success: true, orderId: string }
 * Error 422:    Empty cart, out-of-stock item, or missing shipping details
 * Security:     Backend MUST calculate total price from DB product prices (never trust client totals).
 * أمان:         الباك إند لازم يحسب السعر الإجمالي من قاعدة البيانات مش من الفرونت إند، ويتأكد إن المنتج متوفر في المخزون.
 */
export async function createOrderApi(payload) {
  const cleanPayload = { ...payload, paymentMethod: "cod" };
  delete cleanPayload.paymentToken;

  if (USE_MOCK_DATA) {
    await wait();
    const items = cleanPayload?.items;
    if (!Array.isArray(items) || items.length === 0) throw new ApiError("Cart is empty", 422);
    for (const item of items) {
      const product = MOCK_PRODUCTS.find((p) => p.id === item?.productId);
      const quantity = item?.quantity;
      if (!product || product.inStock === false || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        throw new ApiError("Invalid item", 422);
      }
    }
    const shipping = cleanPayload?.shipping;
    if (!shipping?.address || !shipping?.city || !shipping?.phone) throw new ApiError("Missing shipping details", 422);

    const order = recordMockOrder({
      items,
      shipping,
      user: getStoredUser()
    });
    return { success: true, orderId: order.id };
  }
  const data = await request("/orders", { method: "POST", body: cleanPayload });
  return { ...data, success: data?.success ?? Boolean(data?.orderId) };
}

/* =========================================================================
 * 5. CONTACT FORM + NEWSLETTER (تواصل معنا + النشرة البريدية)
 * ========================================================================= */

/**
 * Submit a customer contact message (shows up in Admin -> Messages).
 * إرسال رسالة من صفحة تواصل معنا (تظهر في لوحة الأدمن -> الرسائل).
 *
 * Endpoint:     POST /api/v1/contact
 * Auth:         Public
 * Request Body: { name: string, email: string, subject?: string, message: string, lang: "ar" | "en" }
 * Response 201: { success: true }
 * Error 422:    Invalid email or missing fields
 */
export async function submitContactForm(formData, lang = "en") {
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidEmail(formData?.email) || !String(formData?.name || "").trim() || !String(formData?.message || "").trim()) {
      throw new ApiError("Validation failed", 422);
    }
    return { success: true };
  }
  return request("/contact", { method: "POST", body: { ...formData, lang } });
}

/**
 * Subscribe an email to the AUREN newsletter (shows up in Admin -> Subscribers).
 * اشتراك عميل في النشرة البريدية (يظهر في لوحة الأدمن -> المشتركين).
 *
 * Endpoint:     POST /api/v1/newsletter
 * Auth:         Public
 * Request Body: { email: string, lang: "ar" | "en" }
 * Response 201: { success: true }
 * Error 409:    Already subscribed (optional) / 422: Invalid email
 */
export async function subscribeNewsletter(email, lang = "en") {
  if (USE_MOCK_DATA) {
    await wait();
    if (!isValidEmail(email)) throw new ApiError("Invalid email", 422);
    return { success: true };
  }
  return request("/newsletter", { method: "POST", body: { email, lang } });
}