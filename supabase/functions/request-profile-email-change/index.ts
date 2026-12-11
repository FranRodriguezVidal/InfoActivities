import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('PROJECT_URL') ?? Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

console.log('request-profile-email-change bootstrap', {
  hasProjectUrl: !!supabaseUrl,
  hasServiceRoleKey: !!serviceRoleKey,
});

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    if (req.method !== 'POST') {
      return new Response(JSON.stringify({ ok: false, message: 'Método no permitido' }), {
        status: 405,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ ok: false, message: 'No autenticado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const jwt = authHeader.replace('Bearer ', '');
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(JSON.stringify({ ok: false, message: 'Configuración faltante del servidor' }), {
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

    const { data: { user }, error: userError } = await adminClient.auth.getUser(jwt);
    if (userError || !user) {
      return new Response(JSON.stringify({ ok: false, message: 'Token inválido o expirado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    console.log('request-profile-email-change received body', body);

    const newEmail = String(body.new_email ?? '').trim().toLowerCase();
    if (!newEmail) {
      return new Response(JSON.stringify({ ok: false, message: 'Falta el correo nuevo' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      return new Response(JSON.stringify({ ok: false, message: 'Correo electrónico no válido' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (user.email?.toLowerCase() === newEmail) {
      return new Response(JSON.stringify({ ok: false, message: 'Ese correo ya está activo en tu cuenta' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { error: updateAuthError } = await adminClient.auth.admin.updateUserById(user.id, {
      email: newEmail,
    });

    if (updateAuthError) {
      return new Response(
        JSON.stringify({
          ok: false,
          message: updateAuthError.message || 'No se pudo actualizar el correo en Auth',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let profileSyncStatus = 'skipped';
    let profileSyncDetails: string | null = null;

    try {
      const { data: profileRow, error: profileLookupError } = await adminClient
        .from('profiles')
        .select('id, email, full_name, role, active')
        .eq('auth_user_id', user.id)
        .maybeSingle();

      if (profileLookupError && profileLookupError.code !== 'PGRST116') {
        profileSyncStatus = 'error';
        profileSyncDetails = profileLookupError.message;
      } else if (profileRow) {
        const { error: updateProfileError } = await adminClient
          .from('profiles')
          .update({
            email: newEmail,
            updated_at: new Date().toISOString(),
          })
          .eq('id', profileRow.id);

        if (updateProfileError) {
          profileSyncStatus = 'error';
          profileSyncDetails = updateProfileError.message;
        } else {
          profileSyncStatus = 'updated';
        }
      } else {
        const fallbackFullName =
          typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
            ? user.user_metadata.full_name.trim()
            : (user.email ? user.email.split('@')[0] : 'Usuario');

        const { error: profileInsertError } = await adminClient.from('profiles').insert({
          auth_user_id: user.id,
          full_name: fallbackFullName,
          email: newEmail,
          role: 'volunteer',
          active: true,
        });

        if (profileInsertError) {
          profileSyncStatus = 'error';
          profileSyncDetails = profileInsertError.message;
        } else {
          profileSyncStatus = 'created';
        }
      }
    } catch (syncError) {
      profileSyncStatus = 'error';
      profileSyncDetails = syncError instanceof Error ? syncError.message : String(syncError);
    }

    if (profileSyncStatus === 'error') {
      console.warn('request-profile-email-change profile sync failed', {
        userId: user.id,
        profileSyncDetails,
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        message: 'Correo actualizado correctamente en Auth',
        profileSyncStatus,
        profileSyncDetails,
        note: profileSyncStatus === 'error'
          ? 'Se actualizó la cuenta en Auth. La sincronización de profiles requiere revisar la base de datos y las políticas RLS.'
          : 'Sincronización de perfil completada.',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('request-profile-email-change error:', errorMessage);
    return new Response(
      JSON.stringify({
        ok: false,
        message: 'Error interno del servidor',
        details: errorMessage,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
