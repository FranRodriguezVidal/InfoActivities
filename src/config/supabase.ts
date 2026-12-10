import { createClient } from '@supabase/supabase-js';

export const supabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  isConfigured: Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY),
};

export const demoModeEnabled = (import.meta.env.VITE_DEMO_MODE ?? 'true').toLowerCase() === 'true';

export const bootstrapAdmin = {
  email: import.meta.env.VITE_BOOTSTRAP_ADMIN_EMAIL ?? 'admin1@fesorcam.org',
  password: import.meta.env.VITE_BOOTSTRAP_ADMIN_PASSWORD ?? 'FeSorCam2026',
};

export const supabase =
  supabaseConfig.isConfigured
    ? createClient(supabaseConfig.url, supabaseConfig.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export async function isSupabaseReady() {
  return Boolean(supabase && supabaseConfig.isConfigured);
}
