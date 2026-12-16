/**
 * =========================================================
 * scripts/api-test.js
 * اختبار شامل للباك إند من غير ما يلمس بياناتك الحقيقية.
 *
 *   npm run test:api
 *
 * The script starts its own server on port 4123 with a temporary data folder,
 * runs every flow (register, login, admin products, orders, stats, messages,
 * newsletter, password reset, concurrency) and prints PASS/FAIL per check.
 * Your data/ folder is never touched.
 * =========================================================
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT_DIR } from "../server/config.js";

const PORT = 4123;
const BASE = `http://localhost:${PORT}/api/v1`;
const DATA_DIR = path.join(os.tmpdir(), `auren-api-test-${Date.now()}`);
const ADMIN_EMAIL = "admin@test.local";
// Random for every run: the repository never contains a working password.
const ADMIN_PASSWORD = `Aa1${crypto.randomBytes(9).toString("hex")}`;
// Used by the password-reset flow below (and after the restart).
const RESET_ADMIN_PASSWORD = `Bb2${crypto.randomBytes(9).toString("hex")}`;

let passed = 0;
const failures = [];

function check(name, ok, extra = "") {
  if (ok) {
    passed += 1;
    return;
  }
  failures.push(`${name}${extra ? ` (${extra})` : ""}`);
  console.log(`FAIL  ${name}${extra ? ` (${extra})` : ""}`);
}

const readData = (name) => JSON.parse(readFileSync(path.join(DATA_DIR, name), "utf8"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(endpoint, { method = "GET", body, token, cookie } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${BASE}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  const rawCookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const setCookie = rawCookies.map((value) => value.split(";")[0]).join("; ");
  return { status: response.status, data, setCookie };
}

function runScript(script, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], {
      cwd: ROOT_DIR,
      env: { ...process.env, ...env },
      stdio: "ignore"
    });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${script} exited with ${code}`))));
  });
}

let serverLog = "";
function startServer() {
  const child = spawn(process.execPath, ["server/index.js"], {
    cwd: ROOT_DIR,
    env: { ...process.env, DATA_DIR, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.stdout.on("data", (chunk) => (serverLog += chunk.toString()));
  child.stderr.on("data", (chunk) => (serverLog += chunk.toString()));
  return child;
}

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) return true;
    } catch {
      /* not up yet */
    }
    await sleep(150);
  }
  return false;
}

async function prepare() {
  rmSync(DATA_DIR, { recursive: true, force: true });
  mkdirSync(DATA_DIR, { recursive: true });
  cpSync(path.join(ROOT_DIR, "data", "products.json"), path.join(DATA_DIR, "products.json"));
  for (const name of ["users", "orders", "messages", "subscribers"]) {
    writeFileSync(path.join(DATA_DIR, `${name}.json`), "[]\n");
  }
  await runScript("scripts/create-admin.js", {
    DATA_DIR,
    ADMIN_EMAIL,
    ADMIN_PASSWORD,
    ADMIN_NAME: "Store Admin"
  });
}

async function run() {
  await prepare();
  let server = startServer();
  if (!(await waitForServer())) throw new Error("the server did not start");

  /* ---------------- public products ---------------- */
  const health = await call("/health");
  check("health answers", health.status === 200 && health.data.ok === true);

  const all = await call("/products");
  check("GET /products returns the 15 seed products", all.status === 200 && all.data.length === 15, `got ${all.data?.length}`);
  const living = await call("/products?category=Living");
  check("category filter works", living.data.length === 6 && living.data.every((p) => p.category === "Living"));
  check("GET /products/:id works", (await call("/products/prod-1")).data.id === "prod-1");
  check("missing product is 404", (await call("/products/prod-999")).status === 404);

  /* ---------------- register + login ---------------- */
  const reg = await call("/auth/register", {
    method: "POST",
    body: { name: "Test Customer", email: "customer@test.local", password: "Passw0rdTest" }
  });
  check("register returns 201 + token", reg.status === 201 && reg.data.token?.split(".").length === 3);
  check("register makes a customer", reg.data.user?.role === "customer");
  const customerToken = reg.data.token;

  const savedCustomer = readData("users.json").find((user) => user.email === "customer@test.local");
  check("user written to users.json", Boolean(savedCustomer));
  check("password stored hashed", savedCustomer?.password?.startsWith("scrypt$") === true);
  check("plain password never stored", !JSON.stringify(readData("users.json")).includes("Passw0rdTest"));

  check(
    "duplicate email rejected",
    (await call("/auth/register", { method: "POST", body: { name: "Test Customer", email: "customer@test.local", password: "Passw0rdTest" } })).status === 409
  );
  check(
    "invalid register rejected",
    (await call("/auth/register", { method: "POST", body: { name: "x", email: "nope", password: "123" } })).status === 422
  );
  check(
    "wrong password is 401",
    (await call("/auth/login", { method: "POST", body: { email: "customer@test.local", password: "WrongPassw0rd" } })).status === 401
  );
  check(
    "login works",
    (await call("/auth/login", { method: "POST", body: { email: "customer@test.local", password: "Passw0rdTest" } })).status === 200
  );

  /* ---------------- admin guard ---------------- */
  check("admin needs a token", (await call("/admin/products")).status === 401);
  check("customer is forbidden", (await call("/admin/products", { token: customerToken })).status === 403);
  check("edited token rejected", (await call("/admin/stats", { token: `${customerToken}x` })).status === 401);

  const adminLogin = await call("/auth/login", { method: "POST", body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  check("create-admin account can log in", adminLogin.status === 200 && adminLogin.data.user?.role === "admin");
  const adminToken = adminLogin.data.token;

  /* ---------------- admin products ---------------- */
  const list = await call("/admin/products?page=1&pageSize=10", { token: adminToken });
  check("admin list is paginated", list.data.total === 15 && list.data.items.length === 10);
  check("admin search works", (await call("/admin/products?q=sofa", { token: adminToken })).data.total === 2);

  const created = await call("/admin/products", {
    method: "POST",
    token: adminToken,
    body: {
      name: "Test Bench",
      nameAr: "بنش تجريبي",
      category: "Bedroom",
      subCategory: "Benches",
      subCategoryAr: "بنش",
      price: 450,
      oldPrice: 600,
      stock: 3,
      image: "/images/products/placeholder.svg",
      description: "Added by the API test.",
      descriptionAr: "تمت إضافته في اختبار الـ API."
    }
  });
  check("create product 201", created.status === 201);
  check("new product id is prod-16", created.data.id === "prod-16", created.data.id);
  check("new product saved in products.json", readData("products.json").some((p) => p.id === "prod-16"));
  check("storefront sees the new product", (await call("/products")).data.some((p) => p.id === "prod-16"));
  check("new product shows in its category", (await call("/products?category=Bedroom")).data.some((p) => p.id === "prod-16"));

  const updated = await call("/admin/products/prod-16", {
    method: "PUT",
    token: adminToken,
    body: {
      name: "Test Bench v2",
      nameAr: "بنش تجريبي ٢",
      category: "Bedroom",
      subCategory: "Benches",
      subCategoryAr: "بنش",
      price: 500,
      stock: 7,
      image: "/images/products/bench-v2.png",
      featured: true
    }
  });
  check("update product 200", updated.status === 200);
  check("price updated", updated.data.price === 500);
  check("cleared oldPrice is removed", updated.data.oldPrice === undefined);
  check("gallery follows the new image", updated.data.images?.[0] === "/images/products/bench-v2.png");
  check("stock + inStock synced", updated.data.stock === 7 && updated.data.inStock === true);
  check("edit written to products.json", readData("products.json").find((p) => p.id === "prod-16").name === "Test Bench v2");
  check("storefront shows the edit", (await call("/products/prod-16")).data.price === 500);
  check(
    "missing fields rejected",
    (await call("/admin/products", { method: "POST", token: adminToken, body: { name: "", category: "Kitchen", price: -5, stock: 1 } })).status === 422
  );
  check(
    "oldPrice must be higher",
    (await call("/admin/products", { method: "POST", token: adminToken, body: { name: "X Y", nameAr: "س ص", category: "Living", subCategory: "Chairs", price: 100, oldPrice: 90, stock: 1 } })).status === 422
  );
  check("delete product 200", (await call("/admin/products/prod-16", { method: "DELETE", token: adminToken })).status === 200);
  check("products.json back to 15", readData("products.json").length === 15);
  check("deleted product is 404", (await call("/products/prod-16")).status === 404);

  /* ---------------- orders + stock ---------------- */
  const stockBefore = readData("products.json").find((p) => p.id === "prod-2").stock;
  const order = await call("/orders", {
    method: "POST",
    token: customerToken,
    body: {
      items: [
        { productId: "prod-2", quantity: 2, price: 1 },
        { productId: "prod-3", quantity: 1 }
      ],
      shipping: { address: "12 Test Street", city: "Cairo", phone: "+201000000000" },
      paymentMethod: "cod"
    }
  });
  check("create order 201", order.status === 201 && order.data.success === true);

  const savedOrder = readData("orders.json")[0];
  check("order saved in orders.json", savedOrder?.id === order.data.orderId);
  check("client price ignored", savedOrder.items[0].price === 2290, `got ${savedOrder.items[0].price}`);
  check("total calculated on the server", savedOrder.total === 2290 * 2 + 640, `got ${savedOrder.total}`);
  check("order linked to the account", savedOrder.customer.email === "customer@test.local");
  check("stock lowered in products.json", readData("products.json").find((p) => p.id === "prod-2").stock === stockBefore - 2);
  check(
    "order above stock rejected",
    (await call("/orders", { method: "POST", body: { items: [{ productId: "prod-2", quantity: 99 }], shipping: { address: "a", city: "b", phone: "+201000000000" } } })).status === 422
  );
  check(
    "empty cart rejected",
    (await call("/orders", { method: "POST", body: { items: [], shipping: { address: "a", city: "b", phone: "+201000000000" } } })).status === 422
  );
  check(
    "bad phone rejected",
    (await call("/orders", { method: "POST", body: { items: [{ productId: "prod-2", quantity: 1 }], shipping: { address: "a", city: "b", phone: "12" } } })).status === 422
  );

  const delivered = await call(`/admin/orders/${order.data.orderId}`, { method: "PATCH", token: adminToken, body: { status: "delivered" } });
  check("order status updates", delivered.status === 200 && delivered.data.paymentStatus === "paid");
  check(
    "invalid order status rejected",
    (await call(`/admin/orders/${order.data.orderId}`, { method: "PATCH", token: adminToken, body: { status: "flying" } })).status === 422
  );

  /* ---------------- stats ---------------- */
  const stats = await call("/admin/stats", { token: adminToken });
  check("stats revenue matches the order", stats.data.revenue.value === savedOrder.total);
  check("stats orders count", stats.data.orders.value === 1);
  check("stats customers count", stats.data.customers.value === 1);
  check("stats products count", stats.data.products.value === 15);
  check("stats has 30 days", stats.data.salesByDay.length === 30);
  check("stats top products", stats.data.topProducts.length === 2);
  check("stats status buckets", stats.data.ordersByStatus.delivered === 1);

  const customers = await call("/admin/customers", { token: adminToken });
  check("customers list has the account", customers.data.total === 1);
  check("customer spend tracked", customers.data.items[0].totalSpent === savedOrder.total);
  check("customer city from the order", customers.data.items[0].city === "Cairo");

  /* ---------------- messages + newsletter ---------------- */
  const contact = await call("/contact", {
    method: "POST",
    body: { name: "Test Person", email: "writer@test.local", subject: "Hello", message: "Do you deliver to Giza?" }
  });
  check("contact form 201", contact.status === 201);
  check("message saved", readData("messages.json").length === 1);
  const messages = await call("/admin/messages?status=unread", { token: adminToken });
  check("admin sees one unread message", messages.data.unread === 1);
  check(
    "message marked read",
    (await call(`/admin/messages/${messages.data.items[0].id}`, { method: "PATCH", token: adminToken, body: { read: true } })).data.read === true
  );
  check("message deleted", (await call(`/admin/messages/${messages.data.items[0].id}`, { method: "DELETE", token: adminToken })).status === 200);

  const news1 = await call("/newsletter", { method: "POST", body: { email: "news@test.local" } });
  const news2 = await call("/newsletter", { method: "POST", body: { email: "news@test.local" } });
  check("newsletter 201", news1.status === 201);
  check("subscribing twice is friendly", news2.data.alreadySubscribed === true);
  check("subscriber stored once", readData("subscribers.json").length === 1);
  const subs = await call("/admin/subscribers", { token: adminToken });
  check("admin lists the subscriber", subs.data.total === 1);
  check("subscriber deleted", (await call(`/admin/subscribers/${subs.data.items[0].id}`, { method: "DELETE", token: adminToken })).status === 200);

  /* ---------------- avatar ---------------- */
  const tinyPng =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  check("avatar saved", (await call("/auth/avatar", { method: "PATCH", token: customerToken, body: { avatar: tinyPng } })).status === 200);
  check("avatar written to users.json", readData("users.json").find((u) => u.email === "customer@test.local").avatar === tinyPng);
  check(
    "avatar rejects a plain URL",
    (await call("/auth/avatar", { method: "PATCH", token: customerToken, body: { avatar: "http://evil.test/x.png" } })).status === 422
  );

  /* ---------------- ai assistant ---------------- */
  const ai = await call("/ai/recommend", { method: "POST", body: { query: "sofa", room: "Living", maxBudget: 2000, lang: "en" } });
  check("ai answers", ai.status === 200 && typeof ai.data.reply === "string");
  check("ai recommends real products", ai.data.recommendations.length > 0);
  check("ai respects the budget", ai.data.recommendations.every((p) => p.price <= 2000));
  check("ai respects the room", ai.data.recommendations.every((p) => p.category === "Living"));
  const aiEmpty = await call("/ai/recommend", { method: "POST", body: { room: "Lighting", maxBudget: 10, lang: "ar" } });
  check("ai handles no match", aiEmpty.data.recommendations.length === 0 && aiEmpty.data.reply.length > 0);

  /* ---------------- password reset ---------------- */
  await call("/auth/forgot-password", { method: "POST", body: { email: ADMIN_EMAIL } });
  await sleep(200);
  const code = serverLog.match(/reset code for admin@test\.local: (\d{6})/)?.[1];
  check("reset code printed in the server log", Boolean(code));
  check(
    "unknown email still answers 200",
    (await call("/auth/forgot-password", { method: "POST", body: { email: "nobody@test.local" } })).status === 200
  );
  check(
    "wrong code rejected",
    (await call("/auth/verify-reset-code", { method: "POST", body: { email: ADMIN_EMAIL, code: code === "000000" ? "111111" : "000000" } })).status === 400
  );
  const verified = await call("/auth/verify-reset-code", { method: "POST", body: { email: ADMIN_EMAIL, code } });
  check("correct code gives a reset token", verified.status === 200 && typeof verified.data.resetToken === "string");
  check(
    "fake reset token rejected",
    (await call("/auth/reset-password", { method: "POST", body: { email: ADMIN_EMAIL, resetToken: "a.b.c", newPassword: RESET_ADMIN_PASSWORD } })).status === 400
  );
  check(
    "password reset works",
    (await call("/auth/reset-password", { method: "POST", body: { email: ADMIN_EMAIL, resetToken: verified.data.resetToken, newPassword: RESET_ADMIN_PASSWORD } })).status === 200
  );
  check(
    "old password no longer works",
    (await call("/auth/login", { method: "POST", body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } })).status === 401
  );
  check(
    "new password works",
    (await call("/auth/login", { method: "POST", body: { email: ADMIN_EMAIL, password: RESET_ADMIN_PASSWORD } })).status === 200
  );


  /* ---------------- registered users + admins ---------------- */
  const usersGuardAnon = await call("/admin/users");
  check("user list needs a token", usersGuardAnon.status === 401);
  const usersGuardCustomer = await call("/admin/users", { token: customerToken });
  check("user list is admin only", usersGuardCustomer.status === 403);
  check("customer cannot create an admin", (await call("/admin/users/admins", {
    method: "POST",
    token: customerToken,
    body: { name: "Sneaky Admin", email: "sneaky@test.local", password: "SneakyPassw0rd1" }
  })).status === 403);
  check("customer cannot change a role", (await call("/admin/users/usr-1/role", {
    method: "PATCH",
    token: customerToken,
    body: { role: "admin" }
  })).status === 403);

  const userList = await call("/admin/users", { token: adminToken });
  check("admin lists every account", userList.status === 200 && userList.data.total === 2, `got ${userList.data?.total}`);
  check("user list counts admins and customers", userList.data.counts.admins === 1 && userList.data.counts.customers === 1);
  check("admins are marked in the list", userList.data.items.find((u) => u.email === ADMIN_EMAIL)?.role === "admin");
  check("admins are listed first", userList.data.items[0].role === "admin");
  check("customer is marked as customer", userList.data.items.find((u) => u.email === "customer@test.local")?.role === "customer");
  check("user list never carries a password", !JSON.stringify(userList.data).toLowerCase().includes("password") && !JSON.stringify(userList.data).includes("scrypt"));
  check(
    "role filter works",
    (await call("/admin/users?role=admin", { token: adminToken })).data.total === 1
  );
  check(
    "user search works",
    (await call("/admin/users?q=customer@test.local", { token: adminToken })).data.total === 1
  );

  const newAdmin = await call("/admin/users/admins", {
    method: "POST",
    token: adminToken,
    body: { name: "Second Admin", email: "second.admin@test.local", password: "Sec0ndAdminPass" }
  });
  check("admin can create another admin", newAdmin.status === 201 && newAdmin.data.user?.role === "admin");
  check("created admin response has no password", !JSON.stringify(newAdmin.data).toLowerCase().includes("password"));
  const secondSaved = readData("users.json").find((u) => u.email === "second.admin@test.local");
  check("new admin saved with a hashed password", secondSaved?.role === "admin" && secondSaved?.password?.startsWith("scrypt$"));
  check("new admin password never stored in plain text", !JSON.stringify(readData("users.json")).includes("Sec0ndAdminPass"));
  check(
    "new admin can log in",
    (await call("/auth/login", { method: "POST", body: { email: "second.admin@test.local", password: "Sec0ndAdminPass" } })).status === 200
  );
  const secondToken = (await call("/auth/login", { method: "POST", body: { email: "second.admin@test.local", password: "Sec0ndAdminPass" } })).data.token;
  check("new admin can open the admin API", (await call("/admin/stats", { token: secondToken })).status === 200);
  check(
    "duplicate admin email rejected",
    (await call("/admin/users/admins", { method: "POST", token: adminToken, body: { name: "Copy Cat", email: "second.admin@test.local", password: "Sec0ndAdminPass" } })).status === 409
  );
  check(
    "weak admin password rejected",
    (await call("/admin/users/admins", { method: "POST", token: adminToken, body: { name: "Weak Pass", email: "weak@test.local", password: "abc" } })).status === 422
  );
  check(
    "bad admin email rejected",
    (await call("/admin/users/admins", { method: "POST", token: adminToken, body: { name: "No Mail", email: "nope", password: "Sec0ndAdminPass" } })).status === 422
  );
  check(
    "unknown role rejected",
    (await call(`/admin/users/${secondSaved.id}/role`, { method: "PATCH", token: adminToken, body: { role: "owner" } })).status === 422
  );

  const promoted = await call("/admin/users/usr-2/role", { method: "PATCH", token: adminToken, body: { role: "admin" } });
  check("an existing customer can be promoted", promoted.status === 200 && promoted.data.role === "admin");
  check("promoted account is admin in users.json", readData("users.json").find((u) => u.email === "customer@test.local").role === "admin");
  check("promoted account can open the admin API", (await call("/admin/stats", { token: customerToken })).status === 200);
  check(
    "an admin cannot change their own role",
    (await call(`/admin/users/${secondSaved.id}/role`, { method: "PATCH", token: secondToken, body: { role: "customer" } })).status === 409
  );
  const demoted = await call("/admin/users/usr-2/role", { method: "PATCH", token: adminToken, body: { role: "customer" } });
  check("an admin can be demoted again", demoted.status === 200 && demoted.data.role === "customer");
  check("demoted account loses admin access", (await call("/admin/stats", { token: customerToken })).status === 403);

  /* ---------------- server-side cart + preferences ---------------- */
  const guest1 = await call("/state/cart");
  check("guest cart starts empty", guest1.status === 200 && guest1.data.items.length === 0);
  check("guest gets an owner cookie", Boolean(guest1.setCookie));
  const guestCookie = guest1.setCookie;

  const putCart = await call("/state/cart", {
    method: "PUT",
    cookie: guestCookie,
    body: { items: [{ productId: "prod-2", quantity: 2, price: 1 }, { productId: "prod-404", quantity: 5 }] }
  });
  check("cart saves known products", putCart.status === 200 && putCart.data.items.length === 1);
  check("cart ignores a client price", putCart.data.items[0].price === 2290, `got ${putCart.data.items[0]?.price}`);
  check("cart drops unknown products", !putCart.data.items.some((item) => item.productId === "prod-404"));
  check(
    "cart quantity is clamped",
    (await call("/state/cart", { method: "PUT", cookie: guestCookie, body: { items: [{ productId: "prod-3", quantity: 5000 }] } })).data.items[0].quantity === 99
  );
  check(
    "cart rejects a non-list body",
    (await call("/state/cart", { method: "PUT", cookie: guestCookie, body: { items: "nope" } })).status === 422
  );
  await call("/state/cart", { method: "PUT", cookie: guestCookie, body: { items: [{ productId: "prod-2", quantity: 2 }] } });
  const otherGuest = await call("/state/cart");
  check("a different guest sees a different cart", otherGuest.data.items.length === 0);
  check(
    "a signed-in account keeps its own cart",
    (await call("/state/cart", { token: customerToken })).data.items.length === 0
  );
  await call("/state/cart", { method: "PUT", token: customerToken, body: { items: [{ productId: "prod-4", quantity: 1 }] } });
  check(
    "account cart does not leak to guests",
    (await call("/state/cart", { cookie: guestCookie })).data.items[0].productId === "prod-2"
  );
  check("cart is stored in carts.json", readData("carts.json").some((row) => row.items.some((item) => item.productId === "prod-4")));

  const prefs = await call("/state/preferences", { cookie: guestCookie });
  check("preferences start at the defaults", prefs.data.theme === "dark" && prefs.data.lang === "en");
  const savedPrefs = await call("/state/preferences", { method: "PUT", cookie: guestCookie, body: { theme: "light", lang: "ar" } });
  check("preferences save", savedPrefs.data.theme === "light" && savedPrefs.data.lang === "ar");
  check(
    "preferences come back",
    (await call("/state/preferences", { cookie: guestCookie })).data.lang === "ar"
  );
  check(
    "an invalid theme is rejected",
    (await call("/state/preferences", { method: "PUT", cookie: guestCookie, body: { theme: "neon" } })).status === 422
  );
  check("preferences are stored in preferences.json", readData("preferences.json").length > 0);

  /* ---------------- concurrency + restart ---------------- */
  const registrations = await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      call("/auth/register", {
        method: "POST",
        body: { name: `Tester ${"abcdefghij"[index]}`, email: `user${index + 1}@test.local`, password: "Passw0rdTest" }
      })
    )
  );
  check("10 parallel registrations succeed", registrations.every((result) => result.status === 201));
  const users = readData("users.json");
  check("every parallel registration is saved", users.length === 13, `got ${users.length}`); // 2 admins + 1 customer + 10
  check("user ids are unique", new Set(users.map((user) => user.id)).size === users.length);

  server.kill("SIGTERM");
  await sleep(400);
  server = startServer();
  check("server restarts on the same data", (await waitForServer()) && (await call("/products")).data.length === 15);
  check(
    "accounts survive a restart",
    (await call("/auth/login", { method: "POST", body: { email: "user1@test.local", password: "Passw0rdTest" } })).status === 200
  );
  check(
    "the guest cart survives a restart",
    (await call("/state/cart", { cookie: guestCookie })).data.items[0]?.productId === "prod-2"
  );
  check(
    "the theme/language choice survives a restart",
    (await call("/state/preferences", { cookie: guestCookie })).data.lang === "ar"
  );
  const adminAfterRestart = await call("/auth/login", { method: "POST", body: { email: ADMIN_EMAIL, password: RESET_ADMIN_PASSWORD } });
  check("admin can log in after a restart", adminAfterRestart.status === 200 && adminAfterRestart.data.user.role === "admin");
  check(
    "admin list still marks the admins after a restart",
    (await call("/admin/users", { token: adminAfterRestart.data.token })).data.items[0].role === "admin"
  );

  server.kill("SIGTERM");
  await sleep(300);

  console.log(`\n${passed} checks passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
}

run()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => {
    rmSync(DATA_DIR, { recursive: true, force: true });
  });
