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
import { bootstrapAdmin, demoModeEnabled, supabaseConfig } from '../config/supabase';

const STORAGE_KEY = 'infoactivities-demo-data';
const SESSION_KEY = 'infoactivities-session';

const defaultProfiles: Profile[] = [
  {
    id: 'admin-1',
    email: 'admin',
    fullName: 'Administrador',
    role: 'admin',
    active: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'volunteer-1',
    email: 'voluntario@fesorcam.org',
    fullName: 'Voluntario Demo',
    role: 'volunteer',
    active: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'guest-1',
    email: 'invitado@fesorcam.org',
    fullName: 'Voluntario Invitado',
    role: 'guest',
    active: true,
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
  createAccount: (payload: { email: string; fullName: string; role: Role; password: string; active?: boolean }) => Promise<void>;
  createParticipant: (participant: Omit<Participant, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateParticipant: (participantId: string, changes: Partial<Participant>) => void;
  createActivity: (activity: Omit<Activity, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateActivity: (activityId: string, changes: Partial<Activity>) => void;
  deleteActivity: (activityId: string) => void;
  assignActivityToGuest: (activityId: string, userId: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function getInitialData() {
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
    const savedSession = localStorage.getItem(SESSION_KEY);
    if (savedSession) {
      try {
        const sessionUser = JSON.parse(savedSession) as Profile | null;
        if (sessionUser) {
          setUser(sessionUser);
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ profiles, participants, activities, assignments }));
  }, [profiles, participants, activities, assignments]);

  const signIn = useCallback(async (email: string, password: string) => {
    const cleaned = email.trim();
    const emailKey = cleaned.toLowerCase();
    const passwordKey = password.trim();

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

  const signOut = useCallback(() => {
    setUser(null);
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const createAccount = useCallback(
    async ({ email, fullName, role, password, active = true }: { email: string; fullName: string; role: Role; password: string; active?: boolean }) => {
      const normalizedEmail = email.trim();
      if (!normalizedEmail || !fullName.trim()) {
        throw new Error('Nombre y correo son obligatorios.');
      }

      const exists = profiles.some((profile) => profile.email.toLowerCase() === normalizedEmail.toLowerCase());
      if (exists) {
        throw new Error('Ya existe un usuario con ese correo.');
      }

      if (!supabaseConfig.isConfigured && password.trim().length < 4) {
        throw new Error('La contraseña inicial debe tener al menos 4 caracteres.');
      }

      const newProfile: Profile = {
        id: `profile-${Date.now()}`,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role,
        active,
        createdAt: new Date().toISOString(),
      };

      setProfiles((current) => [newProfile, ...current]);
    },
    [profiles],
  );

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
      createAccount,
      createParticipant,
      updateParticipant,
      createActivity,
      updateActivity,
      deleteActivity,
      assignActivityToGuest,
    }),
    [activities, assignments, createAccount, createActivity, createParticipant, deleteActivity, loading, participants, profiles, signIn, signOut, updateActivity, updateParticipant, user, assignActivityToGuest],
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
