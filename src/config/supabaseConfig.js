/**
 * Supabase Client Configuration — Hearth Finance
 *
 * Reads credentials from Vite `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`)
 * automatically when running via `npm run dev` / `npm run build`.
 *
 * Also supports zero-build static serving via `FALLBACK_CONFIG` below (public
 * URL + publishable key only; protected by Postgres Row-Level Security).
 * NEVER place a secret / service_role key in client-side code.
 */

function readViteEnv(getter) {
  try {
    const val = getter();
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

const FALLBACK_CONFIG = {
  url: 'https://your-project-ref.supabase.co',
  publishableKey: 'sb_publishable_your_key_here',
};

export const supabaseConfig = {
  url: readViteEnv(() => import.meta.env.VITE_SUPABASE_URL) || FALLBACK_CONFIG.url,
  publishableKey:
    readViteEnv(() => import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) ||
    readViteEnv(() => import.meta.env.VITE_SUPABASE_ANON_KEY) ||
    FALLBACK_CONFIG.publishableKey,
};

const PLACEHOLDERS = ['your-project-ref', 'sb_publishable_your_key_here', 'YOUR_SUPABASE'];

export function isSupabaseConfigured() {
  const { url, publishableKey } = supabaseConfig;
  if (!url || !publishableKey) return false;
  if (!url.startsWith('https://')) return false;
  return !PLACEHOLDERS.some((sig) => url.includes(sig) || publishableKey.includes(sig));
}
