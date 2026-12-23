/**
 * Supabase Configuration — Hearth Finance (Production)
 *
 * Reads frontend-safe environment variables injected by Vite:
 *   - VITE_SUPABASE_URL
 *   - VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY)
 *
 * Never expose `sb_secret_...` / `service_role` keys in client-side code.
 */

export const supabaseConfig = {
  url: String(import.meta.env.VITE_SUPABASE_URL || '').trim(),
  publishableKey: String(
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || ''
  ).trim(),
};

const PLACEHOLDERS = ['your-project-ref', 'sb_publishable_your_key_here', 'YOUR_SUPABASE'];

export function isSupabaseConfigured() {
  const { url, publishableKey } = supabaseConfig;
  if (!url || !publishableKey) return false;
  if (!url.startsWith('https://')) return false;
  return !PLACEHOLDERS.some((sig) => url.includes(sig) || publishableKey.includes(sig));
}
