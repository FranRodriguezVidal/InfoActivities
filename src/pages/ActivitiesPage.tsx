import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, CalendarDays, MapPin, Plus, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { formatDate } from '../utils/format';

type ActivityFilter = 'pending' | 'completed' | 'all';

const activityFilterLabels: Record<ActivityFilter, string> = {
  pending: 'Pendientes',
  completed: 'Realizadas',
  all: 'Todas',
};

function isActivityPast(activityDate: string) {
  const today = new Date();
  const normalized = new Date(`${activityDate}T00:00:00`);
  today.setHours(0, 0, 0, 0);
  return normalized < today;
}

export function ActivitiesPage() {
  const { activities, createActivity, updateActivity, deleteActivity } = useAppContext();
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(activities[0]?.id ?? null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('pending');
  const [currentPage, setCurrentPage] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string>('');
  const [form, setForm] = useState({
    nombre: '',
    descripcion: '',
    fechaInicio: '',
    ubicacion: '',
    plazas: '20',
    coverImage: '',
  });
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const openCreateModal = () => {
    setEditingActivityId(null);
    setForm({ nombre: '', descripcion: '', fechaInicio: '', ubicacion: '', plazas: '20', coverImage: '' });
    setIsCreateModalOpen(true);
  };

  const openEditModal = (activity: (typeof activities)[number]) => {
    setEditingActivityId(activity.id);
    setForm({
      nombre: activity.nombre,
      descripcion: activity.descripcion,
      fechaInicio: activity.fechaInicio,
      ubicacion: activity.ubicacion,
      plazas: String(activity.plazas),
      coverImage: activity.coverImage ?? '',
    });
    setIsCreateModalOpen(true);
  };
  const pageSize = 3;

  const filteredActivities = useMemo(() => {
    const nextActivities = [...activities].sort((a, b) => new Date(b.fechaInicio).getTime() - new Date(a.fechaInicio).getTime());

    if (activityFilter === 'pending') {
      return nextActivities.filter((activity) => !isActivityPast(activity.fechaInicio));
    }

    if (activityFilter === 'completed') {
      return nextActivities.filter((activity) => isActivityPast(activity.fechaInicio));
    }

    return nextActivities;
  }, [activities, activityFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredActivities.length / pageSize));

  const currentPageActivities = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredActivities.slice(startIndex, startIndex + pageSize);
  }, [currentPage, filteredActivities]);

  const selectedActivity = useMemo(
    () => activities.find((activity) => activity.id === selectedActivityId) ?? filteredActivities[0] ?? activities[0] ?? null,
    [activities, filteredActivities, selectedActivityId],
  );

  const handleFilterChange = (nextFilter: ActivityFilter) => {
    setActivityFilter(nextFilter);
    setCurrentPage(1);
  };

  return (
    <div className="page-shell">
      <div className="page-header split-header">
        <div>
          <h2>Gestión de actividades</h2>
        </div>
        <div className="button-group">
          <button type="button" className="secondary-button" onClick={() => undefined}>
            <BarChart3 size={16} /> Estadísticas
          </button>
          <button type="button" className="primary-button" onClick={openCreateModal}>
            <Plus size={16} /> Crear actividad
          </button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      {isCreateModalOpen && (
        <div className="modal-overlay" onClick={() => { setIsCreateModalOpen(false); setEditingActivityId(null); }}>
          <div className="modal-card wide-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">{editingActivityId ? 'Editar actividad' : 'Nueva actividad'}</p>
                <h3>{editingActivityId ? 'Editar actividad' : 'Crear actividad'}</h3>
              </div>
              <button type="button" className="icon-button" onClick={() => { setIsCreateModalOpen(false); setEditingActivityId(null); }} aria-label="Cerrar modal">
                ×
              </button>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                setFormError('');

                if (!form.nombre.trim()) {
                  setFormError('El nombre de la actividad es obligatorio.');
                  return;
                }

                if (!form.fechaInicio) {
                  setFormError('Selecciona una fecha de inicio.');
                  return;
                }

                if (!form.ubicacion.trim()) {
                  setFormError('La ubicación es obligatoria.');
                  return;
                }

                const activityChanges = {
                  nombre: form.nombre.trim(),
                  descripcion: form.descripcion.trim(),
                  fechaInicio: form.fechaInicio,
                  fechaFin: form.fechaInicio,
                  ubicacion: form.ubicacion.trim(),
                  plazas: Number(form.plazas) || 0,
                  coverImage: form.coverImage,
                };

                if (editingActivityId) {
                  updateActivity(editingActivityId, activityChanges);
                  setSelectedActivityId(editingActivityId);
                  setForm({ nombre: '', descripcion: '', fechaInicio: '', ubicacion: '', plazas: '20', coverImage: '' });
                  setEditingActivityId(null);
                  setIsCreateModalOpen(false);
                  return;
                }

                void (async () => {
                  setIsSubmitting(true);

                  try {
                    const newActivity = await createActivity({
                      ...activityChanges,
                      selectedParticipantIds: [],
                      attendanceByParticipant: {},
                    });

                    setSelectedActivityId(newActivity.id);
                    setForm({ nombre: '', descripcion: '', fechaInicio: '', ubicacion: '', plazas: '20', coverImage: '' });
                    setIsCreateModalOpen(false);
                  } catch (error) {
                    const message = error instanceof Error ? error.message : 'No se pudo crear la actividad.';
                    setFormError(message);
                  } finally {
                    setIsSubmitting(false);
                  }
                })();
              }}
              className="form-grid compact"
            >
              <label>
                <span>Nombre</span>
                <input value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} />
              </label>
              <label>
                <span>Ubicación</span>
                <input value={form.ubicacion} onChange={(event) => setForm({ ...form, ubicacion: event.target.value })} />
              </label>
              <label>
                <span>Plazas</span>
                <input type="number" min="1" value={form.plazas} onChange={(event) => setForm({ ...form, plazas: event.target.value })} />
              </label>
              <label>
                <span>Fecha inicio</span>
                <input type="date" value={form.fechaInicio} onChange={(event) => setForm({ ...form, fechaInicio: event.target.value })} />
              </label>
              <label className="full-width">
                <span>Imagen de portada</span>
                <div className="image-upload-box">
                  {form.coverImage ? (
                    <>
                      <img src={form.coverImage} alt="Previsualización de portada" className="cover-preview-image" />
                      <button type="button" className="secondary-button cover-upload-button" onClick={() => coverInputRef.current?.click()}>
                        Cambiar imagen
                      </button>
                    </>
                  ) : (
                    <div className="cover-upload-placeholder">
                      <span>Ninguna imagen seleccionada</span>
                    </div>
                  )}
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) {
                        return;
                      }

                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setForm((current) => ({ ...current, coverImage: reader.result as string }));
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </div>
              </label>
              <label className="full-width">
                <span>Descripción</span>
                <textarea value={form.descripcion} onChange={(event) => setForm({ ...form, descripcion: event.target.value })} rows={4} />
              </label>

              {formError && <div className="form-error-message full-span-field">{formError}</div>}

              <div className="form-actions full-width">
                <button type="button" className="secondary-button" onClick={() => { setIsCreateModalOpen(false); setEditingActivityId(null); }}>
                  Cancelar
                </button>
                <button type="submit" className="primary-button" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Creando actividad...'
                    : editingActivityId
                      ? <><Pencil size={16} /> Guardar cambios</>
                      : <><Plus size={16} /> Crear actividad</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <section className="panel-block activity-list-panel">
        <div className="block-header activity-header-with-tabs">
          <strong>Actividades</strong>
          <div className="activity-tabs" aria-label="Filtros de actividades">
            {(Object.keys(activityFilterLabels) as ActivityFilter[]).map((filterName) => (
              <button
                key={filterName}
                type="button"
                className={`activity-tab ${activityFilter === filterName ? 'active' : ''}`}
                onClick={() => handleFilterChange(filterName)}
              >
                {activityFilterLabels[filterName]}
              </button>
            ))}
          </div>
        </div>

        {currentPageActivities.length === 0 ? (
          <p className="muted-copy">No hay actividades en este filtro.</p>
        ) : (
          <>
            <div className="activity-list-wrapper">
              {currentPageActivities.map((activity) => (
                <article
                  key={activity.id}
                  className={`activity-card ${isActivityPast(activity.fechaInicio) ? 'completed' : 'pending'} ${selectedActivity?.id === activity.id ? 'selected' : ''}`}
                  onClick={() => setSelectedActivityId(activity.id)}
                >
                  <div
                    className="activity-card-cover"
                    style={activity.coverImage ? { backgroundImage: `url(${activity.coverImage})` } : undefined}
                  >
                    {!activity.coverImage && <span>{activity.nombre.slice(0, 2).toUpperCase()}</span>}
                  </div>

                  <div className="activity-card-content">
                    <div className="activity-card-header">
                      <h3>{activity.nombre}</h3>
                      <span className={`status-pill ${isActivityPast(activity.fechaInicio) ? 'completed' : 'pending'}`}>
                        {isActivityPast(activity.fechaInicio) ? 'Realizada' : 'Pendiente'}
                      </span>
                    </div>

                    <div className="activity-meta">
                      <span>
                        <MapPin size={14} />
                        {activity.ubicacion}
                      </span>
                      <span>
                        <CalendarDays size={14} />
                        {formatDate(activity.fechaInicio)}
                      </span>
                    </div>

                    {selectedActivity?.id === activity.id && (
                      <div className="activity-card-footer" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => openEditModal(activity)}
                        >
                          <Pencil size={15} /> Editar
                        </button>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => {
                            const confirmed = window.confirm(`¿Seguro que quieres eliminar la actividad «${activity.nombre}»? Esta acción no se puede deshacer.`);
                            if (!confirmed) return;
                            deleteActivity(activity.id);
                            setSelectedActivityId((currentId) => {
                              if (currentId !== activity.id) return currentId;
                              return activities.find((item) => item.id !== activity.id)?.id ?? null;
                            });
                          }}
                        >
                          <Trash2 size={15} /> Eliminar
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <div className="pagination-row">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1}
              >
                Anterior
              </button>
              <span className="pagination-info">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                disabled={currentPage === totalPages}
              >
                Siguiente
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}