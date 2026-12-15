# AUREN Store

Furniture storefront + admin panel (React + Vite) with a small Node/Express API
that saves everything in JSON files. Products, users, orders, contact messages
and newsletter subscribers all live in `data/` as plain `.json` files, so you can
open them in VS Code and see exactly what the site saved.

---

## 1. Run it

Two commands. That is the whole setup.

```bash
npm install     # once, after you extract the folder
npm run dev     # every time you want to work
```

Then open **http://localhost:5173**.

`npm run dev` starts the site **and** the API together on that one address: the
Express app (`server/app.js`) is mounted inside the Vite dev server, so
`/api/v1/...` answers immediately. No second terminal, nothing else to start.
`Ctrl+C` stops everything.

| what     | where                          |
|----------|--------------------------------|
| The site | http://localhost:5173          |
| The API  | http://localhost:5173/api/v1   |

If port 5173 is busy, Vite moves to 5174 and prints the address it used.

### Create the first admin (one time, in the terminal)

```bash
npm run create-admin
```

```
Admin email [admin@gmail.com]:        <- press Enter to accept the store's address
Admin name: Amr Amer
Admin password (typing is hidden):    <- nothing appears on screen
Type the same password again:
```

Then log in on `/login` with that email and open **http://localhost:5173/admin**.

- There is **no default password** and no admin account in the project: the
  first admin exists only after you run this command.
- The password is typed **hidden** and asked twice. It is saved as a scrypt
  hash in `data/users.json`, never as text, and it is never printed.
- `--password "..."` is not supported on purpose (it would land in the shell
  history). For scripts, feed the password through stdin instead:

```bash
printf '%s\n' "$ADMIN_PASSWORD" | npm run create-admin -- --password-stdin
```

### If it does not start

`npm run dev` checks the two things that actually stop it and prints the fix:

| what you see | what to do |
|---|---|
| `Node.js 18.x is too old for this project` | install Node 22 LTS from https://nodejs.org, close the terminal, run `npm install` again |
| `The packages are not installed yet` | run `npm install` inside the project folder |
| `npm.ps1 cannot be loaded because running scripts is disabled` (PowerShell) | use Command Prompt, or run `npm.cmd run dev` |
| `Port 5173 is in use` | nothing, Vite uses 5174 and prints it |

### Production build (one server, one port)

```bash
npm run build
npm start          # http://localhost:4000 serves the site + the API
```

### API only, without the site

```bash
npm run server     # http://localhost:4000/api/v1
```

### Tests

```bash
npm run test:api
```

```bash
npm test           # both suites below
```

`npm run test:api` — 137 checks: register, login, password reset, admin product
add/edit/delete, orders and stock, dashboard stats, the user list, creating a
second admin, promotion/demotion rules, cart + theme/language persistence,
messages, newsletter, permissions, and a restart check. It runs on its own port
with a temporary data folder and a **randomly generated** admin password, so
**your `data/` files are never touched** and no working password exists in the
repository.

`npm run test:storage` — reads the source and fails if anything other than
`currentUser` is written to localStorage (or if sessionStorage is used at all).

---

## 2. Folder structure

```
auren/
├── data/                    <-- THE DATABASE (plain JSON, safe to read)
│   ├── products.json          every product the shop sells
│   ├── users.json             every account, customers AND admins (passwords are hashed)
│   ├── orders.json            every order
│   ├── messages.json          "Contact us" messages
│   ├── subscribers.json       newsletter emails
│   ├── carts.json             saved carts (per account, or per guest cookie)
│   └── preferences.json       saved theme + language (per account, or per guest cookie)
│
├── server/                  <-- the backend (Node + Express)
│   ├── index.js               starts the server, serves dist/ in production
│   ├── app.js                 the Express app itself (routes, no port)
│   ├── config.js              port, data folder, categories, secret
│   ├── middleware.js          who is asking: guest / user / admin
│   ├── lib/
│   │   ├── jsonFile.js        read/write JSON safely (one change at a time)
│   │   ├── auth.js            password hashing + login tokens
│   │   ├── validate.js        email / name / password / phone rules
│   │   ├── products.js        product validation + stock helpers
│   │   ├── paging.js          search + pagination for the admin lists
│   │   ├── errors.js          errors with a status code
│   │   └── asyncHandler.js    passes async errors to the error handler
│   └── routes/
│       ├── auth.routes.js     register, login, avatar, forgot password
│       ├── products.routes.js public product list / one product
│       ├── orders.routes.js   create an order (stock + total on the server)
│       ├── public.routes.js   contact form + newsletter
│       ├── admin.routes.js    everything behind /admin
│       └── ai.routes.js       the AI shopping assistant
│
├── scripts/
│   ├── create-admin.js        makes an admin account
│   ├── vite-api-plugin.js     mounts the API inside the Vite dev server
│   ├── preflight.js           checks Node + npm install before `npm run dev`
│   └── api-test.js            the test suite (npm run test:api)
│
├── src/                     <-- the React app
│   ├── services/              api.js (all requests), adminApi.js, authStorage.js
│   ├── pages/                 storefront pages
│   ├── admin/                 the admin panel (pages, layout, charts)
│   ├── components/            navbar, footer, product cards, 3D viewer, AI drawer
│   ├── context/               auth, cart, language/theme
│   ├── hooks/                 useProducts, useProduct, ...
│   ├── i18n/                  Arabic + English texts
│   ├── styles/                auren.css (design system) + admin.css
│   └── utils/                 validators, price formatting
│
├── public/                  images + .glb 3D models
├── index.html
├── vite.config.js           Vite + the API plugin (dev on one port)
└── package.json
```

What changed in this version: the old in-memory fake data files
(`mockData.js`, `mockStore.js`, `adminMock.js`) are gone. There is one source of
truth now: the `data/*.json` files behind the API.

What changed in this one: the admin panel has a **Users** page that lists every
registered account (admins included, with the role on each row) and lets an
admin create another admin; the first admin is made from the terminal with
`npm run create-admin` (email pre-filled with `admin@gmail.com`, hidden
password); and the browser keeps exactly one localStorage item (`currentUser`)
while the cart and theme/language live in `data/*.json`.

What changed before that: `npm run dev` alone now runs the site **and** the API
on one port (the old `dev:all` script and the two-terminal setup are gone), and
it checks your Node version and `node_modules` before starting so a missing step
prints the fix instead of a cryptic error. The 3D viewers also fall back to the
product photo when the browser has WebGL turned off (hardware acceleration
disabled, old driver) instead of leaving a blank page.

---

## 3. The two flows you asked for

### A. Registration is saved in `data/users.json`

```
LoginPage (register form)
  -> api.registerUserApi()          src/services/api.js
  -> POST /api/v1/auth/register     server/routes/auth.routes.js
  -> password hashed (scrypt)
  -> data/users.json   (new record with id usr-1, usr-2, ...)
```

Open `data/users.json` after registering and you will see the new account.
The password is stored as `scrypt$<salt>$<hash>`, never as plain text.

### B. Admin add/edit is saved in `data/products.json`, and the shop reads it

```
Admin -> Products -> Add / Edit
  -> adminApi.createProduct() / updateProduct()
  -> POST /api/v1/admin/products   or   PUT /api/v1/admin/products/:id
  -> data/products.json  (saved)
  -> the storefront calls GET /api/v1/products, which reads the same file
```

So a product you add or edit in the admin panel appears in the shop right away
(refresh the page). Deleting a product removes it from the file and from the shop.

Every product edit also refreshes `updatedAt`, and changing the main image
replaces the first item of the `images` gallery so the product page never shows
the old picture.

### C. 3D models: GLB, GLTF or FBX

The admin field is optional and takes a **path or a link**, not a file upload:

```
/models/nord-sofa.glb          <- a file inside public/models/
/models/nord-sofa.fbx          <- same folder, FBX this time
https://example.com/chair.glb  <- a full link
```

The product's "3D View" button opens the model in `Product3DViewport.jsx`,
which picks the loader from the file extension:

| extension | loader |
|-----------|--------|
| `.glb`, `.gltf` | `GLTFLoader` (meshopt + KTX2 supported) |
| `.fbx` | `FBXLoader` |

Both formats get the same treatment afterwards: centred, scaled to fit,
base on the ground, shadows, orbit + zoom, and the fabric colour swatches.

FBX notes (worth knowing before you blame the site):

- **Textures.** An FBX remembers the texture paths from the computer it was
exported on (`C:\Users\...\fabric.jpg`, `/Users/.../fabric.jpg`). A browser
cannot open those, so this project looks for the image **next to the .fbx
file**: copy `fabric.jpg` into `public/models/` and it loads. A texture that
sits in a sub-folder next to the model (`public/models/sofa.fbm/fabric.jpg`)
also works. Textures embedded in the FBX work as they are.
- **A missing texture** no longer paints the piece black: the mesh falls back to
a neutral tone and the browser console names the file it could not find.
- **Units and up-axis** are handled automatically (an FBX exported in
centimetres or with Z-up is rotated and resized to fit the viewer).
- **Not supported:** animations are ignored (the viewer shows a still model),
and a Draco-compressed GLB will not open (no Draco decoder is wired up) -
export it without Draco, or as an FBX.

---

## 4. API endpoints

Public (no login):

| method | path                        | what it does                        |
|--------|-----------------------------|-------------------------------------|
| GET    | /api/v1/products            | list products (`?category=Living`)  |
| GET    | /api/v1/products/:id        | one product (404 if missing)        |
| POST   | /api/v1/auth/register       | create an account                   |
| POST   | /api/v1/auth/login          | log in, returns a token             |
| POST   | /api/v1/auth/forgot-password| send a reset code (printed in the terminal) |
| POST   | /api/v1/auth/verify-reset-code | check the 6-digit code           |
| POST   | /api/v1/auth/reset-password | save the new password               |
| POST   | /api/v1/orders              | place an order (prices + stock on the server) |
| POST   | /api/v1/contact             | contact message                     |
| POST   | /api/v1/newsletter          | newsletter subscribe                |
| POST   | /api/v1/ai/recommend        | AI shopping assistant               |
| GET    | /api/v1/state/cart          | the saved cart (owner from the token or a guest cookie) |
| PUT    | /api/v1/state/cart          | save the cart `{ items: [{ productId, quantity }] }` |
| GET    | /api/v1/state/preferences   | saved theme + language              |
| PUT    | /api/v1/state/preferences   | save `{ theme?, lang? }`            |

Logged in:

| method | path                   | what it does              |
|--------|------------------------|---------------------------|
| PATCH  | /api/v1/auth/avatar    | change the profile photo  |

Admin only (the server checks `role === "admin"` on every call):

| method | path                          |
|--------|-------------------------------|
| GET    | /api/v1/admin/stats           |
| GET    | /api/v1/admin/orders          |
| PATCH  | /api/v1/admin/orders/:id      |
| GET    | /api/v1/admin/products        |
| POST   | /api/v1/admin/products        |
| PUT    | /api/v1/admin/products/:id    |
| DELETE | /api/v1/admin/products/:id    |
| GET    | /api/v1/admin/customers       |
| GET    | /api/v1/admin/users           |
| POST   | /api/v1/admin/users/admins    |
| PATCH  | /api/v1/admin/users/:id/role  |
| GET    | /api/v1/admin/messages        |
| PATCH  | /api/v1/admin/messages/:id    |
| DELETE | /api/v1/admin/messages/:id    |
| GET    | /api/v1/admin/subscribers     |
| DELETE | /api/v1/admin/subscribers/:id |

Errors always come back as `{ "message": "..." }` with a status code
(401 not logged in, 403 not admin, 404 missing, 409 email taken, 422 invalid data).

---

## 5. Settings and secrets

- `server/.env` (optional, copy from `server/.env.example`):
  `PORT`, `JWT_SECRET`, `GROQ_API_KEY`, `GROQ_MODEL`.
  **Never** put these in `VITE_*` variables: everything with `VITE_` ends up in
  the JavaScript file the browser downloads.
- `.env.local` (optional, copy from `.env.example`): only `VITE_API_BASE_URL`,
  which already defaults to `/api/v1`. You do not need it for local work: the
  site calls `/api/v1` and the API is on the same address as the site.
- Without `GROQ_API_KEY` the AI assistant still answers, using a simple search
  over `products.json` instead of the AI model.

---

## 6. What is saved where

`localStorage` holds **one** item and nothing else:

| key | what it is |
|-----|------------|
| `currentUser` | the signed-in account (`id, name, email, role, avatar`) plus its login token |

The cart, the theme and the language are saved on the server, in
`data/carts.json` and `data/preferences.json`. The owner is the signed-in
account (from the signed token) or a random guest id kept in an **httpOnly**
cookie, so one browser can never read or change another one's cart.
`npm run test:storage` enforces this rule.

## 7. Good to know

- The JSON files are the database. You can edit them by hand **while the server
  is stopped**; if you edit while it runs, the next save from the site wins.
- Deleting `data/users.json` deletes every account, including the admin.
- Passwords are hashed with `scrypt` (built into Node) and login tokens are
  signed with `JWT_SECRET`.
- Still to add before a real launch: rate limiting on login, sending the reset
  code by email instead of the terminal, HTTPS, and a real database if the shop
  grows (the JSON files are fine for a course project and small shops).
