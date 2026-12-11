import { createClient } from '@supabase/supabase-js';

export const supabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL ?? '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  isConfigured: Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY),
};

export const demoModeEnabled =
  supabaseConfig.isConfigured
    ? false
    : (import.meta.env.VITE_DEMO_MODE ?? 'true').toLowerCase() === 'true';

export const bootstrapAdmin = {
  email: (import.meta.env.VITE_BOOTSTRAP_ADMIN_EMAIL ?? (import.meta.env.DEV ? 'admin' : 'admin@local.test')).trim().toLowerCase(),
  password: import.meta.env.DEV ? (import.meta.env.VITE_BOOTSTRAP_ADMIN_PASSWORD ?? 'admin') : '',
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

if (typeof window !== 'undefined') {
  const globalWindow = window as typeof window & {
    supabase?: typeof supabase;
    requestProfileEmailChange?: (newEmail: string) => Promise<{ data?: any; error?: any }>;
  };

  globalWindow.supabase = supabase;
  globalWindow.requestProfileEmailChange = async (newEmail: string) => {
    if (!supabase) {
      throw new Error('Supabase no está configurado. Revisa las variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.');
    }

    const normalizedEmail = newEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      throw new Error('Falta el correo nuevo.');
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      throw new Error('No hay sesión activa. Inicia sesión primero.');
    }

    return supabase.functions.invoke('request-profile-email-change', {
      body: { new_email: normalizedEmail },
    });
  };
}

export async function isSupabaseReady() {
  return Boolean(supabase && supabaseConfig.isConfigured);
}
