export const supabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  isConfigured: Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY),
};

export const demoModeEnabled = (import.meta.env.VITE_DEMO_MODE ?? 'true').toLowerCase() === 'true';

export const bootstrapAdmin = {
  email: import.meta.env.VITE_BOOTSTRAP_ADMIN_EMAIL ?? 'admin',
  password: import.meta.env.VITE_BOOTSTRAP_ADMIN_PASSWORD ?? 'admin',
};
