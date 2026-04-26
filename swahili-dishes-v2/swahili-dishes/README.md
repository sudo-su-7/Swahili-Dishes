npm# 🌊 Swahili Dishes — Production-Ready Fullstack Platform

A fully-featured Swahili coastal food ordering platform with **5 dynamic themes**, real-time order tracking, M-Pesa (Daraja API) payments, loyalty programme, admin dashboard, and a hardened Node.js/Express/MongoDB backend.

---

## 📦 Project Structure

```
swahili-dishes/
├── public/                 # Frontend (static SPA pages)
│   ├── index.html          # Landing page + theme switcher
│   ├── menu.html           # Full menu with search & filters
│   ├── checkout.html       # Checkout + M-Pesa STK push flow
│   ├── orders.html         # Order history + live tracking
│   ├── profile.html        # User profile, loyalty, addresses
│   ├── admin.html          # Admin dashboard (orders, menu, users, promos, audit)
│   └── css/
│       └── theme.css       # 5 complete design token themes
├── src/
│   ├── config/             # database.js, redis.js
│   ├── controllers/        # auth, menu, order, payment, review, promo
│   ├── middleware/         # auth (JWT+RBAC), security, validate, errorHandler
│   ├── models/             # User, MenuItem, Order, Review, PromoCode
│   ├── routes/             # All API routes (v1)
│   ├── services/           # auth, email, loyalty, mpesa, upload
│   ├── utils/              # logger, apiResponse
│   └── server.js           # Express app + cron jobs + graceful shutdown
├── scripts/
│   ├── seed.js             # Database seeder with Swahili menu
│   ├── migrate.js          # Migration runner
│   └── mongo-init.js       # Docker MongoDB init
├── tests/
│   ├── unit/               # 43 passing unit tests
│   └── integration/        # Validation layer integration tests
├── nginx/
│   └── nginx.conf          # Production reverse proxy config
├── Dockerfile              # Multi-stage, non-root production image
├── docker-compose.yml      # Full stack: App + MongoDB + Redis + Nginx
└── .env.example            # All environment variables documented
```

---

## 🚀 Quick Start

### 1. Clone & Configure

```bash
git clone <your-repo>
cd swahili-dishes
cp .env.example .env
# Edit .env — fill in MONGODB_URI, JWT_SECRET, SMTP credentials, etc.
```

### 2. Install & Seed

```bash
npm install
npm run seed      # Seeds 12 menu items + admin + test customer
```

### 3. Run (Development)

```bash
npm run dev       # Starts with nodemon on port 5000
```

Open `http://localhost:5000`

**Test credentials:**
- Admin: `admin@swahilidishes.co.ke` / `Admin@123!`
- Customer: `customer@test.com` / `Customer@123!`

---

## 🐳 Docker (Production)

```bash
# Build and start the full stack
docker-compose up -d

# Run migrations
docker exec swahili_dishes_app node scripts/migrate.js

# Seed the database
docker exec swahili_dishes_app node scripts/seed.js
```

---

## 🌐 Frontend Pages

| Page | URL | Description |
|---|---|---|
| Landing | `/` | Hero, featured menu, loyalty teaser, theme switcher |
| Menu | `/menu.html` | Full searchable/filterable menu with sidebar |
| Checkout | `/checkout.html` | M-Pesa STK push, loyalty redemption, promo codes |
| Orders | `/orders.html` | Order history, live status tracker, reorder |
| Profile | `/profile.html` | Loyalty dashboard, addresses, preferences, security |
| Admin | `/admin.html` | Dashboard, orders, menu management, promos, audit |

---

## 🎨 5 Design Themes

Switch themes live via the 🎨 button (bottom-right) or `data-theme` on `<html>`:

| Theme | Data Attribute | Palette | Font |
|---|---|---|---|
| Modern Coastal | `modern-coastal` | Terracotta + Deep Teal + Ivory | Playfair Display + DM Sans |
| Swahili Sands | `swahili-sands` | Mango + Driftwood + Parchment | Cinzel + Lora |
| Sultan's Feast | `sultans-feast` | Crimson + Indigo + Gold | Syne + DM Sans |
| Midnight Munch | `midnight-munch` | Electric Teal + Hot Coral + Charcoal | Josefin Sans + DM Sans |
| Spice Route | `spice-route` | Forest Green + Saffron + Mint | Playfair Display + DM Sans |

---

## 🔌 API Reference

All endpoints are prefixed `/api/v1`. Authenticated routes require `Authorization: Bearer <token>` or `accessToken` cookie.

### Auth
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Register new user |
| POST | `/auth/login` | Public | Login → returns JWT tokens |
| POST | `/auth/logout` | 🔐 | Revoke tokens |
| POST | `/auth/refresh` | Public | Refresh access token |
| GET | `/auth/verify-email/:token` | Public | Verify email |
| POST | `/auth/forgot-password` | Public | Send reset email |
| PATCH | `/auth/reset-password/:token` | Public | Reset password |
| GET | `/auth/me` | 🔐 | Get current user |
| PATCH | `/auth/change-password` | 🔐 | Change password |

### Menu
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/menu` | Public | Paginated, filtered menu |
| GET | `/menu/featured` | Public | Featured items |
| GET | `/menu/flash-sales` | Public | Active flash sales |
| GET | `/menu/categories` | Public | Category breakdown |
| GET | `/menu/:id` | Public | Single item by ID or slug |
| POST | `/menu` | 🔐 Admin | Create item |
| PATCH | `/menu/:id` | 🔐 Admin | Update item |
| DELETE | `/menu/:id` | 🔐 Admin | Soft-delete (hides) |

### Orders
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/orders` | 🔐 | Place order (with MongoDB transaction) |
| GET | `/orders` | 🔐 | List orders (own / all for staff) |
| GET | `/orders/:id` | 🔐 | Get order detail |
| PATCH | `/orders/:id/status` | 🔐 Staff | Update order status (validated transitions) |
| POST | `/orders/:id/rate` | 🔐 | Rate a delivered order |

### Payments (M-Pesa)
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/payments/mpesa/initiate` | 🔐 | Trigger STK push |
| POST | `/payments/mpesa/callback` | Public | Safaricom webhook |
| GET | `/payments/mpesa/status/:id` | 🔐 | Query payment status |

### Other
| Prefix | Description |
|---|---|
| `/reviews` | Menu item reviews (verified purchases only) |
| `/promos` | Promo code CRUD + validation |
| `/uploads` | Cloudinary image uploads |
| `/users/me/*` | Profile, addresses, loyalty |
| `/admin/*` | Dashboard stats, audit log, user management |
| `/health` | Service health check |

---

## 🔒 Security Features

- **Helmet.js** — 15 security headers including CSP with nonces
- **JWT** (15min access) + **HTTP-only refresh cookies** (7 days)
- **RBAC** — 5 roles: customer, staff, manager, admin, superadmin
- **Account lockout** — 5 failed logins → 15-min lock
- **Rate limiting** — global API, strict auth, per-order via express-rate-limit
- **NoSQL injection** prevention via express-mongo-sanitize
- **XSS** sanitisation via xss-clean
- **HPP** — HTTP parameter pollution guard
- **MongoDB transactions** — atomic order creation + loyalty point award
- **Immutable audit trail** on all orders and CMS mutations
- **Time-limited password reset tokens** (10 min, SHA-256 hashed in DB)
- **CORS** whitelist with credentials
- **Request IDs** for distributed tracing
- **Graceful shutdown** — drains connections before process exit
- **Nginx** — TLS 1.3, HSTS, per-route rate limiting, gzip

---

## 💚 Loyalty System — Pwani Points™

| Tier | Requirement | Rate |
|---|---|---|
| 🐚 Shell | 0+ pts | 1 pt / KES 10 |
| 🦀 Coral | 500+ total pts | 2 pts / KES 10 |
| 🦞 Sultan | 2000+ total pts | 3 pts / KES 10 |

- **Redemption**: 1 pt = KES 0.50 (configurable)
- **Expiry**: 365 days from last order (30-day + 7-day email warnings via cron)
- **Referrals**: 50 pts bonus (max 20 referrals/month, fraud-capped)
- **Streaks**: tracked for gamification

---

## 🧪 Testing

```bash
npm test              # All tests with coverage
npm run test:unit     # Unit tests only (43 tests)
```

---

## 📋 Environment Variables

See `.env.example` for the full list. Critical ones:

```env
NODE_ENV=production
JWT_SECRET=<64-char random hex>
JWT_REFRESH_SECRET=<64-char random hex>
MONGODB_URI=mongodb://...
REDIS_URL=redis://...
CLOUDINARY_CLOUD_NAME=...
SMTP_HOST=smtp.gmail.com
MPESA_CONSUMER_KEY=...
MPESA_PASSKEY=...
MPESA_CALLBACK_URL=https://yourdomain.co.ke/api/v1/payments/mpesa/callback
```

---

## 📦 Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20 LTS |
| Framework | Express 4 |
| Database | MongoDB 7 + Mongoose |
| Cache / Sessions | Redis 7 |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| Payments | Safaricom Daraja API (M-Pesa) |
| Images | Cloudinary + Multer |
| Email | Nodemailer (SMTP) |
| Security | Helmet, express-rate-limit, xss-clean, mongo-sanitize, hpp |
| Validation | Joi |
| Logging | Winston + daily-rotate-file |
| Scheduling | node-cron (EAT timezone) |
| Reverse Proxy | Nginx 1.25 |
| Containerisation | Docker + Docker Compose |
| Testing | Jest + Supertest |

---

*Built for Nairobi. Powered by the coast. 🌊*
