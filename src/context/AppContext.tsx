import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Activity, ActivityAssignment, Participant, Profile, Role } from '../types';
import { bootstrapAdmin, demoModeEnabled, supabase, supabaseConfig } from '../config/supabase';

const STORAGE_KEY = 'infoactivities-demo-data';
const SESSION_KEY = 'infoactivities-session';

const defaultProfiles: Profile[] = [
  {
    id: 'admin-1',
    email: 'admin',
    fullName: 'Administrador',
    role: 'admin',
    active: true,
    password: 'admin',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'volunteer-1',
    email: 'voluntario@fesorcam.org',
    fullName: 'Voluntario Demo',
    role: 'volunteer',
    active: true,
    password: 'volunteer',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'guest-1',
    email: 'invitado@fesorcam.org',
    fullName: 'Voluntario Invitado',
    role: 'guest',
    active: true,
    password: 'guest',
    createdAt: new Date().toISOString(),
  },
];

const defaultParticipants: Participant[] = [
  {
    id: 'participant-1',
    nombre: 'Ana',
    apellidos: 'López',
    email: 'ana.lopez@example.com',
    fechaNacimiento: '1995-04-12',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'participant-2',
    nombre: 'Miguel',
    apellidos: 'Serrano',
    email: 'miguel.serrano@example.com',
    fechaNacimiento: '1988-11-02',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const defaultActivities: Activity[] = [
  {
    id: 'activity-1',
    nombre: 'Taller de apoyo escolar',
    descripcion: 'Actividad de acompañamiento para alumnado y familias.',
    fechaInicio: '2026-02-10',
    fechaFin: '2026-02-10',
    ubicacion: 'Sede FESORCAM',
    plazas: 20,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'activity-2',
    nombre: 'Jornada de voluntariado',
    descripcion: 'Reunión de coordinación del equipo voluntario.',
    fechaInicio: '2026-03-14',
    fechaFin: '2026-03-14',
    ubicacion: 'Auditorio local',
    plazas: 15,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const defaultAssignments: ActivityAssignment[] = [
  {
    id: 'assignment-1',
    activityId: 'activity-1',
    userId: 'guest-1',
    createdAt: new Date().toISOString(),
  },
];

interface AppContextValue {
  user: Profile | null;
  profiles: Profile[];
  participants: Participant[];
  activities: Activity[];
  assignments: ActivityAssignment[];
  loading: boolean;
  demoMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
  updateProfileAvatar: (avatarUrl: string | File) => Promise<void>;
  removeProfileAvatar: () => Promise<void>;
  uploadProfileAvatar: (file: File) => Promise<void>;
  changePassword: (payload: { currentPassword: string; newPassword: string; adminPassword: string }) => Promise<void>;
  changeEmail: (payload: { newEmail: string; adminPassword: string }) => Promise<void>;
  createAccount: (payload: { email: string; fullName: string; lastName?: string; dni?: string; role: Role; password: string; active?: boolean }) => Promise<void>;
  updateProfileByAdmin: (payload: { id: string; fullName: string; lastName?: string; dni?: string; email: string; role: Role; active: boolean; password?: string; adminPassword: string }) => Promise<void>;
  deleteProfileByAdmin: (payload: { profileId: string; adminPassword: string }) => Promise<void>;
  createParticipant: (participant: Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateParticipant: (participantId: string, changes: Partial<Participant>) => void;
  createActivity: (activity: Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateActivity: (activityId: string, changes: Partial<Activity>) => void;
  deleteActivity: (activityId: string) => void;
  assignActivityToGuest: (activityId: string, userId: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function mapProfileFromSupabase(profileData: any): Profile {
  const fullName = String(profileData.full_name ?? '').trim();
  const lastNameValue = String(profileData.last_name ?? profileData.apellidos ?? '').trim();
  const fullNameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = fullNameParts[0] ?? '';
  const resolvedLastName = lastNameValue || fullNameParts.slice(1).join(' ');

  return {
    id: profileData.id,
    authUserId: profileData.auth_user_id ?? undefined,
    email: profileData.email,
    fullName: fullName || `${firstName} ${resolvedLastName}`.trim(),
    lastName: resolvedLastName || undefined,
    dni: profileData.dni ?? undefined,
    role: profileData.role,
    active: profileData.active,
    avatarUrl: profileData.avatar_url,
    createdAt: profileData.created_at,
  };
}

async function loadProfilesFromSupabase(): Promise<Profile[]> {
  if (!supabase || !supabaseConfig.isConfigured) {
    return [];
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'No se pudieron cargar los usuarios de Supabase.');
  }

  return (data ?? []).map(mapProfileFromSupabase);
}

function extractFunctionErrorMessage(error: unknown, data: unknown): string {
  if (data && typeof data === 'object' && 'message' in data && typeof (data as { message?: unknown }).message === 'string') {
    const message = (data as { message?: string }).message?.trim();
    if (message) {
      return message;
    }
  }

  if (error && typeof error === 'object') {
    const maybeMessage = (error as { message?: unknown }).message;
    if (typeof maybeMessage === 'string' && maybeMessage.trim()) {
      const normalized = maybeMessage.trim();
      if (/permission denied for table|permission denied for schema|service_role|SUPABASE_SERVICE_ROLE_KEY/i.test(normalized)) {
        return 'La Edge Function no tiene permisos reales para escribir en Supabase. En Supabase debes añadir la secret SUPABASE_SERVICE_ROLE_KEY y desplegar la función de nuevo.';
      }
      return normalized;
    }

    const maybeContext = (error as { context?: unknown }).context;
    if (typeof maybeContext === 'string' && maybeContext.trim()) {
      const normalized = maybeContext.trim();
      if (/permission denied for table|permission denied for schema|service_role|SUPABASE_SERVICE_ROLE_KEY/i.test(normalized)) {
        return 'La Edge Function no tiene permisos reales para escribir en Supabase. En Supabase debes añadir la secret SUPABASE_SERVICE_ROLE_KEY y desplegar la función de nuevo.';
      }
      return normalized;
    }
  }

  return 'La operación no pudo completarse en Supabase.';
}

async function getSupabaseSessionAccessToken(): Promise<string> {
  if (!supabase || !supabaseConfig.isConfigured) {
    throw new Error('Supabase no está configurado.');
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session?.access_token) {
    throw new Error('No hay sesión válida del administrador para gestionar usuarios. Inicia sesión de nuevo e inténtalo otra vez.');
  }

  return sessionData.session.access_token;
}

async function verifyAdminPassword(adminPassword: string, currentAdminEmail?: string): Promise<boolean> {
  const normalizedPassword = adminPassword.trim();
  if (!normalizedPassword) {
    return false;
  }

  if (supabase && supabaseConfig.isConfigured && currentAdminEmail) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: currentAdminEmail,
      password: normalizedPassword,
    });

    return !error && Boolean(data.user);
  }

  return bootstrapAdmin.password ? normalizedPassword === bootstrapAdmin.password : false;
}

async function resolveSupabaseProfile(userId: string, fallbackEmail?: string) {
  if (!supabase || !supabaseConfig.isConfigured) {
    return null;
  }

  const normalizedFallbackEmail = fallbackEmail?.trim().toLowerCase();

  const byUserId = await supabase
    .from('profiles')
    .select('*')
    .eq('auth_user_id', userId)
    .maybeSingle();

  if (!byUserId.error && byUserId.data) {
    const profile = mapProfileFromSupabase(byUserId.data);
    if (normalizedFallbackEmail && profile.email?.toLowerCase() !== normalizedFallbackEmail) {
      const { data: updatedData, error: updateError } = await supabase
        .from('profiles')
        .update({ email: normalizedFallbackEmail })
        .eq('id', byUserId.data.id)
        .select('*')
        .single();

      if (!updateError && updatedData) {
        return mapProfileFromSupabase(updatedData);
      }
    }

    return profile;
  }

  if (fallbackEmail) {
    const normalizedEmail = fallbackEmail.trim().toLowerCase();

    const byEmail = await supabase
      .from('profiles')
      .select('*')
      .ilike('email', normalizedEmail)
      .maybeSingle();

    if (!byEmail.error && byEmail.data) {
      if (byEmail.data.auth_user_id !== userId) {
        const { error: updateError } = await supabase
          .from('profiles')
          .update({ auth_user_id: userId })
          .eq('id', byEmail.data.id);

        if (!updateError) {
          return mapProfileFromSupabase({ ...byEmail.data, auth_user_id: userId });
        }
      }

      const profile = mapProfileFromSupabase(byEmail.data);
      if (profile.email?.toLowerCase() !== normalizedEmail) {
        const { data: updatedData, error: updateError } = await supabase
          .from('profiles')
          .update({ email: normalizedEmail })
          .eq('id', byEmail.data.id)
          .select('*')
          .single();

        if (!updateError && updatedData) {
          return mapProfileFromSupabase(updatedData);
        }
      }

      return profile;
    }
  }

  if (!fallbackEmail) {
    return null;
  }

  const normalizedEmail = fallbackEmail.trim().toLowerCase();
  const fullName = fallbackEmail.split('@')[0] || 'Usuario';
  const guessedRole = normalizedEmail === bootstrapAdmin.email.toLowerCase() ? 'admin' : 'volunteer';

  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('ensure_profile_for_current_user', {
      p_email: normalizedEmail,
      p_full_name: fullName,
      p_role: guessedRole,
    });

    if (!rpcError && rpcData) {
      const profile = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (profile) {
        return mapProfileFromSupabase(profile);
      }
    }
  } catch {
    // Fallback below for installations without the DB helper yet.
  }

  const created = await supabase
    .from('profiles')
    .insert({
      auth_user_id: userId,
      email: normalizedEmail,
      full_name: fullName,
      role: guessedRole,
      active: true,
    })
    .select('*')
    .single();

  if (!created.error && created.data) {
    return mapProfileFromSupabase(created.data);
  }

  return null;
}

function getInitialData() {
  if (supabase && supabaseConfig.isConfigured) {
    return {
      profiles: [] as Profile[],
      participants: defaultParticipants,
      activities: defaultActivities,
      assignments: defaultAssignments,
    };
  }

  const saved = localStorage.getItem(STORAGE_KEY);

  if (!saved) {
    return {
      profiles: defaultProfiles,
      participants: defaultParticipants,
      activities: defaultActivities,
      assignments: defaultAssignments,
    };
  }

  try {
    const parsed = JSON.parse(saved) as {
      profiles?: Profile[];
      participants?: Participant[];
      activities?: Activity[];
      assignments?: ActivityAssignment[];
    };
    return {
      profiles: parsed.profiles ?? defaultProfiles,
      participants: parsed.participants ?? defaultParticipants,
      activities: parsed.activities ?? defaultActivities,
      assignments: parsed.assignments ?? defaultAssignments,
    };
  } catch {
    return {
      profiles: defaultProfiles,
      participants: defaultParticipants,
      activities: defaultActivities,
      assignments: defaultAssignments,
    };
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const initialData = useMemo(() => getInitialData(), []);
  const [profiles, setProfiles] = useState<Profile[]>(initialData.profiles);
  const [participants, setParticipants] = useState<Participant[]>(initialData.participants);
  const [activities, setActivities] = useState<Activity[]>(initialData.activities);
  const [assignments, setAssignments] = useState<ActivityAssignment[]>(initialData.assignments);
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      let savedSessionUser: Profile | null = null;
      const savedSession = localStorage.getItem(SESSION_KEY);

      if (savedSession) {
        try {
          savedSessionUser = JSON.parse(savedSession) as Profile | null;
        } catch {
          localStorage.removeItem(SESSION_KEY);
        }
      }

      if (supabase && supabaseConfig.isConfigured) {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          console.warn('Supabase session restore failed:', error.message);
        }

        if (session?.user) {
          const userFromSupabase = await resolveSupabaseProfile(session.user.id, session.user.email ?? undefined);

          if (userFromSupabase) {
            const effectiveUser = savedSessionUser && savedSessionUser.id === userFromSupabase.id
              ? { ...savedSessionUser, ...userFromSupabase }
              : userFromSupabase;

            setUser(effectiveUser);
            localStorage.setItem(SESSION_KEY, JSON.stringify(effectiveUser));
            setLoading(false);

            try {
              const nextProfiles = await loadProfilesFromSupabase();
              setProfiles(nextProfiles);
            } catch {
              // Se mantiene la sesión aunque la carga de perfiles falle temporalmente.
            }
            return;
          }

          if (savedSessionUser) {
            setUser(savedSessionUser);
            localStorage.setItem(SESSION_KEY, JSON.stringify(savedSessionUser));
          }
        } else if (savedSessionUser) {
          setUser(savedSessionUser);
          localStorage.setItem(SESSION_KEY, JSON.stringify(savedSessionUser));
        }
      } else if (savedSessionUser) {
        setUser(savedSessionUser);
      }

      setLoading(false);
    };

    void restoreSession();
  }, []);

  useEffect(() => {
    if (!supabase || !supabaseConfig.isConfigured) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ profiles, participants, activities, assignments }));
    }
  }, [profiles, participants, activities, assignments]);

  const signIn = useCallback(async (email: string, password: string) => {
    const cleaned = email.trim();
    const emailKey = cleaned.toLowerCase();
    const passwordKey = password.trim();

    if (supabase && supabaseConfig.isConfigured) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleaned,
        password: passwordKey,
      });

      if (error) {
        if (
          cleaned === bootstrapAdmin.email.toLowerCase() &&
          passwordKey === bootstrapAdmin.password &&
          supabaseConfig.isConfigured
        ) {
          try {
            const fallbackSignIn = await supabase.auth.signInWithPassword({
              email: bootstrapAdmin.email,
              password: bootstrapAdmin.password,
            });

            if (!fallbackSignIn.error && fallbackSignIn.data?.user) {
              const profileData = await resolveSupabaseProfile(
                fallbackSignIn.data.user.id,
                fallbackSignIn.data.user.email ?? bootstrapAdmin.email,
              );

              if (profileData) {
                const nextUser = {
                  ...profileData,
                  email: fallbackSignIn.data.user.email ?? profileData.email,
                  fullName: profileData.fullName || 'Administrador',
                };
                setUser(nextUser);
                localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
                return;
              }
            }
          } catch {
            // Se deja caer al error final normal.
          }
        }

        throw new Error(error.message || 'Credenciales incorrectas.');
      }

      const profileData = await resolveSupabaseProfile(data.user.id, data.user.email ?? cleaned);

      if (!profileData) {
        throw new Error('El usuario no tiene un perfil válido en Supabase. Revisa la fila public.profiles asociada a este usuario en Supabase.');
      }

      try {
        const nextProfiles = await loadProfilesFromSupabase();
        setProfiles(nextProfiles);
      } catch {
        // La sesión entra igualmente; la sincronización de perfiles se reintenta más adelante.
      }

      const nextUser = {
        ...profileData,
        email: data.user.email ?? profileData.email,
        fullName: profileData.fullName || (data.user.user_metadata?.full_name as string) || 'Usuario',
      };

      setUser(nextUser);
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
      return;
    }

    const currentProfile = profiles.find(
      (profile) => profile.email.toLowerCase() === emailKey || (emailKey === 'admin' && profile.role === 'admin'),
    );

    if (demoModeEnabled) {
      const demoAccount = profiles.find(
        (profile) =>
          profile.email.toLowerCase() === emailKey ||
          (profile.email.toLowerCase() === bootstrapAdmin.email.toLowerCase() && emailKey === 'admin'),
      );

      if (demoAccount && demoAccount.role === 'admin' && passwordKey === bootstrapAdmin.password) {
        setUser(demoAccount);
        localStorage.setItem(SESSION_KEY, JSON.stringify(demoAccount));
        return;
      }

      if (
        demoAccount &&
        demoAccount.active &&
        ((demoAccount.role === 'volunteer' && passwordKey === 'volunteer') ||
          (demoAccount.role === 'guest' && passwordKey === 'guest'))
      ) {
        setUser(demoAccount);
        localStorage.setItem(SESSION_KEY, JSON.stringify(demoAccount));
        return;
      }
    }

    if (!currentProfile) {
      throw new Error('Credenciales incorrectas.');
    }

    if (!currentProfile.active) {
      throw new Error('La cuenta está desactivada.');
    }

    if (currentProfile.role === 'admin' && passwordKey === bootstrapAdmin.password) {
      setUser(currentProfile);
      localStorage.setItem(SESSION_KEY, JSON.stringify(currentProfile));
      return;
    }

    if (currentProfile.role === 'volunteer' && passwordKey === 'volunteer') {
      setUser(currentProfile);
      localStorage.setItem(SESSION_KEY, JSON.stringify(currentProfile));
      return;
    }

    if (currentProfile.role === 'guest' && passwordKey === 'guest') {
      setUser(currentProfile);
      localStorage.setItem(SESSION_KEY, JSON.stringify(currentProfile));
      return;
    }

    throw new Error('Credenciales incorrectas.');
  }, [profiles]);

  const signOut = useCallback(async () => {
    if (supabase && supabaseConfig.isConfigured) {
      await supabase.auth.signOut();
    }
    setUser(null);
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const updateProfileAvatar = useCallback(async (avatarUrl: string | File) => {
    if (!user) return;

    if (typeof avatarUrl === 'string') {
      const nextUser = { ...user, avatarUrl };
      setUser(nextUser);
      setProfiles((current) =>
        current.map((profile) => (profile.id === user.id ? { ...profile, avatarUrl } : profile)),
      );
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));

      if (supabase && supabaseConfig.isConfigured) {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) return;

        const { error } = await supabase
          .from('profiles')
          .update({ avatar_url: avatarUrl })
          .eq('auth_user_id', authUser.id);

        if (error) {
          console.warn('No se pudo guardar el avatar en Supabase:', error.message);
        }
      }
      return;
    }

    await uploadProfileAvatar(avatarUrl);
  }, [user]);

  const removeProfileAvatar = useCallback(async () => {
    if (!user) return;

    const nextUser = { ...user, avatarUrl: undefined };
    setUser(nextUser);
    setProfiles((current) => current.map((profile) => (profile.id === user.id ? { ...profile, avatarUrl: undefined } : profile)));
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));

    if (supabase && supabaseConfig.isConfigured) {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;

      const { error } = await supabase
        .from('profiles')
        .update({ avatar_url: null })
        .eq('auth_user_id', authUser.id);

      if (error) {
        console.warn('No se pudo borrar el avatar en Supabase:', error.message);
      }
    }
  }, [user]);

  const uploadProfileAvatar = useCallback(async (file: File) => {
    if (!user || !supabase || !supabaseConfig.isConfigured) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(file);
      });
      await updateProfileAvatar(dataUrl);
      return;
    }

    const safeFileName = `${user.id}-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(safeFileName, file, {
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) {
      throw new Error(uploadError.message || 'No se pudo subir la imagen.');
    }

    const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(safeFileName);
    const publicUrl = publicUrlData?.publicUrl;

    if (!publicUrl) {
      throw new Error('No se pudo obtener la URL pública del avatar.');
    }

    await updateProfileAvatar(publicUrl);
  }, [user]);

  const changePassword = useCallback(async ({ currentPassword, newPassword, adminPassword }: { currentPassword: string; newPassword: string; adminPassword: string; }) => {
    if (!user || !supabase || !supabaseConfig.isConfigured) {
      throw new Error('El cambio de contraseña solo está disponible con Supabase configurado.');
    }

    if (!currentPassword.trim() || !newPassword.trim() || !adminPassword.trim()) {
      throw new Error('Completa la contraseña actual, la nueva y la de administrador.');
    }

    if (newPassword.trim().length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }

    if (adminPassword.trim() !== bootstrapAdmin.password) {
      throw new Error('La contraseña de administrador no es correcta.');
    }

    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword.trim(),
    });

    if (signInError || !signInData.user) {
      throw new Error('La contraseña actual no es correcta.');
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword.trim() });
    if (updateError) {
      throw new Error(updateError.message || 'No se pudo cambiar la contraseña.');
    }

    setUser((current) => (current ? { ...current, updatedAt: current.createdAt } : current));
  }, [user]);

  const changeEmail = useCallback(async ({ newEmail, adminPassword }: { newEmail: string; adminPassword: string; }) => {
    if (!user || !supabase || !supabaseConfig.isConfigured) {
      throw new Error('El cambio de correo solo está disponible con Supabase configurado.');
    }

    const normalizedEmail = newEmail.trim().toLowerCase();
    if (!normalizedEmail || !adminPassword.trim()) {
      throw new Error('Completa el nuevo correo y la contraseña de administrador.');
    }

    if (normalizedEmail === user.email.toLowerCase()) {
      throw new Error('Ese correo ya está activo en tu cuenta.');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Introduce un correo electrónico válido.');
    }

    try {
      const functionName = 'request-profile-email-change';
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        throw new Error('No hay una sesión válida para cambiar el correo. Inicia sesión de nuevo y vuelve a intentarlo.');
      }

      const { data, error } = await supabase.functions.invoke(functionName, {
        body: {
          new_email: normalizedEmail,
        },
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
      });

      if (error) {
        throw error;
      }

      if (!data || data.ok !== true) {
        throw new Error(data?.message || 'No se pudo solicitar el cambio de correo.');
      }

      setUser((current) => {
        if (!current) return current;
        const nextUser = { ...current, email: normalizedEmail };
        localStorage.setItem(SESSION_KEY, JSON.stringify(nextUser));
        return nextUser;
      });

      setProfiles((current) => {
        const updated = current.map((profile) => (profile.id === user.id ? { ...profile, email: normalizedEmail } : profile));
        return updated;
      });
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo cambiar el correo.';
      const normalizedMessage = message.toLowerCase();

      if (normalizedMessage.includes('not found') || normalizedMessage.includes('function')) {
        if (normalizedMessage.includes('non-2xx') || normalizedMessage.includes('returned a non-2xx status code') || normalizedMessage.includes('500')) {
          throw new Error('La función respondió con un error del backend. Revisa los logs de Edge Function en Supabase y corrige los permisos o la sincronización del perfil.');
        }

        throw new Error('La función segura de Supabase no está disponible en este momento. Despliega request-profile-email-change en Supabase y vuelve a intentarlo.');
      }

      if (
        normalizedMessage.includes('too many requests') ||
        normalizedMessage.includes('429') ||
        normalizedMessage.includes('rate limit') ||
        normalizedMessage.includes('email rate limit exceeded')
      ) {
        throw new Error('Supabase ha bloqueado temporalmente la solicitud por límite de emails. Espera unos minutos y vuelve a intentarlo.');
      }

      throw new Error(message);
    }
  }, [user]);

  const createAccount = useCallback(
    async ({ email, fullName, lastName, dni, role, password, active = true }: { email: string; fullName: string; lastName?: string; dni?: string; role: Role; password: string; active?: boolean }) => {
      const normalizedEmail = email.trim();
      const normalizedName = fullName.trim();
      const normalizedLastName = (lastName ?? '').trim();
      const normalizedDni = (dni ?? '').trim();

      if (!normalizedEmail || !normalizedName || !normalizedLastName) {
        throw new Error('Nombre, apellidos y correo son obligatorios.');
      }

      const currentProfiles = supabase && supabaseConfig.isConfigured
        ? await loadProfilesFromSupabase()
        : profiles;

      const exists = currentProfiles.some((profile) => profile.email.toLowerCase() === normalizedEmail.toLowerCase());
      if (exists) {
        throw new Error('Ya existe un usuario con ese correo.');
      }

      if (supabase && supabaseConfig.isConfigured) {
        const accessToken = await getSupabaseSessionAccessToken();

        if (!password.trim()) {
          throw new Error('La contraseña inicial es obligatoria para crear el usuario en Supabase.');
        }

        if (password.trim().length < 6) {
          throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
        }

        const finalFullName = `${normalizedName} ${normalizedLastName}`.trim();

        const { data, error } = await supabase.functions.invoke('admin-user-management', {
          body: {
            action: 'create',
            email: normalizedEmail,
            fullName: finalFullName,
            lastName: normalizedLastName,
            dni: normalizedDni,
            password: password.trim(),
            role,
            active,
          },
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        const payload = data && typeof data === 'object' ? data as Record<string, unknown> : null;
        const profileFromResponse = payload && typeof payload.profile === 'object' ? payload.profile as Record<string, unknown> : null;
        const userFromResponse = payload && typeof payload.user === 'object' ? payload.user as Record<string, unknown> : null;
        const successPayload = !!payload && payload.ok === true;
        const responseMatchesCreatedUser = Boolean(
          (profileFromResponse && typeof profileFromResponse.email === 'string' && profileFromResponse.email.toLowerCase() === normalizedEmail.toLowerCase())
          || (userFromResponse && typeof userFromResponse.email === 'string' && userFromResponse.email.toLowerCase() === normalizedEmail.toLowerCase())
        );
        const didBackendReportExistingAccount = Boolean(
          payload && typeof payload.message === 'string'
          && /ya existe|ya estaba|recuper|exist/i.test(payload.message)
        );

        if ((error || !successPayload) && (responseMatchesCreatedUser || didBackendReportExistingAccount)) {
          const refreshedProfiles = await loadProfilesFromSupabase();
          setProfiles(refreshedProfiles);
          return;
        }

        if (error && !successPayload) {
          const message = extractFunctionErrorMessage(error, data);
          const existingProfile = await loadProfilesFromSupabase().then((items) => items.find((profile) => profile.email.toLowerCase() === normalizedEmail.toLowerCase()));
          if (existingProfile) {
            setProfiles(await loadProfilesFromSupabase());
            return;
          }
          throw new Error(message || 'No se pudo crear la cuenta en Supabase.');
        }

        if (!successPayload) {
          const message = typeof data?.message === 'string' && data.message.trim() ? data.message : 'La cuenta se creó en Supabase, pero la respuesta no indicó éxito.';
          const existingProfile = await loadProfilesFromSupabase().then((items) => items.find((profile) => profile.email.toLowerCase() === normalizedEmail.toLowerCase()));
          if (existingProfile) {
            setProfiles(await loadProfilesFromSupabase());
            return;
          }
          throw new Error(message);
        }

        const refreshedProfiles = await loadProfilesFromSupabase();
        setProfiles(refreshedProfiles);
        return;
      }

      if (!supabaseConfig.isConfigured && password.trim().length < 4) {
        throw new Error('La contraseña inicial debe tener al menos 4 caracteres.');
      }

      const newProfile: Profile = {
        id: `profile-${Date.now()}`,
        email: normalizedEmail,
        fullName: `${normalizedName} ${normalizedLastName}`.trim(),
        lastName: normalizedLastName,
        dni: normalizedDni || undefined,
        role,
        active,
        password: password.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      setProfiles((current) => [newProfile, ...current]);
    },
    [profiles],
  );

  const updateProfileByAdmin = useCallback(async ({ id, fullName, lastName, dni, email, role, active, password, adminPassword }: { id: string; fullName: string; lastName?: string; dni?: string; email: string; role: Role; active: boolean; password?: string; adminPassword: string }) => {
    if (!user || user.role !== 'admin') {
      throw new Error('Solo el administrador puede editar usuarios.');
    }

    if (!adminPassword.trim()) {
      throw new Error('La contraseña de administrador es obligatoria.');
    }

    const isAdminPasswordValid = await verifyAdminPassword(adminPassword, user.email);
    if (!isAdminPasswordValid) {
      throw new Error('La contraseña del administrador no es correcta.');
    }

    const normalizedEmail = email.trim();
    const normalizedName = fullName.trim();
    const normalizedLastName = (lastName ?? '').trim();
    const normalizedDni = (dni ?? '').trim();

    if (!normalizedEmail || !normalizedName || !normalizedLastName) {
      throw new Error('Nombre, apellidos y correo son obligatorios.');
    }

    const targetProfile = profiles.find((profile) => profile.id === id);
    if (supabase && supabaseConfig.isConfigured && targetProfile) {
      const accessToken = await getSupabaseSessionAccessToken();

      const finalFullName = `${normalizedName} ${normalizedLastName}`.trim();

      const { data, error } = await supabase.functions.invoke('admin-user-management', {
        body: {
          action: 'update',
          profileId: targetProfile.id,
          fullName: finalFullName,
          lastName: normalizedLastName,
          dni: normalizedDni,
          email: normalizedEmail,
          role,
          active,
          password: password && password.trim() ? password.trim() : '',
        },
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const successPayload = !!data && typeof data === 'object' && (
        (data as { ok?: unknown }).ok === true
        || (data as { success?: unknown }).success === true
        || (data as { updated?: unknown }).updated === true
      );
      const backendAlreadyNormalized = Boolean(
        data && typeof data === 'object' && typeof (data as { message?: unknown }).message === 'string'
        && /ya existe|ya estaba|recuper|sincroniz|ya no existe|ya estaba|no existe|already|duplicate|not found/i.test(String((data as { message?: string }).message))
      );

      if (error && !successPayload && !backendAlreadyNormalized) {
        const refreshedProfiles = await loadProfilesFromSupabase();
        const current = refreshedProfiles.find((profile) => profile.id === id || profile.email.toLowerCase() === normalizedEmail.toLowerCase());
        if (current && current.email.toLowerCase() === normalizedEmail.toLowerCase() && current.fullName === normalizedName) {
          setProfiles(refreshedProfiles);
          return;
        }

        const message = extractFunctionErrorMessage(error, data);
        throw new Error(message || 'No se pudo actualizar el usuario en Supabase.');
      }

      if (!successPayload && !backendAlreadyNormalized) {
        const refreshedProfiles = await loadProfilesFromSupabase();
        const current = refreshedProfiles.find((profile) => profile.id === id || profile.email.toLowerCase() === normalizedEmail.toLowerCase());
        if (current && current.email.toLowerCase() === normalizedEmail.toLowerCase() && current.fullName === normalizedName) {
          setProfiles(refreshedProfiles);
          return;
        }

        const message = typeof data?.message === 'string' && data.message.trim() ? data.message : 'La cuenta se actualizó en Supabase, pero la respuesta no indicó éxito.';
        throw new Error(message);
      }

      const refreshedProfiles = await loadProfilesFromSupabase();
      setProfiles(refreshedProfiles);
      return;
    }

    const finalFullName = `${normalizedName} ${normalizedLastName}`.trim();

    setProfiles((current) => current.map((profile) => {
      if (profile.id !== id) return profile;

      const nextProfile: Profile = {
        ...profile,
        fullName: finalFullName,
        lastName: normalizedLastName,
        dni: normalizedDni || undefined,
        email: normalizedEmail,
        role,
        active,
        ...(password && password.trim() ? { password: password.trim() } : {}),
      };

      return nextProfile;
    }));

    if (user.id === id) {
      setUser((current) => (current ? {
        ...current,
        fullName: finalFullName,
        lastName: normalizedLastName,
        dni: normalizedDni || undefined,
        email: normalizedEmail,
        role,
        active,
      } : current));
    }
  }, [profiles, user]);

  const deleteProfileByAdmin = useCallback(async ({ profileId, adminPassword }: { profileId: string; adminPassword: string }) => {
    if (!user || user.role !== 'admin') {
      throw new Error('Solo el administrador puede eliminar usuarios.');
    }

    if (!adminPassword.trim()) {
      throw new Error('La contraseña del administrador es obligatoria para eliminar la cuenta.');
    }

    const isAdminPasswordValid = await verifyAdminPassword(adminPassword, user.email);
    if (!isAdminPasswordValid) {
      throw new Error('La contraseña del administrador no es correcta.');
    }

    const targetProfile = profiles.find((profile) => profile.id === profileId);
    if (!targetProfile) {
      throw new Error('No se encontró el usuario a eliminar.');
    }

    if (supabase && supabaseConfig.isConfigured) {
      const accessToken = await getSupabaseSessionAccessToken();

      const { data, error } = await supabase.functions.invoke('admin-user-management', {
        body: {
          action: 'delete',
          profileId: targetProfile.id,
          authUserId: targetProfile.authUserId,
          email: targetProfile.email,
        },
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const successPayload = !!data && typeof data === 'object' && (data as { ok?: unknown }).ok === true;
      const backendAlreadyDeleted = Boolean(
        data && typeof data === 'object' && typeof (data as { message?: unknown }).message === 'string'
        && /ya no existe|ya estaba|eliminado|sin cuenta de autenticaci|no existe/i.test(String((data as { message?: string }).message))
      );
      const backendHasProfileRemovalError = Boolean(
        data && typeof data === 'object' && typeof (data as { message?: unknown }).message === 'string'
        && /permission denied for table|service_role|SUPABASE_SERVICE_ROLE_KEY|public.profiles/i.test(String((data as { message?: string }).message))
      );

      if (error && !successPayload && !backendAlreadyDeleted) {
        const message = extractFunctionErrorMessage(error, data);
        if (backendHasProfileRemovalError) {
          throw new Error('La Edge Function no pudo borrar el perfil porque no tiene permisos reales sobre public.profiles. Revisa la secret SUPABASE_SERVICE_ROLE_KEY y vuelve a desplegar la función.');
        }
        throw new Error(message || 'No se pudo eliminar el usuario.');
      }

      if (!successPayload && !backendAlreadyDeleted) {
        const message = typeof data?.message === 'string' && data.message.trim() ? data.message : 'La cuenta se eliminó en Supabase, pero la respuesta no indicó éxito.';
        if (backendHasProfileRemovalError) {
          throw new Error('La Edge Function no pudo borrar el perfil porque no tiene permisos reales sobre public.profiles. Revisa la secret SUPABASE_SERVICE_ROLE_KEY y vuelve a desplegar la función.');
        }
        throw new Error(message);
      }

      const refreshedProfiles = await loadProfilesFromSupabase();
      setProfiles(refreshedProfiles);
      return;
    }

    setProfiles((current) => current.filter((profile) => profile.id !== profileId));
  }, [profiles, supabase, user]);

  const createParticipant = useCallback((payload: Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>) => {
    const record: Participant = {
      id: `participant-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setParticipants((current) => [record, ...current]);
  }, []);

  const updateParticipant = useCallback((participantId: string, changes: Partial<Participant>) => {
    setParticipants((current) =>
      current.map((participant) =>
        participant.id === participantId
          ? { ...participant, ...changes, updatedAt: new Date().toISOString() }
          : participant,
      ),
    );
  }, []);

  const createActivity = useCallback((payload: Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>) => {
    const record: Activity = {
      id: `activity-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setActivities((current) => [record, ...current]);
  }, []);

  const updateActivity = useCallback((activityId: string, changes: Partial<Activity>) => {
    setActivities((current) =>
      current.map((activity) =>
        activity.id === activityId
          ? { ...activity, ...changes, updatedAt: new Date().toISOString() }
          : activity,
      ),
    );
  }, []);

  const deleteActivity = useCallback((activityId: string) => {
    setActivities((current) => current.filter((activity) => activity.id !== activityId));
    setAssignments((current) => current.filter((assignment) => assignment.activityId !== activityId));
  }, []);

  const assignActivityToGuest = useCallback((activityId: string, userId: string) => {
    setAssignments((current) => {
      const exists = current.some(
        (assignment) => assignment.activityId === activityId && assignment.userId === userId,
      );
      if (exists) {
        return current;
      }
      return [
        ...current,
        {
          id: `assignment-${Date.now()}`,
          activityId,
          userId,
          createdAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      profiles,
      participants,
      activities,
      assignments,
      loading,
      demoMode: demoModeEnabled,
      signIn,
      signOut,
      updateProfileAvatar,
      removeProfileAvatar,
      uploadProfileAvatar,
      changePassword,
      changeEmail,
      createAccount,
      updateProfileByAdmin,
      deleteProfileByAdmin,
      createParticipant,
      updateParticipant,
      createActivity,
      updateActivity,
      deleteActivity,
      assignActivityToGuest,
    }),
    [activities, assignments, changeEmail, changePassword, createAccount, createActivity, createParticipant, deleteActivity, deleteProfileByAdmin, loading, participants, profiles, removeProfileAvatar, signIn, signOut, updateActivity, updateParticipant, updateProfileByAdmin, user, updateProfileAvatar, uploadProfileAvatar, assignActivityToGuest],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return context;
}
