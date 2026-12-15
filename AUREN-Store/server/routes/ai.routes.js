/**
 * =========================================================
 * server/routes/ai.routes.js
 * مساعد التسوق بالذكاء الاصطناعي.
 * The Groq API key stays on the server (server/.env) instead of being
 * shipped inside the browser bundle. Without a key the assistant still
 * answers, by searching data/products.json with simple rules.
 * =========================================================
 */
import { Router } from "express";
import { readJson } from "../lib/jsonFile.js";
import { wrap } from "../lib/asyncHandler.js";
import { GROQ_API_KEY, GROQ_MODEL } from "../config.js";
import { text } from "../lib/validate.js";

const router = Router();

let cachedModel = GROQ_MODEL || null;

async function resolveModel() {
  if (cachedModel) return cachedModel;
  try {
    const response = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${GROQ_API_KEY}` }
    });
    if (response.ok) {
      const data = await response.json();
      const models = Array.isArray(data?.data) ? data.data : [];
      const preferred =
        models.find((model) => /llama-3\.3|llama-3\.1|qwen|mixtral|gemma/i.test(model.id)) || models[0];
      if (preferred?.id) {
        cachedModel = preferred.id;
        return cachedModel;
      }
    }
  } catch {
    // fall through to the default model name
  }
  cachedModel = "llama-3.1-8b-instant";
  return cachedModel;
}

function catalogSummary(products) {
  return products.map((product) => ({
    id: String(product.id),
    name: product.name,
    nameAr: product.nameAr || product.name,
    category: product.category,
    categoryAr: product.categoryAr || product.category,
    subCategory: product.subCategory || "",
    subCategoryAr: product.subCategoryAr || "",
    description: product.description || "",
    descriptionAr: product.descriptionAr || "",
    price: product.price,
    inStock: product.inStock !== false,
    options: product.options || product.variants || product.colors || product.materials || null
  }));
}

function parseAiJson(raw) {
  const cleaned = String(raw || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error("Invalid JSON returned from the AI model");
  }
}

async function askGroq({ products, query, room, maxBudget, lang, history }) {
  const hasArabic = /[\u0600-\u06FF]/.test(query);
  const targetLang = query ? (hasArabic ? "ar" : "en") : lang;

  const systemPrompt = [
    "You are the AI Shopping Advisor for AUREN furniture store.",
    'Reply strictly in JSON with this exact shape: {"message": string, "recommendedProducts": string[]}.',
    'If the user sends a greeting or a general question not asking for products, reply warmly in "message" and set "recommendedProducts": [].',
    "recommendedProducts may contain ONLY exact product `id` strings from the catalog below (0 to 4 items), or [] if nothing matches.",
    "Never invent products, prices, or IDs outside the catalog.",
    room && room !== "All" ? `Selected room filter: ${room}` : "Room filter: All",
    maxBudget > 0 ? `Maximum budget (USD): ${maxBudget}` : "Maximum budget: none",
    targetLang === "ar"
      ? 'Write "message" in clear, natural Arabic matching the user\'s question.'
      : 'Write "message" in clear, natural English matching the user\'s question.',
    "Catalog:",
    JSON.stringify(catalogSummary(products), null, 2)
  ].join("\n");

  const userMessage = query
    ? query
    : targetLang === "ar"
      ? `رشّح لي أفضل قطع الأثاث المناسبة${room && room !== "All" ? ` لغرفة ${room}` : ""}${
          maxBudget > 0 ? ` في حدود ميزانية ${maxBudget}` : ""
        }.`
      : `Recommend the best matching furniture pieces${room && room !== "All" ? ` for ${room}` : ""}${
          maxBudget > 0 ? ` within a budget of ${maxBudget}` : ""
        }.`;

  const cleanHistory = (Array.isArray(history) ? history : [])
    .filter(
      (message) =>
        message &&
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.trim()
    )
    .slice(-8)
    .map((message) => ({ role: message.role, content: message.content.trim() }));
  while (cleanHistory.length > 0 && cleanHistory[0].role !== "user") cleanHistory.shift();

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_API_KEY}` },
    body: JSON.stringify({
      model: await resolveModel(),
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: systemPrompt }, ...cleanHistory, { role: "user", content: userMessage }]
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || `Groq request failed (${response.status})`);
  }

  const parsed = parseAiJson(payload?.choices?.[0]?.message?.content || "");
  const ids = Array.isArray(parsed?.recommendedProducts) ? parsed.recommendedProducts.map(String) : [];
  const recommendations = ids
    .map((id) => products.find((product) => String(product.id) === id.trim()))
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

/** No API key (or the AI failed): pick products with plain rules instead. */
function fallbackRecommend({ products, query, room, maxBudget, lang }) {
  const hasArabic = /[\u0600-\u06FF]/.test(query);
  const isAr = query ? hasArabic : lang === "ar";
  const words = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 2);

  let list = products.filter((product) => product.inStock !== false);
  if (room && room !== "All") list = list.filter((product) => product.category === room);
  if (maxBudget > 0) list = list.filter((product) => Number(product.price) <= maxBudget);

  const scored = list
    .map((product) => {
      const haystack = [
        product.name,
        product.nameAr,
        product.subCategory,
        product.subCategoryAr,
        product.category,
        product.description,
        product.descriptionAr
      ]
        .join(" ")
        .toLowerCase();
      const hits = words.reduce((score, word) => score + (haystack.includes(word) ? 1 : 0), 0);
      return { product, score: hits + (product.featured ? 0.5 : 0) + (Number(product.rating) || 0) / 10 };
    })
    .sort((a, b) => b.score - a.score || Number(a.product.price) - Number(b.product.price));

  const recommendations = scored.slice(0, 4).map((entry) => entry.product);

  const reply = recommendations.length
    ? isAr
      ? "إليك أفضل الترشيحات المتاحة من كتالوج أورين:"
      : "Here are the best matching pieces from the AUREN catalog:"
    : isAr
      ? "مفيش قطعة مطابقة للفلتر ده دلوقتي. جرّب ميزانية أعلى أو غرفة تانية."
      : "Nothing matches that filter right now. Try a higher budget or another room.";

  return { reply, recommendations };
}

/**
 * POST /ai/recommend
 * Body: { query, room, maxBudget, lang, history } -> { reply, recommendations: Product[] }
 */
router.post(
  "/ai/recommend",
  wrap(async (req, res) => {
    const query = text(req.body?.query);
    const room = text(req.body?.room) || "All";
    const maxBudget = Number(req.body?.maxBudget) || 0;
    const lang = text(req.body?.lang) === "ar" ? "ar" : "en";
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    const products = await readJson("products.json", []);
    const options = { products, query, room, maxBudget, lang, history };

    if (GROQ_API_KEY) {
      try {
        return res.json(await askGroq(options));
      } catch (error) {
        console.warn("[ai] Groq request failed, using the local search:", error.message);
      }
    }
    return res.json(fallbackRecommend(options));
  })
);

export default router;
