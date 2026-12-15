# AUREN — API Integration Guide

This document describes how the **AUREN** React frontend integrates with the Node.js/Express REST API (`/api/v1`), including gateway conventions, authentication, mock-mode switching, error handling, and complete endpoint contracts.

---

## 1. Architecture & Gateway Conventions

All HTTP communication in the storefront and admin panel is centralized in two service modules:
- **Storefront Gateway:** `src/services/api.js`
- **Admin Dashboard Gateway:** `src/services/adminApi.js`
- **Token & Session Persistence:** `src/services/authStorage.js`

### Key Integration Rules
1. **Base URL:** All endpoints are prefixed with `/api/v1` and configured via `.env.local`:
   ```env
   VITE_API_BASE_URL=http://localhost:5000/api/v1
   VITE_USE_MOCK_DATA=true
   ```
2. **Seamless Mock Mode (`VITE_USE_MOCK_DATA`):**
   - When set to `true`, the frontend runs standalone using `src/services/mockData.js`, `src/services/mockStore.js`, and `src/services/adminMock.js`.
   - When set to `false`, all requests route directly to the live Express server.
3. **Authentication Header:** Protected routes automatically attach `Authorization: Bearer <JWT>` from `authStorage.js`.
4. **Automatic Session Expiry (`401` Handling):** If any authenticated request returns HTTP `401`, the API client clears stored credentials and dispatches `AUTH_EXPIRED_EVENT` so `AuthContext` redirects the user cleanly.
5. **Request Timeout:** Every request uses an `AbortController` with a **15-second timeout** to prevent hanging UI states.
6. **Standard Error Format:** Non-2xx responses return JSON in the shape:
   ```json
   { "message": "Human-readable error description" }
   ```

---

## 2. Authentication & 3-Step OTP Recovery

| Method | Endpoint (`/api/v1/...`) | Access | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Registers a new customer (role forced to `'customer'`), supports optional client-validated avatar. Returns `201 { token, user }`. |
| `POST` | `/auth/login` | Public | Authenticates user credentials and returns `200 { token, user }`. Rate-limited. |
| `PATCH` | `/auth/avatar` | Customer / Admin | Updates or clears (`null`) the authenticated user's profile avatar. Returns `200 { avatar }`. |
| `POST` | `/auth/forgot-password` | Public | **Step 1:** Sends `{ email, lang }`. Always returns `200 { success: true, expiresInSeconds: 300 }` to prevent email enumeration. |
| `POST` | `/auth/verify-reset-code` | Public | **Step 2:** Verifies `{ email, code }` (6-digit OTP). Returns `200 { resetToken }` (one-time). Errors: `400` invalid, `410` expired, `429` max attempts. |
| `POST` | `/auth/reset-password` | Public | **Step 3:** Submits `{ email, resetToken, newPassword }`. Hashes new password and invalidates `resetToken` immediately. |

### Example: Step 2 — Verify OTP (`POST /api/v1/auth/verify-reset-code`)
```json
// Request
{
  "email": "user@example.com",
  "code": "482910"
}

// Response (200 OK)
{
  "resetToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

---

## 3. Catalog & 3D Product Pricing

| Method | Endpoint (`/api/v1/...`) | Access | Description |
|---|---|---|---|
| `GET` | `/products` | Public | Fetches the bilingual (AR/EN) catalog. Supports optional query filters (e.g., `?category=living`). |
| `GET` | `/products/:id` | Public | Returns full bilingual product details, images, `.glb` `modelUrl`, named `parts`, and available customization options. |
| `POST` | `/products/:id/price` | Public | Validates selected 3D customization `optionIds` on the server and returns `200 { valid: true, unitPrice }`. |

---

## 4. AI Shopping Assistant (Groq LLM)

| Method | Endpoint (`/api/v1/...`) | Access | Description |
|---|---|---|---|
| `POST` | `/ai/recommend` | Public / Optional JWT | Accepts `{ query, room, maxBudget, lang, history }` and returns catalog-verified recommendations from **Groq LLM**. |

### Guardrails & Fallback
- Only active catalog items from MongoDB are injected into the prompt; returned product IDs are verified server-side to prevent hallucinations.
- If the Groq API times out (10s server limit) or fails, the endpoint returns `503` and the frontend displays a localized AR/EN fallback message.

### Example (`POST /api/v1/ai/recommend`)
```json
// Request
{
  "query": "Modern oak sofa under 25000",
  "room": "Living",
  "maxBudget": 25000,
  "lang": "en",
  "history": []
}

// Response (200 OK)
{
  "reply": "Based on your preferences, I found 2 matching AUREN pieces:",
  "recommendations": [
    {
      "id": "p-101",
      "name": "Auren Modular Sofa",
      "price": 22500
    }
  ]
}
```

---

## 5. Orders (Cash on Delivery) & Customer Engagement

| Method | Endpoint (`/api/v1/...`) | Access | Description |
|---|---|---|---|
| `POST` | `/orders` | Customer | Places a **Cash on Delivery (`paymentMethod: "cod"`)** order. Server re-verifies stock and recalculates totals. Returns `201 { success: true, orderId }`. |
| `GET` | `/orders` | Customer | Returns the authenticated customer's order history, sorted newest first. |
| `POST` | `/contact` | Public | Submits Contact Us inquiry `{ name, email, subject?, message, lang }` (honeypot-protected). Returns `201 { success: true }`. |
| `POST` | `/newsletter` | Public | Subscribes email `{ email, lang }` to the AUREN newsletter. Returns `201 { success: true }`. |

### Example: Create COD Order (`POST /api/v1/orders`)
```json
// Request
{
  "items": [
    { "productId": "p-101", "quantity": 1 }
  ],
  "shipping": {
    "fullName": "Ahmed Mohamed",
    "phone": "01000000000",
    "address": "10 Nile St",
    "city": "Cairo",
    "notes": "Call before arrival"
  },
  "paymentMethod": "cod"
}

// Response (201 Created)
{
  "success": true,
  "orderId": "ORD-1042"
}
```

---

## 6. Admin Dashboard & CRM (`/api/v1/admin/*`)

All admin endpoints enforce server-side RBAC (`role === 'admin'`). Calling them with a customer token returns `403 Forbidden`.

| Module | Endpoints | Capabilities |
|---|---|---|
| **Dashboard** | `GET /admin/stats` | KPIs, revenue summary, and order status distribution. |
| **Orders** | `GET /admin/orders`, `PATCH /admin/orders/:id/status` | View all orders and update lifecycle (`Pending → Processing → Shipped → Delivered / Cancelled`). |
| **Products** | `GET / POST / PUT / DELETE /admin/products` | Full CRUD for bilingual products, pricing, stock, images, and `.glb` model URLs. |
| **Customers** | `GET /admin/customers` | View registered customers and order counts. |
| **Messages** | `GET /admin/messages`, `PATCH /admin/messages/:id` | View Contact Us inquiries and mark as `read` / `replied`. |
| **Subscribers** | `GET /admin/subscribers`, `DELETE /admin/subscribers/:id` | Manage newsletter mailing list. |