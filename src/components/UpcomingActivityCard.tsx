import { CalendarDays, ClipboardCheck, MapPin, Radio, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Activity } from '../types';
import { formatDate } from '../utils/format';

interface UpcomingActivityCardProps {
  activities: Activity[];
  compact?: boolean;
}

export function UpcomingActivityCard({ activities, compact = false }: UpcomingActivityCardProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const upcomingActivity = [...activities]
    .filter((activity) => {
      const date = new Date(`${activity.fechaInicio}T00:00:00`);
      return !Number.isNaN(date.getTime()) && date >= today;
    })
    .sort((left, right) => left.fechaInicio.localeCompare(right.fechaInicio))[0];

  if (!upcomingActivity) {
    return (
      <section className={`upcoming-activity-card empty ${compact ? 'compact' : ''}`}>
        <div className="upcoming-activity-icon"><Radio size={20} /></div>
        <div>
          <span className="upcoming-activity-label">Actividad en directo</span>
          <h3>No hay próximas actividades</h3>
          <p>La siguiente actividad aparecerá aquí automáticamente.</p>
        </div>
      </section>
    );
  }

  return (
    <section className={`upcoming-activity-card ${compact ? 'compact' : ''}`}>
      <div className="upcoming-activity-icon"><Radio size={20} /></div>
      <div className="upcoming-activity-copy">
        <h3>{upcomingActivity.nombre}</h3>
        <div className="upcoming-activity-title-line">
          <span className="upcoming-inline-fact"><CalendarDays size={14} /> {formatDate(upcomingActivity.fechaInicio)}</span>
          <span className="upcoming-inline-fact"><MapPin size={14} /> {upcomingActivity.ubicacion || 'Sin ubicación'}</span>
          <span className="upcoming-activity-capacity"><Users size={14} /> {upcomingActivity.plazas} plazas</span>
        </div>
      </div>
      <div className="upcoming-activity-actions">
        <Link to={`/activities/${upcomingActivity.id}`} className="upcoming-activity-cta">
          Ver actividad
        </Link>
        <Link to={`/activities/${upcomingActivity.id}/attendance`} className="upcoming-activity-attendance-button">
          <ClipboardCheck size={15} /> Asistencias
        </Link>
      </div>
    </section>
  );
}
