import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, supabaseConfig } from '../config/supabase';
import { useAppContext } from '../context/AppContext';
import type { CalendarEvent } from '../types';

const weekDays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
type CalendarView = 'day' | 'week' | 'month';

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function CalendarPage() {
  const { user, activities } = useAppContext();
  const today = new Date();
  const [visibleMonth, setVisibleMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [calendarView, setCalendarView] = useState<CalendarView>('month');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventError, setEventError] = useState('');
  const [eventToDelete, setEventToDelete] = useState<CalendarEvent | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState({
    titulo: '',
    descripcion: '',
    fecha: '',
    hora: '',
    lugar: '',
    visibilidad: 'personal' as 'publico' | 'personal',
  });

  const loadEvents = useCallback(async () => {
    if (!supabase || !supabaseConfig.isConfigured) return;
    const { data } = await supabase
      .from('calendar_events')
      .select('*')
      .order('fecha', { ascending: true });
    setEvents((data ?? []).map((item) => ({
      id: item.id,
      ownerProfileId: item.owner_profile_id,
      titulo: item.titulo,
      descripcion: item.descripcion ?? undefined,
      fecha: String(item.fecha).slice(0, 10),
      hora: item.hora ? String(item.hora).slice(0, 5) : undefined,
      lugar: item.lugar ?? undefined,
      visibilidad: item.visibilidad,
      createdAt: item.created_at,
      updatedAt: item.updated_at,
    })));
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const createEvent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEventError('');
    if (!user || !supabase || !supabaseConfig.isConfigured) {
      setEventError('Supabase no está disponible para crear el evento.');
      return;
    }
    if (!eventForm.titulo.trim() || !eventForm.fecha) {
      setEventError('El título y la fecha son obligatorios.');
      return;
    }

    const payload = {
      owner_profile_id: user.id,
      titulo: eventForm.titulo.trim(),
      descripcion: eventForm.descripcion.trim() || null,
      fecha: eventForm.fecha,
      hora: eventForm.hora || null,
      lugar: eventForm.lugar.trim() || null,
      visibilidad: eventForm.visibilidad,
    };
    const { error } = editingEventId
      ? await supabase.from('calendar_events').update(payload).eq('id', editingEventId)
      : await supabase.from('calendar_events').insert(payload);
    if (error) {
      setEventError(error.message || `No se pudo ${editingEventId ? 'actualizar' : 'crear'} el evento.`);
      return;
    }

    setEventForm({ titulo: '', descripcion: '', fecha: '', hora: '', lugar: '', visibilidad: 'personal' });
    setEditingEventId(null);
    setIsEventModalOpen(false);
    await loadEvents();
  };

  const openEditEvent = (event: CalendarEvent) => {
    setSelectedDate(null);
    setEditingEventId(event.id);
    setEventForm({
      titulo: event.titulo,
      descripcion: event.descripcion ?? '',
      fecha: event.fecha,
      hora: event.hora ?? '',
      lugar: event.lugar ?? '',
      visibilidad: event.visibilidad,
    });
    setEventError('');
    setIsEventModalOpen(true);
  };

  const closeDeleteModal = () => {
    setEventToDelete(null);
    setDeletePassword('');
    setShowDeletePassword(false);
    setEventError('');
  };

  const deleteEvent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!eventToDelete || !user?.email || !supabase) return;
    if (!deletePassword.trim()) {
      setEventError('Introduce tu contraseña actual.');
      return;
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: deletePassword.trim(),
    });
    if (signInError || !data.user) {
      setEventError('La contraseña actual no es correcta.');
      return;
    }

    const { error } = await supabase
      .from('calendar_events')
      .delete()
      .eq('id', eventToDelete.id);
    if (error) {
      setEventError(error.message || 'No se pudo eliminar el evento.');
      return;
    }

    closeDeleteModal();
    await loadEvents();
  };

  const calendarDays = useMemo(() => {
    if (calendarView === 'day') return [new Date(visibleMonth)];

    if (calendarView === 'week') {
      const weekStart = new Date(visibleMonth);
      weekStart.setDate(visibleMonth.getDate() - ((visibleMonth.getDay() + 6) % 7));
      return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + index);
        return date;
      });
    }

    const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const lastDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0);
    const weekCount = Math.ceil((mondayOffset + lastDay.getDate()) / 7);
    const gridStart = new Date(firstDay);
    gridStart.setDate(firstDay.getDate() - mondayOffset);

    return Array.from({ length: weekCount * 7 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      return date;
    });
  }, [calendarView, visibleMonth]);

  const selectedActivities = activities.filter((activity) => activity.fechaInicio === selectedDate);
  const selectedEvents = events.filter((event) => event.fecha === selectedDate);

  const monthLabel = visibleMonth.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="page-shell calendar-page">
      <section className="panel-block real-calendar-panel">
        <div className="calendar-month-header">
          <h2 className="calendar-page-title">Calendario</h2>
          <button
            type="button"
            className="icon-button"
            onClick={() => setVisibleMonth((current) => {
              const next = new Date(current);
              if (calendarView === 'day') next.setDate(next.getDate() - 1);
              else if (calendarView === 'week') next.setDate(next.getDate() - 7);
              else return new Date(next.getFullYear(), next.getMonth() - 1, 1);
              return next;
            })}
            aria-label="Periodo anterior"
          >
            <ChevronLeft size={18} />
          </button>
          <h3>{calendarView === 'day'
            ? visibleMonth.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
            : calendarView === 'week'
              ? `Semana del ${calendarDays[0].toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`
              : monthLabel}</h3>
          <button
            type="button"
            className="icon-button"
            onClick={() => setVisibleMonth((current) => {
              const next = new Date(current);
              if (calendarView === 'day') next.setDate(next.getDate() + 1);
              else if (calendarView === 'week') next.setDate(next.getDate() + 7);
              else return new Date(next.getFullYear(), next.getMonth() + 1, 1);
              return next;
            })}
            aria-label="Periodo siguiente"
          >
            <ChevronRight size={18} />
          </button>
          <div className="activity-tabs calendar-view-tabs">
            <button type="button" className={`activity-tab ${calendarView === 'day' ? 'active' : ''}`} onClick={() => setCalendarView('day')}>Día</button>
            <button type="button" className={`activity-tab ${calendarView === 'week' ? 'active' : ''}`} onClick={() => setCalendarView('week')}>Semana</button>
            <button type="button" className={`activity-tab ${calendarView === 'month' ? 'active' : ''}`} onClick={() => setCalendarView('month')}>Mes</button>
          </div>
          <button type="button" className="primary-button calendar-create-button" onClick={() => {
            setEditingEventId(null);
            setEventForm({ titulo: '', descripcion: '', fecha: '', hora: '', lugar: '', visibilidad: 'personal' });
            setIsEventModalOpen(true);
          }}>
            <Plus size={15} /> Crear evento
          </button>
          <Link to="/" className="secondary-button back-link-button calendar-back-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>

        {calendarView !== 'day' && (
          <div className="calendar-weekdays">
            {weekDays.map((day) => <strong key={day}>{day}</strong>)}
          </div>
        )}

        <div className={`calendar-grid calendar-view-${calendarView}`}>
          {calendarDays.map((date) => {
            const dateKey = toLocalDateKey(date);
            const dayActivities = activities.filter((activity) => activity.fechaInicio === dateKey);
            const dayEvents = events.filter((event) => event.fecha === dateKey);
            const combinedEvents = [
              ...dayActivities.map((activity) => ({ id: `activity-${activity.id}`, type: 'activity' as const, activity })),
              ...dayEvents.map((event) => ({ id: `event-${event.id}`, type: 'event' as const, event })),
            ];
            const isCurrentMonth = date.getMonth() === visibleMonth.getMonth();
            const isToday = dateKey === toLocalDateKey(today);
            if (calendarView === 'month' && !isCurrentMonth) {
              return <div key={dateKey} className="calendar-day empty-calendar-day" aria-hidden="true" />;
            }

            return (
              <div
                key={dateKey}
                className={`calendar-day ${isCurrentMonth ? '' : 'outside-month'} ${isToday ? 'today' : ''}`}
                onClick={() => setSelectedDate(dateKey)}
                role={combinedEvents.length ? 'button' : undefined}
                tabIndex={combinedEvents.length ? 0 : undefined}
                onKeyDown={(keyEvent) => {
                  if (combinedEvents.length && (keyEvent.key === 'Enter' || keyEvent.key === ' ')) {
                    keyEvent.preventDefault();
                    setSelectedDate(dateKey);
                  }
                }}
              >
                <span className="calendar-day-number">{date.getDate()}</span>
                <div className="calendar-day-markers">
                  {dayActivities.slice(0, 4).map((activity) => <span key={activity.id} className="calendar-marker activity-marker" title={activity.nombre} />)}
                  {dayEvents.slice(0, 4).map((event) => <span key={event.id} className={`calendar-marker ${event.visibilidad === 'publico' ? 'event-marker' : 'personal-event-marker'}`} title={`${event.titulo} · ${event.visibilidad === 'publico' ? 'Público' : 'Personal'}`} />)}
                  {combinedEvents.length > 8 && <small>+{combinedEvents.length - 8}</small>}
                </div>
              </div>
            );
          })}
        </div>
        <div className="calendar-legend" aria-label="Leyenda del calendario">
          <span><i className="calendar-marker activity-marker" /> Actividad</span>
          <span><i className="calendar-marker event-marker" /> Evento público</span>
          <span><i className="calendar-marker personal-event-marker" /> Evento personal</span>
        </div>
      </section>

      {isEventModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setIsEventModalOpen(false)}>
          <div className="modal-card calendar-event-modal" onClick={(clickEvent) => clickEvent.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingEventId ? 'Editar evento' : 'Crear evento'}</h3>
              <button type="button" className="icon-button" onClick={() => {
                setIsEventModalOpen(false);
                setEditingEventId(null);
              }}>×</button>
            </div>
            <form className="form-grid compact" onSubmit={createEvent}>
              <label className="full-width">
                <span>Título</span>
                <input value={eventForm.titulo} onChange={(event) => setEventForm({ ...eventForm, titulo: event.target.value })} />
              </label>
              <label className="full-width">
                <span>Descripción</span>
                <textarea rows={3} value={eventForm.descripcion} onChange={(event) => setEventForm({ ...eventForm, descripcion: event.target.value })} />
              </label>
              <label>
                <span>Fecha</span>
                <input type="date" value={eventForm.fecha} onChange={(event) => setEventForm({ ...eventForm, fecha: event.target.value })} />
              </label>
              <label>
                <span>Hora</span>
                <input type="time" value={eventForm.hora} onChange={(event) => setEventForm({ ...eventForm, hora: event.target.value })} />
              </label>
              <label>
                <span>Lugar</span>
                <input value={eventForm.lugar} onChange={(event) => setEventForm({ ...eventForm, lugar: event.target.value })} />
              </label>
              <label>
                <span>Visibilidad</span>
                <select value={eventForm.visibilidad} onChange={(event) => setEventForm({ ...eventForm, visibilidad: event.target.value as 'publico' | 'personal' })}>
                  <option value="personal">Personal</option>
                  <option value="publico">Público</option>
                </select>
              </label>
              {eventError && <div className="form-error-message full-width">{eventError}</div>}
              <div className="form-actions full-width">
                <button type="button" className="secondary-button" onClick={() => setIsEventModalOpen(false)}>Cancelar</button>
                <button type="submit" className="primary-button">{editingEventId ? 'Guardar cambios' : 'Crear evento'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedDate && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setSelectedDate(null)}>
          <div className="modal-card calendar-day-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>{new Date(`${selectedDate}T00:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
              <button type="button" className="icon-button" onClick={() => setSelectedDate(null)}>×</button>
            </div>
            <div className="calendar-day-modal-list">
              {selectedActivities.map((activity) => (
                <Link key={activity.id} to={`/activities/${activity.id}`} className="calendar-day-modal-item activity-item">
                  <span className="calendar-marker activity-marker" />
                  <div><strong>{activity.nombre}</strong><small>{activity.horaInicio || '09:00'} · {activity.ubicacion || 'Sin ubicación'}</small></div>
                </Link>
              ))}
              {selectedEvents.map((event) => (
                <div key={event.id} className="calendar-day-modal-item event-item">
                  <span className={`calendar-marker ${event.visibilidad === 'publico' ? 'event-marker' : 'personal-event-marker'}`} />
                  <div><strong>{event.titulo}</strong><small>{event.hora || 'Todo el día'} · {event.lugar || 'Sin lugar'}</small></div>
                  {event.ownerProfileId === user?.id && (
                    <div className="calendar-day-event-actions">
                      <button type="button" className="management-button edit-button" onClick={() => openEditEvent(event)}>
                        <Pencil size={13} /> Editar
                      </button>
                      <button type="button" className="management-button delete-button" onClick={() => {
                        setSelectedDate(null);
                        setEventToDelete(event);
                      }}>
                        <Trash2 size={13} /> Eliminar
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {selectedActivities.length === 0 && selectedEvents.length === 0 && (
                <div className="activity-list-empty-state"><strong>No hay nada programado este día</strong></div>
              )}
            </div>
          </div>
        </div>
      )}

      {eventToDelete && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={closeDeleteModal}>
          <div className="modal-card" onClick={(clickEvent) => clickEvent.stopPropagation()}>
            <div className="modal-header">
              <h3>Eliminar evento</h3>
              <button type="button" className="icon-button" onClick={closeDeleteModal}>×</button>
            </div>
            <p>¿Seguro que quieres eliminar <strong>{eventToDelete.titulo}</strong>? Esta acción requiere tu contraseña actual.</p>
            <form className="modal-form" onSubmit={deleteEvent}>
              <label>
                <span>Contraseña actual</span>
                <div className="password-input-wrap">
                  <input type={showDeletePassword ? 'text' : 'password'} value={deletePassword} onChange={(event) => { setDeletePassword(event.target.value); setEventError(''); }} autoComplete="current-password" />
                  <button type="button" className="password-toggle" onClick={() => setShowDeletePassword((current) => !current)} aria-label={showDeletePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showDeletePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              {eventError && <div className="form-error-message">{eventError}</div>}
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={closeDeleteModal}>Cancelar</button>
                <button type="submit" className="primary-button danger-button">Eliminar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
