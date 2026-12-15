import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('PROJECT_URL') ?? Deno.env.get('SUPABASE_URL');
const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY') ?? '').trim();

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

function isKnownAdminEmail(value?: string): boolean {
  const normalized = (value ?? '').trim().toLowerCase();
  if (!normalized) return false;

  const directMatches = new Set([
    'admin',
    'admin@local.test',
    'admin@fesorcam.org',
    'admin1@fesorcam.org',
    'admin111@fesorcam.org',
    (Deno.env.get('BOOTSTRAP_ADMIN_EMAIL') ?? '').trim().toLowerCase(),
    (Deno.env.get('ADMIN_EMAIL') ?? '').trim().toLowerCase(),
  ]);

  if (directMatches.has(normalized)) return true;

  if (normalized.endsWith('@fesorcam.org')) {
    const localPart = normalized.split('@')[0] ?? '';
    return /admin|administrador/i.test(localPart);
  }

  return false;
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
    return new Response(JSON.stringify({ ok: false, message: 'Falta la clave service_role en la Edge Function. Configúrala en Supabase > Settings > Edge Functions o variables del proyecto.' }), {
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

  const jwt = authHeader.replace('Bearer ', '').trim();
  const { data: { user }, error: userError } = await adminClient.auth.getUser(jwt);

  if (!jwt) {
    return new Response(JSON.stringify({ ok: false, message: 'Falta el Bearer token del usuario autenticado.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (userError || !user) {
    return new Response(JSON.stringify({ ok: false, message: 'Token inválido o expirado' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authEmail = String(user.email ?? '').trim().toLowerCase();
  const authRole = typeof user.user_metadata?.role === 'string' ? user.user_metadata.role.trim().toLowerCase() : '';

  let adminProfile: {
    id: string;
    role?: string | null;
    email?: string | null;
    full_name?: string | null;
    auth_user_id?: string | null;
  } | null = null;

  const { data: profileByUserId, error: profileByUserIdError } = await adminClient
    .from('profiles')
    .select('id, role, email, full_name, auth_user_id')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (!profileByUserIdError && profileByUserId) {
    adminProfile = profileByUserId;
  } else if (authEmail) {
    const { data: profileByEmail, error: profileByEmailError } = await adminClient
      .from('profiles')
      .select('id, role, email, full_name, auth_user_id')
      .ilike('email', authEmail)
      .maybeSingle();

    if (!profileByEmailError && profileByEmail) {
      adminProfile = profileByEmail;
    }
  }

  const inferredAdminRole = (adminProfile?.role ?? authRole ?? '').toString().trim().toLowerCase();
  const isAuthorizedAdmin =
    inferredAdminRole === 'admin' ||
    isKnownAdminEmail(authEmail) ||
    isKnownAdminEmail(adminProfile?.email ?? undefined) ||
    (typeof user.user_metadata?.full_name === 'string' && /administrador/i.test(String(user.user_metadata.full_name)));

  if (!isAuthorizedAdmin) {
    return new Response(JSON.stringify({ ok: false, message: 'No tienes permisos para gestionar usuarios.' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (!adminProfile && authEmail) {
    const { data: createdFallbackProfile, error: fallbackProfileError } = await adminClient
      .from('profiles')
      .insert({
        auth_user_id: user.id,
        email: authEmail,
        full_name: user.user_metadata?.full_name ?? authEmail.split('@')[0] ?? 'Administrador',
        role: 'admin',
        active: true,
      })
      .select('id, role, email, full_name, auth_user_id')
      .single();

    if (!fallbackProfileError && createdFallbackProfile) {
      adminProfile = createdFallbackProfile;
    }
  }

  let requestBody: any = {};
  try {
    requestBody = await req.json();
  } catch {
    requestBody = {};
  }

  const action = typeof requestBody.action === 'string' ? requestBody.action : '';

  try {
    if (action === 'create') {
      const email = String(requestBody.email ?? '').trim().toLowerCase();
      const fullName = String(requestBody.fullName ?? requestBody.full_name ?? '').trim();
      const password = String(requestBody.password ?? '').trim();
      const role = normalizeRole(requestBody.role ?? requestBody.userRole);
      const active = requestBody.active !== undefined ? Boolean(requestBody.active) : true;

      if (!email || !fullName) {
        throw new Error('Nombre y correo son obligatorios.');
      }
      if (!password || password.length < 6) {
        throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
      }
      if (!role) {
        throw new Error('El rol del usuario no es válido.');
      }

      let userData: { user?: { id: string; email?: string | null } } | null = null;
      let createUserError: { message?: string } | null = null;

      try {
        const response = await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            role,
          },
        });

        userData = response.data ?? null;
        createUserError = response.error ? { message: response.error.message } : null;
      } catch (createUserFailure) {
        const message = createUserFailure instanceof Error ? createUserFailure.message : 'No se pudo crear el usuario en Supabase Auth.';
        createUserError = { message };
      }

      if (createUserError || !userData?.user) {
        const { data: existingByEmail, error: existingByEmailError } = await adminClient
          .from('profiles')
          .select('*')
          .ilike('email', email)
          .maybeSingle();

        if (!existingByEmailError && existingByEmail) {
          return new Response(JSON.stringify({ ok: true, profile: existingByEmail, user: { id: existingByEmail.auth_user_id, email: existingByEmail.email }, message: 'La cuenta ya existía y se recuperó correctamente.' }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const fallbackUserByEmail = await adminClient.auth.admin.listUsers();
        const matchingUser = fallbackUserByEmail.data?.users?.find((candidate) => candidate.email?.toLowerCase() === email);
        if (matchingUser) {
          const { data: existingByAuthUser, error: existingByAuthUserError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('auth_user_id', matchingUser.id)
            .maybeSingle();

          if (!existingByAuthUserError && existingByAuthUser) {
            return new Response(JSON.stringify({ ok: true, profile: existingByAuthUser, user: { id: matchingUser.id, email: matchingUser.email }, message: 'La cuenta ya existía y se recuperó correctamente.' }), {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
          }
        }

        throw new Error(createUserError?.message || 'No se pudo crear el usuario en Supabase Auth.');
      }

      let profileData: Record<string, unknown> | null = null;
      let profileError: { message?: string } | null = null;

      try {
        const { data: createdProfile, error: createdProfileError } = await adminClient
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

        profileData = createdProfile ?? null;
        profileError = createdProfileError ? { message: createdProfileError.message } : null;
      } catch (upsertFailure) {
        const message = upsertFailure instanceof Error ? upsertFailure.message : 'No se pudo crear el perfil del usuario.';
        profileError = { message };
      }

      if (profileError || !profileData) {
        const { data: existingByAuthUser, error: existingByAuthUserError } = await adminClient
          .from('profiles')
          .select('*')
          .eq('auth_user_id', userData.user.id)
          .maybeSingle();

        if (!existingByAuthUserError && existingByAuthUser) {
          profileData = existingByAuthUser;
        } else {
          const { data: existingByEmail, error: existingByEmailError } = await adminClient
            .from('profiles')
            .select('*')
            .ilike('email', email)
            .maybeSingle();

          if (!existingByEmailError && existingByEmail) {
            const { data: repairedProfile, error: repairError } = await adminClient
              .from('profiles')
              .update({
                auth_user_id: userData.user.id,
                email,
                full_name: fullName,
                role,
                active,
                updated_at: new Date().toISOString(),
              })
              .eq('id', existingByEmail.id)
              .select('*')
              .single();

            if (!repairError && repairedProfile) {
              profileData = repairedProfile;
            } else {
              profileData = existingByEmail;
            }
          } else {
            throw new Error(profileError?.message || 'No se pudo crear el perfil del usuario.');
          }
        }
      }

      const accountAlreadyExists = Boolean(profileData && profileData.email && String(profileData.email).toLowerCase() === email);
      if (accountAlreadyExists && !profileData?.auth_user_id) {
      profileData = { ...profileData, auth_user_id: userData.user.id };
      }

      return new Response(JSON.stringify({ ok: true, profile: profileData, user: userData.user, message: 'Cuenta creada correctamente.' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'update') {
      const profileId = String(requestBody.profileId ?? requestBody.id ?? '').trim();
      const fullName = String(requestBody.fullName ?? requestBody.full_name ?? '').trim();
      const email = String(requestBody.email ?? '').trim().toLowerCase();
      const role = normalizeRole(requestBody.role ?? requestBody.userRole);
      const active = requestBody.active !== undefined ? Boolean(requestBody.active) : undefined;
      const password = typeof requestBody.password === 'string' ? requestBody.password.trim() : '';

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

      const previousEmail = String(profileRow.email ?? '').trim().toLowerCase();
      const previousFullName = String(profileRow.full_name ?? '').trim();
      const previousRole = String(profileRow.role ?? '').trim().toLowerCase();
      const previousActive = Boolean(profileRow.active ?? true);
      const emailChanged = previousEmail !== email;
      const fullNameChanged = previousFullName !== fullName;
      const roleChanged = previousRole !== role;
      const activeChanged = active !== undefined && previousActive !== active;

      if (emailChanged) {
        const { data: duplicateEmailProfile, error: duplicateEmailError } = await adminClient
          .from('profiles')
          .select('id, email')
          .ilike('email', email)
          .maybeSingle();

        if (!duplicateEmailError && duplicateEmailProfile && duplicateEmailProfile.id !== profileId) {
          throw new Error('Ya existe otro usuario con ese correo electrónico.');
        }
      }

      const hasProfileChanges = emailChanged || fullNameChanged || roleChanged || activeChanged;
      const hasAuthChanges = Boolean(password) || emailChanged || fullNameChanged || roleChanged;

      if (authUserId && hasAuthChanges) {
        const authUpdates: { email?: string; password?: string; email_confirm?: boolean; user_metadata?: Record<string, unknown> } = {
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            role,
          },
        };

        if (emailChanged) {
          authUpdates.email = email;
        }

        if (password) {
          authUpdates.password = password;
        }

        const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(authUserId, authUpdates);
        if (authUpdateError) {
          const message = String(authUpdateError.message ?? '').toLowerCase();
          const isMissingAuthUser = message.includes('not found') || message.includes('does not exist') || message.includes('user not found');
          const isDuplicateEmail = message.includes('already') || message.includes('exists') || message.includes('email');

          if (isMissingAuthUser) {
            console.warn('admin-user-management: auth user missing while updating profile', { profileId, authUserId, message: authUpdateError.message });
          } else if (isDuplicateEmail) {
            throw new Error('Ese correo electrónico ya está en uso por otro usuario.');
          } else {
            console.warn('admin-user-management: auth sync failed but profile update will continue', { profileId, authUserId, message: authUpdateError.message });
          }
        }
      }

      if (!hasProfileChanges) {
        return new Response(JSON.stringify({ ok: true, profile: profileRow }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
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
        const message = String(profileUpdateError?.message ?? '').toLowerCase();
        if (message.includes('permission denied for table') || message.includes('permission denied for schema') || /service_role|supabase_service_role_key/i.test(message)) {
          throw new Error('La Edge Function no tiene permisos reales sobre public.profiles. Revisa la secret SUPABASE_SERVICE_ROLE_KEY y vuelve a desplegar la función.');
        }
        throw new Error(profileUpdateError?.message || 'No se pudo actualizar el perfil del usuario.');
      }

      return new Response(JSON.stringify({ ok: true, profile: updatedProfile }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'delete') {
      const profileId = String(requestBody.profileId ?? requestBody.id ?? '').trim();
      const emailFromBody = typeof requestBody.email === 'string' ? requestBody.email.trim().toLowerCase() : '';
      const authUserIdFromBody = typeof requestBody.authUserId === 'string' ? requestBody.authUserId.trim() : '';

      if (!profileId && !emailFromBody && !authUserIdFromBody) {
        throw new Error('No se encontró el usuario a eliminar.');
      }

      const isAlreadyGoneMessage = (message: string) => /not found|does not exist|already|deleted|no existe/i.test(message);

      const lookupProfileById = async (targetId: string) => adminClient.from('profiles').select('*').eq('id', targetId).maybeSingle();
      const lookupProfileByAuthUserId = async (targetAuthUserId: string) => adminClient.from('profiles').select('*').eq('auth_user_id', targetAuthUserId).maybeSingle();
      const lookupProfileByEmail = async (targetEmail: string) => adminClient.from('profiles').select('*').ilike('email', targetEmail).maybeSingle();

      let profileRow: Record<string, any> | null = null;
      let profileLookupError: { message?: string } | null = null;

      if (profileId) {
        const { data, error } = await lookupProfileById(profileId);
        if (data) {
          profileRow = data;
        } else {
          profileLookupError = error;
        }
      }

      if (!profileRow && authUserIdFromBody) {
        const { data, error } = await lookupProfileByAuthUserId(authUserIdFromBody);
        if (data) profileRow = data;
        else if (error) profileLookupError = error;
      }

      if (!profileRow && profileId) {
        const { data, error } = await lookupProfileByAuthUserId(profileId);
        if (data) profileRow = data;
        else if (error) profileLookupError = error;
      }

      if (!profileRow && emailFromBody) {
        const { data, error } = await lookupProfileByEmail(emailFromBody);
        if (data) profileRow = data;
        else if (error) profileLookupError = error;
      }

      const targetAuthUserId = profileRow?.auth_user_id ?? authUserIdFromBody ?? null;
      const targetEmail = typeof profileRow?.email === 'string'
        ? String(profileRow.email).trim().toLowerCase()
        : emailFromBody || null;

      if (profileRow && targetAuthUserId && targetAuthUserId === user.id) {
        throw new Error('No puedes eliminar tu propia cuenta de administrador desde esta pantalla.');
      }

      let resolvedAuthUserId = targetAuthUserId;
      if (!resolvedAuthUserId && targetEmail) {
        const { data: usersData, error: usersError } = await adminClient.auth.admin.listUsers();
        if (!usersError) {
          const match = usersData?.users?.find((candidate) => candidate.email?.toLowerCase() === targetEmail);
          if (match) {
            resolvedAuthUserId = match.id;
          }
        }
      }

      if (!profileRow) {
        const deleteTargetId = authUserIdFromBody || profileId || resolvedAuthUserId;
        if (deleteTargetId) {
          try {
            const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(deleteTargetId);
            if (authDeleteError && !isAlreadyGoneMessage(String(authDeleteError.message ?? ''))) {
              throw new Error(authDeleteError.message || 'No se pudo eliminar la cuenta en Auth.');
            }
          } catch (authDeleteFailure) {
            const message = authDeleteFailure instanceof Error ? authDeleteFailure.message : '';
            if (!isAlreadyGoneMessage(message)) {
              throw authDeleteFailure;
            }
          }
        }

        return new Response(JSON.stringify({ ok: true, deleted: true, message: 'El usuario ya no existe en la base de datos. Se limpia la cuenta huérfana.' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (resolvedAuthUserId) {
        try {
          const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(resolvedAuthUserId);
          if (authDeleteError && !isAlreadyGoneMessage(String(authDeleteError.message ?? ''))) {
            throw new Error(authDeleteError.message || 'No se pudo eliminar la cuenta en Auth.');
          }
        } catch (authDeleteFailure) {
          const message = authDeleteFailure instanceof Error ? authDeleteFailure.message : '';
          if (!isAlreadyGoneMessage(message)) {
            throw authDeleteFailure;
          }
        }
      }

      let profileDeleted = false;
      let profileDeleteErrorMessage: string | null = null;

      const deleteCandidates = [
        { column: 'auth_user_id', value: resolvedAuthUserId, mode: 'eq' as const },
        { column: 'id', value: profileRow.id, mode: 'eq' as const },
        { column: 'email', value: targetEmail, mode: 'ilike' as const },
      ];

      for (const candidate of deleteCandidates) {
        if (!candidate.value) continue;

        let query = adminClient.from('profiles').delete();
        if (candidate.mode === 'eq') {
          query = query.eq(candidate.column, candidate.value);
        } else {
          query = query.ilike(candidate.column, candidate.value);
        }

        const { error } = await query;
        if (error) {
          const normalized = String(error.message ?? '').toLowerCase();
          if (
            normalized.includes('permission denied for table')
            || normalized.includes('permission denied for schema')
            || normalized.includes('service_role')
            || normalized.includes('supabase_service_role_key')
          ) {
            throw new Error('La Edge Function no tiene permisos reales para borrar public.profiles. Revisa la secret SUPABASE_SERVICE_ROLE_KEY y vuelve a desplegar la función.');
          }
          profileDeleteErrorMessage = error.message || 'No se pudo borrar el perfil del usuario.';
          break;
        }

        profileDeleted = true;
      }

      if (!profileDeleted && profileDeleteErrorMessage) {
        throw new Error(profileDeleteErrorMessage);
      }

      return new Response(JSON.stringify({ ok: true, deleted: true, message: 'Usuario eliminado correctamente.' }), {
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
    console.error('admin-user-management failed', { action, message });

    return new Response(JSON.stringify({ ok: false, message }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
