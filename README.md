# ShopZone

ShopZone is a full-stack Indian multi-category online store built with the MERN stack. It is a complete, production-style demo: an editorial storefront, a 100-product catalogue with real photography, server-side INR pricing with GST, guest and signed-in carts, a multi-step checkout with demo payment methods, order tracking, customer accounts and an admin console.

> **Demo storefront.** Payments marked as demo (UPI, card and Cash on Delivery) are simulated and move no real money. Order tracking is simulated too. Stripe test mode can be enabled optionally; it remains clearly labelled as test mode.

## What is in the store

- **Storefront** — editorial homepage with hero, departments, The ShopZone Edit, seven festival campaign cards (Diwali, Pongal, Onam, Eid, Independence Day, Republic Day, Christmas), seasonal rails, featured brands and a newsletter block. Warm sand, royal indigo, burnt copper, pine green and antique gold palette with a WebGL 3D bangle stack (flat SVG fallback), GSAP entrance/scroll reveals, photo parallax and a service ticker; responsive from 360px up; respects reduced motion.
- **Catalogue** — 100 products across 8 departments (Fashion, Electronics, Beauty, Home & Living, Footwear, Accessories, Sports, Lifestyle), each with its own WebP product photos, variants and stock, MRP and selling price in INR (GST-inclusive), GST rate, HSN code, specs and reviews.
- **Shopping** — search with suggestions, category/subcategory/brand/price/rating/stock filters, sorting, quick view, wishlist (guest and account), recently viewed, related products.
- **Cart & checkout** — guest or signed-in cart, server-priced totals with GST breakdown, coupons, standard (₹49, free at ₹999+ after discounts) or express (₹149) delivery, PIN-code serviceability and ETA, address step, payment step (demo UPI, demo card, Cash on Delivery, optional Stripe test mode), review and confirmation. Idempotency keys prevent duplicate orders.
- **Orders** — My Orders with status tabs (all, in progress, delivered, cancelled), progress timeline, GST-inclusive totals, tracking details, self-service cancellation before shipping, reorder, and honest demo/simulated labels.
- **Admin console** — dashboard with revenue, orders and low-stock stats, order management (status transitions, tracking, cancellation, partial/full refunds), product CRUD with variants/specs/images, category CRUD, coupon CRUD, and customer accounts with role/status controls and self-protection.
- **Security** — short-lived access cookie plus rotating refresh cookie stored hashed server-side, reuse detection, bcrypt passwords, zod validation on every input, rate limiting on auth and payment routes, Helmet, CORS allow-list with an `X-Requested-With: shop-zone` requirement on writes, admin-role enforcement on the API.

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 18, Vite 5, TypeScript, Tailwind CSS 3, React Router 6, TanStack Query 5, Zustand, React Hook Form + Zod, Recharts, Three.js + React Three Fiber + Drei, GSAP + ScrollTrigger |
| Backend | Node.js, Express 4, TypeScript, MongoDB + Mongoose 8, Zod, JWT (httpOnly cookies), Helmet, express-rate-limit |
| Optional services | Stripe test mode, Google Identity Services, Cloudinary uploads, SMTP/Resend email |

```
shop-zone/
  backend/                 Express API (deploy to Render or similar)
    src/
      config/              env, database, Stripe, Cloudinary
      controllers/         auth, shop, admin, Stripe webhook
      middleware/          auth, validation, security, upload, errors
      models/              User, Product, Category, Cart, Coupon, Order, Review
      routes/              /api router
      services/            pricing, shipping, cart, orders, auth, admin, email
      seeds/               idempotent seed + catalogue data (catalog.json)
      tests/               Vitest + Supertest suites
  frontend/                React storefront + admin console (deploy to Vercel)
    public/images/
      products/            100 products, 263 WebP photos
      editorial/           editorial and campaign photography (see CREDITS.md)
    src/
      components/          shared UI, header/footer, product cards, carts
      pages/               storefront pages
      pages/admin/         admin console pages
      lib/ hooks/ store/   API client, formatting, India helpers, state
```

## Quick setup

You need Node.js 18.18+ (Node 20 LTS recommended) and a MongoDB replica set. MongoDB Atlas is the simplest option. For local MongoDB, start `mongod` with `--replSet rs0` and run `rs.initiate()` once, because order placement and coupon usage use transactions. A plain standalone `mongod` will not work.

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Fill in `backend/.env`:

| Variable | What to put |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string, including the database name |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two different random strings (16+ characters). Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin sign-in used by the seed. If `ADMIN_PASSWORD` is empty the seed falls back to `ShopZone@Admin123` for local development; always set a real one in production |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Optional, only for Stripe test mode |

Everything else is optional. Without Stripe keys the store offers demo UPI, demo card and Cash on Delivery. Without Google or Cloudinary keys those features show a clear setup message. Without email settings, verification and password-reset links are written to the API log in development and nothing is sent.

```bash
npm run seed                # 8 categories, 100 products, 300 reviews, 4 coupons, demo orders + users
npm run dev                 # API on http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env        # leave VITE_API_URL empty locally
npm run dev                 # storefront on http://localhost:5173
```

### Demo accounts and coupons

Seeded by `npm run seed`:

- **Customer:** `customer@shopzone.in` / `Customer@123` (has saved addresses, orders, wishlist and reviews)
- **Admin:** `admin@shop-zone.dev` / the `ADMIN_PASSWORD` you set in `backend/.env` (or `ShopZone@Admin123` if unset)
- **Coupons:** `WELCOME10` (10% off, up to ₹300), `SAVE500` (₹500 off orders of ₹2,999+), `FESTIVE15` (15% off orders of ₹1,999+, up to ₹1,500, limited to 500 uses), `FIRST100` (₹100 off orders of ₹499+)
- Additional seeded shoppers (`priya.sharma@example.in`, `arjun.reddy@example.in`, …) exist for admin demos and use the same customer password.

The seed is idempotent: categories, products, reviews, coupons and the admin are upserted, and demo orders are inserted only once so admin status changes survive a reseed.

### Scripts

| Where | Command | Does |
| --- | --- | --- |
| backend | `npm run dev` | API with reload |
| backend | `npm run seed` | Upsert catalogue, categories, reviews, coupons, demo users/orders and admin |
| backend | `npm test` | Vitest + Supertest against an in-memory replica set (first run downloads MongoDB) |
| backend | `npm run typecheck` | TypeScript check |
| backend | `npm run build` / `npm start` | Compile to `dist/` and run production server |
| frontend | `npm run dev` | Vite dev server (proxies `/api` to localhost:5000) |
| frontend | `npm run build` | Typecheck + production build |
| frontend | `npm run typecheck` | TypeScript check |

## Payments

- **Demo UPI** — enter a UPI ID; the order is immediately marked paid with a demo reference (`DEMO-UPI-...`). No payment network is contacted.
- **Demo card** — enter card details for validation only; the server stores only the last four digits as a demo reference. No full card number or CVV is stored.
- **Cash on Delivery** — payment stays pending until the order is marked delivered in the admin console, at which point it is recorded as paid.
- **Stripe test mode (optional)** — set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. For local webhooks run `stripe listen --forward-to localhost:5000/api/webhooks/stripe`; in production add a webhook endpoint at `https://<api-host>/api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`. Use card `4242 4242 4242 4242`. The order becomes paid only when the signed webhook arrives; the client never sends prices.

## Google sign-in (optional)

1. In Google Cloud Console create an OAuth client ID for a Web application.
2. Add authorised JavaScript origins: `http://localhost:5173` and your production frontend origin.
3. Put the client ID in `GOOGLE_CLIENT_ID` in `backend/.env` and restart the API.

The frontend reads the client ID from `/api/auth/config`. The server verifies the ID token (signature, audience, verified email) before creating or linking the account.

## Deployment

**MongoDB Atlas.** Create a cluster and database user, allow your host's outbound IPs (or `0.0.0.0/0` on Render), and copy the connection string.

**Backend on Render.** New Web Service from the repo, root directory `backend`, build `npm install && npm run build`, start `npm start`. Set the variables from `backend/.env.example` with `NODE_ENV=production`, `CLIENT_URL=https://<your-vercel-domain>` (exact origin, no trailing slash) and strong secrets. Run the seed once against the Atlas URI (`MONGODB_URI=... npm run seed` from your machine or the Render shell).

**Frontend on Vercel.** Import the repo, root directory `frontend`, framework Vite, build `npm run build`, output `dist`. Set `VITE_API_URL=https://<your-render-service>.onrender.com`. `frontend/vercel.json` rewrites all routes to `index.html`, and the product and editorial photos are served from `frontend/public/images`.

In production the session cookies are `Secure; SameSite=None; HttpOnly`, and cross-origin writes must send `X-Requested-With: shop-zone`. Keep `CLIENT_URL` exact. If your browser blocks third-party cookies, host the frontend and API under one parent domain (for example `www.example.com` and `api.example.com`) and switch the cookie `SameSite` attribute in `backend/src/utils/cookies.ts`.

## API overview

All responses use `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message", "details"? } }`. Money is stored and returned as integer paise (₹1 = 100 paise). Write requests need `X-Requested-With: shop-zone`; routes marked *user* or *admin* require session cookies.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Liveness |
| GET | `/api/home` | public | Homepage payload (featured, trending, deals, bestsellers, new arrivals, under ₹999, categories, brands) |
| GET | `/api/products` | public | List/search/filter/sort/paginate (`q, category, subcategory, brand, minPrice, maxPrice, rating, inStock, sort, page, limit`) |
| GET | `/api/products/facets` | public | Brands, subcategories, price bounds |
| GET | `/api/products/suggest` | public | Search suggestions |
| GET | `/api/products/by-ids` | public | Fetch several products by id |
| GET | `/api/products/:slug` | public | Product detail with related items |
| GET/POST | `/api/products/:slug/reviews` | public / user | List or add reviews |
| GET | `/api/categories` | public | Active categories with live product counts |
| GET | `/api/shipping/serviceability/:pincode` | public | PIN serviceability, COD availability and delivery estimate |
| POST | `/api/cart/price` | public | Price items server-side with optional coupon and shipping method |
| GET/PUT | `/api/cart` | user | Server cart |
| POST | `/api/cart/merge` | user | Merge guest cart after sign-in |
| GET | `/api/wishlist` | user | Wishlist |
| POST | `/api/wishlist/merge`, `/api/wishlist/:id`; DELETE `/api/wishlist/:id` | user | Wishlist updates |
| POST | `/api/checkout/place` | optional | Place order with demo UPI/card or Cash on Delivery (idempotency key supported) |
| POST | `/api/checkout/session` | optional | Create pending order + Stripe Checkout Session |
| POST | `/api/webhooks/stripe` | signature | Verified, idempotent Stripe fulfilment |
| GET | `/api/orders/by-session` | public | Order lookup for the Stripe success page |
| GET | `/api/orders`, `/api/orders/:id` | user | My orders (`page`, `limit`, optional `status`: `active`, `delivered`, `cancelled`) and order detail |
| POST | `/api/orders/:id/cancel` | user / admin | Cancel before shipping; refunds and restocks |
| GET/POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/google`, `/api/auth/refresh`, `/api/auth/logout` | public | Authentication (cookies) |
| GET | `/api/auth/config` | public | Whether Google sign-in is configured |
| GET | `/api/auth/me` | user | Current user and addresses |
| POST | `/api/auth/verify-email`, `/api/auth/resend-verification`, `/api/auth/forgot-password`, `/api/auth/reset-password` | public / user | Email verification and password reset |
| PATCH | `/api/account/profile`; POST `/api/account/password` | user | Profile and password |
| POST/PUT/DELETE | `/api/account/addresses[/:id]` | user | Saved addresses |
| GET | `/api/admin/stats` | admin | Dashboard metrics |
| GET/POST/PUT | `/api/admin/products[/:id]`; DELETE `/api/admin/products/:id` | admin | Product management |
| GET/POST/PUT | `/api/admin/categories[/:id]`; DELETE `/api/admin/categories/:id` | admin | Category management |
| GET/POST/PUT | `/api/admin/coupons[/:id]`; DELETE `/api/admin/coupons/:id` | admin | Coupon management |
| GET/PATCH | `/api/admin/users[/:id]` | admin | Customer list/detail, role and active status |
| GET/PATCH | `/api/admin/orders[/:id]` | admin | Order table, status transitions and tracking |
| POST | `/api/admin/orders/:id/cancel`, `/api/admin/orders/:id/refund` | admin | Cancel or partial/full refund |
| POST | `/api/admin/upload` | admin | Image upload via Cloudinary (multipart `images`) |

## Pricing rules

- All catalogue prices are entered in whole rupees and stored as paise. GST is **included** in the selling price and extracted at each line's rate (0%, 5%, 12%, 18% or 28%; shipping at 18%). Invoices and order summaries show the included GST breakdown.
- Coupons apply to the item subtotal before shipping. Percentage discounts are rounded down to the paise and capped where a maximum is set.
- Standard delivery is ₹49, free when the item subtotal after discounts is ₹999 or more. Express delivery is ₹149. Delivery ETAs are computed from the destination PIN code (metro PINs receive shorter estimates).
- Stock is reserved and coupon usage counted inside a MongoDB transaction when an order is placed; cancelled orders release both.

## Tests

Backend tests cover pricing/GST/coupons, catalogue queries, auth and token rotation, and checkout (demo payments, COD lifecycle, idempotency, cancellation). Run them from `backend` with `npm test`. The storefront was also exercised end to end against a running API for catalogue, cart, coupons, checkout, orders, reviews, admin CRUD and refund paths.

## Photo credits

Product photography lives in `frontend/public/images/products/` (263 WebP images across 100 products). Editorial, campaign and info-page photography lives in `frontend/public/images/editorial/`; sources and licences (Unsplash License, CC BY-SA 4.0, CC0 1.0, CC BY-SA 2.0) are listed in [`frontend/public/images/editorial/CREDITS.md`](frontend/public/images/editorial/CREDITS.md).
