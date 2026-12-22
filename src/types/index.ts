export type Role = 'admin' | 'volunteer' | 'guest';

export interface Profile {
  id: string;
  authUserId?: string;
  email: string;
  fullName: string;
  lastName?: string;
  role: Role;
  active: boolean;
  avatarUrl?: string;
  password?: string;
  createdAt: string;
}

export interface ParticipantValidationStatus {
  nombre: boolean;
  apellidos: boolean;
  email: boolean;
  telefono: boolean;
  fechaNacimiento: boolean;
  valid: boolean;
  issues: string[];
}

export interface Participant {
  id: string;
  nombre: string;
  apellidos: string;
  dni?: string;
  email?: string;
  telefono?: string;
  fechaNacimiento?: string;
  aceptaProteccionDatos?: boolean;
  aceptaUsoImagen?: boolean;
  extras?: Record<string, unknown>;
  validation?: ParticipantValidationStatus;
  createdAt: string;
  updatedAt: string;
}

export type ActivityAttendanceStatus = 'pending' | 'attended' | 'absent';

export interface Activity {
  id: string;
  nombre: string;
  descripcion: string;
  fechaInicio: string;
  fechaFin: string;
  horaInicio?: string;
  ubicacion: string;
  plazas: number;
  coverImage?: string;
  participantIds?: string[];
  selectedParticipantIds?: string[];
  waitingParticipantIds?: string[];
  rejectedParticipantIds?: string[];
  participantSelectionMode?: 'manual' | 'automatic';
  attendanceByParticipant?: Record<string, ActivityAttendanceStatus>;
  authorizationByParticipant?: Record<string, boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityAssignment {
  id: string;
  activityId: string;
  userId: string;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  ownerProfileId: string;
  titulo: string;
  descripcion?: string;
  fecha: string;
  hora?: string;
  lugar?: string;
  visibilidad: 'publico' | 'personal';
  createdAt: string;
  updatedAt: string;
}

export interface AuditRecord {
  id: string;
  actorId?: string;
  actorName: string;
  actorEmail: string;
  actorRole: Role;
  action: string;
  entityType: 'activity' | 'participant';
  entityId?: string;
  entityName: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ImportPreviewRow {
  [key: string]: string | number | null;
}
