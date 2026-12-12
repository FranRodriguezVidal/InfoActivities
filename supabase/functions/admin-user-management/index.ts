import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('PROJECT_URL') ?? Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const allowedRoles = new Set(['admin', 'volunteer', 'guest']);

function normalizeRole(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const role = value.trim().toLowerCase();
  return allowedRoles.has(role) ? role : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, message: 'Método no permitido' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ ok: false, message: 'Este endpoint requiere un Bearer token válido' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ ok: false, message: 'Falta la configuración del servicio' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const jwt = authHeader.replace('Bearer ', '');
  const { data: { user }, error: userError } = await adminClient.auth.getUser(jwt);

  if (userError || !user) {
    return new Response(JSON.stringify({ ok: false, message: 'Token inválido o expirado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const email = String(user.email ?? '').trim().toLowerCase();
  const bootstrapAdminEmails = new Set([
    (Deno.env.get('BOOTSTRAP_ADMIN_EMAIL') ?? '').trim().toLowerCase(),
    (Deno.env.get('ADMIN_EMAIL') ?? '').trim().toLowerCase(),
    'admin',
    'admin1@fesorcam.org',
    'admin111@fesorcam.org',
    'admin@local.test',
    'admin@fesorcam.org',
  ].filter(Boolean));

  const isAdminEmail = (value?: string) => {
    const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (!normalized) return false;
    if (bootstrapAdminEmails.has(normalized)) return true;
    if (normalized.endsWith('@fesorcam.org')) {
      const localPart = normalized.split('@')[0] ?? '';
      return /admin/i.test(localPart) || /administrador/i.test(localPart);
    }
    return false;
  };

  let adminProfileData: {
    id: string;
    role?: string | null;
    email?: string | null;
    full_name?: string | null;
    auth_user_id?: string | null;
  } | null = null;

  const { data: profileData, error: adminProfileError } = await adminClient
    .from('profiles')
    .select('id, role, email, full_name, auth_user_id')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (!adminProfileError && profileData) {
    adminProfileData = profileData;
  }

  if (!adminProfileData && email) {
    const { data: byEmail, error: emailProfileError } = await adminClient
      .from('profiles')
      .select('id, role, email, full_name, auth_user_id')
      .ilike('email', email)
      .maybeSingle();

    if (!emailProfileError && byEmail) {
      adminProfileData = byEmail;
      if (byEmail.auth_user_id !== user.id) {
        await adminClient
          .from('profiles')
          .update({ auth_user_id: user.id, updated_at: new Date().toISOString() })
          .eq('id', byEmail.id);
      }
    }
  }

  if (!adminProfileData && email && (isAdminEmail(email) || email.endsWith('@fesorcam.org'))) {
    const { data: byDomainAdmin, error: byDomainError } = await adminClient
      .from('profiles')
      .select('id, role, email, full_name, auth_user_id')
      .eq('role', 'admin')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!byDomainError && byDomainAdmin) {
      adminProfileData = byDomainAdmin;
      if (byDomainAdmin.auth_user_id !== user.id) {
        await adminClient
          .from('profiles')
          .update({ auth_user_id: user.id, updated_at: new Date().toISOString() })
          .eq('id', byDomainAdmin.id);
      }
    }
  }

  if (!adminProfileData && email && isAdminEmail(email)) {
    const { data: insertedProfile, error: insertProfileError } = await adminClient
      .from('profiles')
      .insert({
        auth_user_id: user.id,
        email,
        full_name: user.user_metadata?.full_name ?? email.split('@')[0] ?? 'Administrador',
        role: 'admin',
        active: true,
      })
      .select('id, role, email, full_name, auth_user_id')
      .single();

    if (!insertProfileError && insertedProfile) {
      adminProfileData = insertedProfile;
    }
  }

  const adminRole = (adminProfileData?.role ?? user.user_metadata?.role ?? '').toString().trim().toLowerCase();
  const isAuthorizedAdmin =
    adminRole === 'admin' ||
    isAdminEmail(email) ||
    isAdminEmail(adminProfileData?.email ?? undefined) ||
    (typeof user.user_metadata?.full_name === 'string' && /administrador/i.test(user.user_metadata.full_name));

  if (!adminProfileData || !isAuthorizedAdmin) {
    return new Response(JSON.stringify({ ok: false, message: 'No tienes permisos para gestionar usuarios.' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json();
  const action = typeof body.action === 'string' ? body.action : '';

  try {
    if (action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const fullName = String(body.fullName ?? body.full_name ?? '').trim();
      const password = String(body.password ?? '').trim();
      const role = normalizeRole(body.role ?? body.userRole);
      const active = body.active !== undefined ? Boolean(body.active) : true;

      if (!email || !fullName) {
        throw new Error('Nombre y correo son obligatorios.');
      }
      if (!password || password.length < 6) {
        throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
      }
      if (!role) {
        throw new Error('El rol del usuario no es válido.');
      }

      const { data: userData, error: createUserError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role,
        },
      });

      if (createUserError || !userData?.user) {
        throw new Error(createUserError?.message || 'No se pudo crear el usuario en Supabase Auth.');
      }

      const { data: profileData, error: profileError } = await adminClient
        .from('profiles')
        .upsert({
          auth_user_id: userData.user.id,
          email,
          full_name: fullName,
          role,
          active,
          created_at: new Date().toISOString(),
        }, { onConflict: 'auth_user_id' })
        .select('*')
        .single();

      if (profileError || !profileData) {
        throw new Error(profileError?.message || 'No se pudo crear el perfil del usuario.');
      }

      return new Response(JSON.stringify({ ok: true, profile: profileData, user: userData.user }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update') {
      const profileId = String(body.profileId ?? body.id ?? '').trim();
      const fullName = String(body.fullName ?? body.full_name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const role = normalizeRole(body.role ?? body.userRole);
      const active = body.active !== undefined ? Boolean(body.active) : undefined;
      const password = typeof body.password === 'string' ? body.password.trim() : '';

      if (!profileId) {
        throw new Error('No se encontró el usuario a editar.');
      }
      if (!email || !fullName) {
        throw new Error('Nombre y correo son obligatorios.');
      }
      if (!role) {
        throw new Error('El rol del usuario no es válido.');
      }

      const { data: profileRow, error: profileLookupError } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .maybeSingle();

      if (profileLookupError || !profileRow) {
        throw new Error(profileLookupError?.message || 'No se encontró el perfil del usuario.');
      }

      const authUserId = profileRow.auth_user_id;
      if (!authUserId) {
        throw new Error('El usuario no tiene una cuenta de autenticación asociada.');
      }

      const authUpdates: { email?: string; password?: string; email_confirm?: boolean; user_metadata?: Record<string, unknown> } = {
        email,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role,
        },
      };

      if (password) {
        authUpdates.password = password;
      }

      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(authUserId, authUpdates);
      if (authUpdateError) {
        throw new Error(authUpdateError.message || 'No se pudo actualizar la cuenta en Auth.');
      }

      const { data: updatedProfile, error: profileUpdateError } = await adminClient
        .from('profiles')
        .update({
          email,
          full_name: fullName,
          role,
          active: active ?? profileRow.active,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profileId)
        .select('*')
        .single();

      if (profileUpdateError || !updatedProfile) {
        throw new Error(profileUpdateError?.message || 'No se pudo actualizar el perfil del usuario.');
      }

      return new Response(JSON.stringify({ ok: true, profile: updatedProfile }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete') {
      const profileId = String(body.profileId ?? body.id ?? '').trim();
      if (!profileId) {
        throw new Error('No se encontró el usuario a eliminar.');
      }

      const { data: profileRow, error: profileLookupError } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', profileId)
        .maybeSingle();

      if (profileLookupError || !profileRow) {
        throw new Error(profileLookupError?.message || 'No se encontró el perfil del usuario.');
      }

      const authUserId = profileRow.auth_user_id;
      if (!authUserId) {
        throw new Error('El usuario no tiene una cuenta de autenticación asociada.');
      }

      if (authUserId === user.id) {
        throw new Error('No puedes eliminar tu propia cuenta de administrador desde esta pantalla.');
      }

      const { error: profileDeleteError } = await adminClient.from('profiles').delete().eq('id', profileId);
      if (profileDeleteError) {
        throw new Error(profileDeleteError.message || 'No se pudo borrar el perfil del usuario.');
      }

      const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(authUserId);
      if (authDeleteError) {
        throw new Error(authDeleteError.message || 'No se pudo eliminar la cuenta en Auth.');
      }

      return new Response(JSON.stringify({ ok: true, deleted: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: false, message: 'Acción no soportada' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error interno del servidor';
    return new Response(JSON.stringify({ ok: false, message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
