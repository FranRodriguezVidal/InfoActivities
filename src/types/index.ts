export type Role = 'admin' | 'volunteer' | 'guest';

export interface Profile {
  id: string;
  authUserId?: string;
  email: string;
  fullName: string;
  lastName?: string;
  dni?: string;
  role: Role;
  active: boolean;
  avatarUrl?: string;
  password?: string;
  createdAt: string;
}

export interface Participant {
  id: string;
  nombre: string;
  apellidos: string;
  email?: string;
  fechaNacimiento?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  nombre: string;
  descripcion: string;
  fechaInicio: string;
  fechaFin: string;
  ubicacion: string;
  plazas: number;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityAssignment {
  id: string;
  activityId: string;
  userId: string;
  createdAt: string;
}

export interface ImportPreviewRow {
  [key: string]: string | number | null;
}
