# Hearth — Personal Budgeting & Expat Wealth Allocation Web App

A secure, responsive personal finance web application powered by **Supabase (Authentication + PostgreSQL with Row-Level Security)** and built for expats and professionals managing income, residency taxes, daily expenses (with explicit **Food** vs. **Home Misc** separation), remittances, wishlists, grocery trips, and smart salary allocations.

Defaults to **SGD (Singapore)** with a warm editorial **Light / Dark** theme persisted per user.

---

## 1. Local Setup

1. Copy `.env.example` to `.env` and set your frontend-safe Supabase credentials:
   ```env
   VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   *(Never add your `sb_secret_...` / `service_role` key to `.env` or client code.)*
2. Install dependencies and run the dev server:
   ```bash
   npm install
   npm run dev
   ```

---

## 2. Supabase Database & Auth Setup

### A. Apply the PostgreSQL Schema & Row-Level Security
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste and run [`supabase/schema.sql`](supabase/schema.sql).
3. Confirm all 6 tables exist with **RLS enabled**: `profiles`, `categories`, `expenses`, `wishlist_items`, `grocery_items`, `allocations`.

### B. Configure Auth Redirect URLs (Email Confirmation & Password Reset)
1. Open **Supabase Dashboard → Authentication → URL Configuration**.
2. Set **Site URL** to your production domain (e.g. `https://your-app.vercel.app`).
3. Add your allowed **Redirect URLs**:
   - `https://your-app.vercel.app/**`
   - `http://localhost:5173/**`

---

## 3. Deploy to Vercel

1. Import this repository at [vercel.com/new](https://vercel.com/new) (Vite is auto-detected: `npm run build` → `dist`).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Project Settings → Environment Variables**.
3. Deploy — [`vercel.json`](vercel.json) configures SPA rewrites and security headers automatically.

---

## 4. Architecture Overview

| Path | Purpose |
| --- | --- |
| `supabase/schema.sql` | Idempotent Postgres schema, strict RLS policies, indexes & new-user seeding trigger |
| `vercel.json` | SPA rewrite & production security headers |
| `src/config/supabaseConfig.js` | Loads `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY` from Vite env |
| `src/services/authService.js` | Supabase Auth (Sign-Up + email verification + resend + Login + Password Recovery) |
| `src/services/dataService.js` | User-scoped Postgres CRUD for all 6 tables |
| `src/utils/taxEngine.js` | 10-country + Custom expat tax estimator (defaults to Singapore `SG` / `SGD`) |
| `src/utils/allocatorEngine.js` | Dave Ramsey Baby Steps / Zero-Based, 50/30/20, and Aggressive Saver bucket engine |
