import { useAppContext } from '../context/AppContext';
import { UpcomingActivityCard } from '../components/UpcomingActivityCard';

export function GuestPage() {
  const { user, activities, assignments } = useAppContext();

  if (!user) return null;

  const assignedIds = new Set(assignments.filter((assignment) => assignment.userId === user.id).map((assignment) => assignment.activityId));
  const guestActivities = activities.filter((activity) => assignedIds.has(activity.id));

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Voluntario invitado</p>
          <h2>Mis actividades asignadas</h2>
        </div>
      </div>

      {guestActivities.length === 0 ? (
        <div className="empty-state">
          <h3>No tienes actividades asignadas</h3>
          <p>El administrador aún no ha vinculado ninguna actividad a tu cuenta.</p>
        </div>
      ) : (
        <div className="activity-grid">
          {guestActivities.map((activity) => (
            <article key={activity.id} className="activity-card">
              <h3>{activity.nombre}</h3>
              <p>{activity.descripcion}</p>
              <ul>
                <li>Ubicación: {activity.ubicacion}</li>
                <li>Plazas: {activity.plazas}</li>
                <li>Fecha: {activity.fechaInicio} · {activity.horaInicio || '09:00'}</li>
              </ul>
            </article>
          ))}
        </div>
      )}

      <UpcomingActivityCard activities={guestActivities} />
    </div>
  );
}
