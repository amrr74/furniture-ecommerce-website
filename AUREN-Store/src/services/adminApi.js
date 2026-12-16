/**
 * =========================================================================
 *  src/services/adminApi.js  -  EVERY request the admin panel makes
 * =========================================================================
 *  Same rules as services/api.js: failures throw ApiError (401/403/404/422...).
 *  The token is sent automatically, and the server checks that the account
 *  really has role === "admin" on every single call.
 *
 *  Product add/edit/delete writes straight into data/products.json, and the
 *  storefront reads that same file, so the shop updates immediately.
 *
 *  ENDPOINTS (under VITE_API_BASE_URL, implemented in server/routes/admin.routes.js)
 *    GET    /admin/stats
 *    GET    /admin/orders?status&q&page&pageSize
 *    PATCH  /admin/orders/:id        { status }
 *    GET    /admin/products?q&category&stock&page&pageSize
 *    POST   /admin/products          ProductForm
 *    PUT    /admin/products/:id      ProductForm
 *    DELETE /admin/products/:id
 *    GET    /admin/customers?q&page&pageSize
 *    GET    /admin/users?q&role&page&pageSize
 *    POST   /admin/users/admins      { name, email, password }
 *    PATCH  /admin/users/:id/role    { role }
 *    GET    /admin/messages?status=all|unread
 *    PATCH  /admin/messages/:id      { read }
 *    DELETE /admin/messages/:id
 *    GET    /admin/subscribers?q&page&pageSize
 *    DELETE /admin/subscribers/:id
 * =========================================================================
 */
import { request } from "./api";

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
export const getAdminStats = () => request("/admin/stats");

/* ----- orders ----- */
export const listOrders = (params) => request(`/admin/orders${toQuery(params)}`);

export const updateOrderStatus = (id, status) =>
  request(`/admin/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: { status } });

/* ----- products ----- */
export const listAdminProducts = (params) => request(`/admin/products${toQuery(params)}`);

export const createProduct = (data) => request("/admin/products", { method: "POST", body: data });

export const updateProduct = (id, data) =>
  request(`/admin/products/${encodeURIComponent(id)}`, { method: "PUT", body: data });

export const deleteProduct = (id) =>
  request(`/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" });

/* ----- customers ----- */
export const listCustomers = (params) => request(`/admin/customers${toQuery(params)}`);

/* ----- contact messages ----- */
export const listMessages = (params) => request(`/admin/messages${toQuery(params)}`);

export const setMessageRead = (id, read) =>
  request(`/admin/messages/${encodeURIComponent(id)}`, { method: "PATCH", body: { read } });

export const deleteMessage = (id) =>
  request(`/admin/messages/${encodeURIComponent(id)}`, { method: "DELETE" });

/* ----- newsletter subscribers ----- */
export const listSubscribers = (params) => request(`/admin/subscribers${toQuery(params)}`);

export const deleteSubscriber = (id) =>
  request(`/admin/subscribers/${encodeURIComponent(id)}`, { method: "DELETE" });

/* ----- registered accounts (every user, admins included) ----- */
export const listUsers = (params) => request(`/admin/users${toQuery(params)}`);

export const createAdminUser = (data) => request("/admin/users/admins", { method: "POST", body: data });

export const setUserRole = (id, role) =>
  request(`/admin/users/${encodeURIComponent(id)}/role`, { method: "PATCH", body: { role } });
