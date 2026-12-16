/**
 * =========================================================================
 *  src/services/adminApi.js  -  EVERY request the admin panel makes
 * =========================================================================
 *  Same rules as services/api.js: failures throw ApiError (401/403/404/422...).
 *  Real mode sends Authorization: Bearer <token> automatically.
 *
 *  BACKEND SECURITY RULES:
 *    1. Every /admin/* endpoint must verify token AND user.role === "admin" (401/403).
 *    2. Re-validate all payloads on the server.
 *    3. Payment is Cash on Delivery only (paymentMethod: "cod", paymentStatus: "paid"|"unpaid").
 *
 *  ENDPOINTS (under VITE_API_BASE_URL)
 *    GET    /admin/stats
 *    GET    /admin/orders?status&q&page&pageSize
 *    PATCH  /admin/orders/:id        { status }
 *    GET    /admin/products?q&category&stock&page&pageSize
 *    POST   /admin/products          ProductForm
 *    PUT    /admin/products/:id      ProductForm
 *    DELETE /admin/products/:id
 *    GET    /admin/customers?q&page&pageSize
 *    GET    /admin/messages?status=all|unread
 *    PATCH  /admin/messages/:id      { read }
 *    DELETE /admin/messages/:id
 *    GET    /admin/subscribers?q&page&pageSize
 *    DELETE /admin/subscribers/:id
 * =========================================================================
 */
import { ApiError, USE_MOCK_DATA, request, wait } from "./api";
import { getStoredUser } from "./authStorage";
import * as mock from "./adminMock";

/** Mock only: behave like the server and refuse anyone who is not an admin. */
function assertMockAdmin() {
  const user = getStoredUser();
  if (!user) throw new ApiError("Unauthorized", 401);
  if (user.role !== "admin") throw new ApiError("Forbidden", 403);
}

async function viaMock(fn, ...args) {
  await wait();
  assertMockAdmin();
  return fn(...args);
}

function toQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "" && value !== "all") {
      query.set(key, String(value));
    }
  });
  const text = query.toString();
  return text ? `?${text}` : "";
}

/* ----- dashboard ----- */
export const getAdminStats = () =>
  USE_MOCK_DATA ? viaMock(mock.getStats) : request("/admin/stats");

/* ----- orders ----- */
export const listOrders = (params) =>
  USE_MOCK_DATA ? viaMock(mock.listOrders, params) : request(`/admin/orders${toQuery(params)}`);

export const updateOrderStatus = (id, status) =>
  USE_MOCK_DATA
    ? viaMock(mock.setOrderStatus, id, status)
    : request(`/admin/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: { status } });

/* ----- products ----- */
export const listAdminProducts = (params) =>
  USE_MOCK_DATA ? viaMock(mock.listProducts, params) : request(`/admin/products${toQuery(params)}`);

export const createProduct = (data) =>
  USE_MOCK_DATA ? viaMock(mock.createProduct, data) : request("/admin/products", { method: "POST", body: data });

export const updateProduct = (id, data) =>
  USE_MOCK_DATA
    ? viaMock(mock.updateProduct, id, data)
    : request(`/admin/products/${encodeURIComponent(id)}`, { method: "PUT", body: data });

export const deleteProduct = (id) =>
  USE_MOCK_DATA
    ? viaMock(mock.deleteProduct, id)
    : request(`/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" });

/* ----- customers ----- */
export const listCustomers = (params) =>
  USE_MOCK_DATA ? viaMock(mock.listCustomers, params) : request(`/admin/customers${toQuery(params)}`);

/* ----- contact messages ----- */
export const listMessages = (params) =>
  USE_MOCK_DATA ? viaMock(mock.listMessages, params) : request(`/admin/messages${toQuery(params)}`);

export const setMessageRead = (id, read) =>
  USE_MOCK_DATA
    ? viaMock(mock.setMessageRead, id, read)
    : request(`/admin/messages/${encodeURIComponent(id)}`, { method: "PATCH", body: { read } });

export const deleteMessage = (id) =>
  USE_MOCK_DATA
    ? viaMock(mock.deleteMessage, id)
    : request(`/admin/messages/${encodeURIComponent(id)}`, { method: "DELETE" });

/* ----- newsletter subscribers ----- */
export const listSubscribers = (params) =>
  USE_MOCK_DATA ? viaMock(mock.listSubscribers, params) : request(`/admin/subscribers${toQuery(params)}`);

export const deleteSubscriber = (id) =>
  USE_MOCK_DATA
    ? viaMock(mock.deleteSubscriber, id)
    : request(`/admin/subscribers/${encodeURIComponent(id)}`, { method: "DELETE" });
    