import { supabaseConfig, isSupabaseConfigured } from '../config/supabaseConfig.js';

let cachedClient = null;
let initPromise = null;

/**
 * Lazily creates the singleton Supabase client when configured.
 * Resolves `@supabase/supabase-js` from `node_modules` in Vite builds
 * or from the ESM importmap in zero-build static serving.
 */
export async function getSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (cachedClient) {
    return cachedClient;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const { createClient } = await import('@supabase/supabase-js');
      cachedClient = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      return cachedClient;
    })();
  }
  return initPromise;
}

export { isSupabaseConfigured };
