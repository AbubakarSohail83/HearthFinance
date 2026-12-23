# Hearth — Personal Budgeting & Expat Wealth Allocation Web App

A secure, responsive personal finance web application powered by **Supabase (Authentication + PostgreSQL with Row-Level Security)** and tailored for expats managing salaries, residency taxes, daily expenses (with explicit **Food** vs. **Home Misc** separation), remittances, wishlists, grocery trips, and smart bucket allocations.

Defaults to **SGD (Singapore)** with warm editorial Light / Dark themes (zero blue accents) and an optional **Local Demo Sandbox** for offline preview.

---

## 1. Supabase Setup Checklist

Copy `.env.example` to `.env` and fill in your **Project URL** and frontend-safe **Publishable Key** (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`). *(Never place your `sb_secret_...` / `service_role` key in `.env` or client code.)*

### Step A — Run the PostgreSQL Schema + RLS Policies
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste the full contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Verify in **Table Editor** that these 6 tables exist with **RLS enabled**:
   - `profiles`
   - `categories`
   - `expenses`
   - `wishlist_items`
   - `grocery_items`
   - `allocations`

### Step B — Configure Auth Redirect URLs (For Email Confirmation & Password Reset Links)
Because **Confirm email** links are enabled:
1. Open **Supabase Dashboard → Authentication → URL Configuration**.
2. Set **Site URL** to your app URL (for local preview: `http://127.0.0.1:4173` or `http://localhost:5173`; for production, your deployed domain).
3. Under **Redirect URLs**, add:
   - `http://127.0.0.1:4173/**`
   - `http://localhost:5173/**`
   - `http://localhost:4173/**`

### Step C — Run Hearth Locally

#### Option A — With Node.js / Vite (Recommended)
```bash
npm install
npm run dev
```
Open `http://localhost:5173`.

#### Option B — Zero-Install Static Preview (macOS / Linux built-in Ruby)
```bash
ruby -run -e httpd . -p 4173
```
Or via the included sandbox-safe script, then open `http://127.0.0.1:4173`.

---

## 2. Security Architecture

- **Frontend-safe keys only:** `.env` stores `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` only. Never expose `sb_secret_...` / `service_role` keys in client code.
- **Strict Postgres Row-Level Security (RLS):** Every table enforces `auth.uid() = user_id` on `SELECT`, `INSERT`, `UPDATE`, and `DELETE`, preventing cross-user access even directly against the REST API.
- **Database-level validation:** `CHECK` constraints enforce positive expense amounts, valid hex colors, valid enums (`priority`, `status`, `framework`, `theme`), and default category delete protection.
- **Email confirmation & recovery:** Sign-up sends a verification link with resend support; password reset emails route cleanly into an in-app password update screen (`PASSWORD_RECOVERY`).

---

## 3. Key Files

| Path | Purpose |
| --- | --- |
| `supabase/schema.sql` | Idempotent Postgres schema, RLS policies, indexes & auto-seeding sign-up trigger |
| `.env` / `.env.example` | Frontend-safe Supabase URL & publishable key |
| `src/config/supabaseConfig.js` | Loads Supabase credentials from `.env` (Vite) or fallback config |
| `src/services/supabaseClient.js` | Singleton `@supabase/supabase-js` client loader |
| `src/services/authService.js` | Supabase Auth (Sign-Up + email confirmation + resend + Login + Password Recovery) & Local Demo sandbox |
| `src/services/dataService.js` | User-scoped Postgres CRUD for all 6 tables + Local Demo fallback |
| `src/utils/taxEngine.js` | 10-country + Custom expat tax estimator (defaults to Singapore `SG` / `SGD`) |
| `src/utils/allocatorEngine.js` | Dave Ramsey Baby Steps / Zero-Based, 50/30/20, and Aggressive Saver engine |
