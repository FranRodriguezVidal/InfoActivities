import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, CalendarDays, ClipboardCheck, Eye, EyeOff, Info, MapPin, Plus, Pencil, Search, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  const navigate = useNavigate();
  const location = useLocation();
  const { activities, createActivity, updateActivity, deleteActivity } = useAppContext();
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(activities[0]?.id ?? null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string>('');
  const [activityToDelete, setActivityToDelete] = useState<(typeof activities)[number] | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStatisticsModalOpen, setIsStatisticsModalOpen] = useState(false);
  const [form, setForm] = useState({
    nombre: '',
    descripcion: '',
    fechaInicio: '',
    horaInicio: '09:00',
    ubicacion: '',
    plazas: '20',
    coverImage: '',
  });
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const action = location.state as { editActivityId?: string; deleteActivityId?: string; createActivity?: boolean } | null;
    if (!action) return;

    if (action.createActivity) {
      openCreateModal();
      navigate('/activities', { replace: true, state: null });
      return;
    }

    const target = activities.find((activity) =>
      activity.id === (action.editActivityId ?? action.deleteActivityId),
    );
    if (!target) return;

    if (action.editActivityId) {
      openEditModal(target);
    } else {
      setActivityToDelete(target);
      setDeletePassword('');
      setDeleteError('');
      setShowDeletePassword(false);
    }

    navigate('/activities', { replace: true, state: null });
  }, [activities, location.state, navigate]);

  const openCreateModal = () => {
    setEditingActivityId(null);
    setForm({ nombre: '', descripcion: '', fechaInicio: '', horaInicio: '09:00', ubicacion: '', plazas: '20', coverImage: '' });
    setIsCreateModalOpen(true);
  };

  const openEditModal = (activity: (typeof activities)[number]) => {
    setEditingActivityId(activity.id);
    setForm({
      nombre: activity.nombre,
      descripcion: activity.descripcion,
      fechaInicio: activity.fechaInicio,
      horaInicio: activity.horaInicio ?? '09:00',
      ubicacion: activity.ubicacion,
      plazas: String(activity.plazas),
      coverImage: activity.coverImage ?? '',
    });
    setIsCreateModalOpen(true);
  };
  const pageSize = 2;

  const filteredActivities = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es');
    const nextActivities = [...activities]
      .filter((activity) => {
        if (!normalizedSearch) return true;

        const searchableTitle = activity.nombre.toLocaleLowerCase('es');
        const searchableDescription = (activity.descripcion ?? '').toLocaleLowerCase('es');
        const searchableDateNumbers = activity.fechaInicio.replace(/\D/g, '');
        const isNumericSearch = /^\d+$/.test(normalizedSearch);

        return searchableTitle.includes(normalizedSearch)
          || searchableDescription.includes(normalizedSearch)
          || (isNumericSearch && searchableDateNumbers.includes(normalizedSearch));
      })
      .sort((a, b) => new Date(b.fechaInicio).getTime() - new Date(a.fechaInicio).getTime());

    if (activityFilter === 'pending') {
      return nextActivities.filter((activity) => !isActivityPast(activity.fechaInicio));
    }

    if (activityFilter === 'completed') {
      return nextActivities.filter((activity) => isActivityPast(activity.fechaInicio));
    }

    return nextActivities;
  }, [activities, activityFilter, searchTerm]);

  const activityStatistics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pending = activities.filter((activity) => new Date(`${activity.fechaInicio}T00:00:00`) >= today).length;
    const completed = activities.length - pending;
    const totalCapacity = activities.reduce((sum, activity) => sum + Math.max(0, activity.plazas), 0);
    const selected = activities.reduce((sum, activity) => sum + (activity.selectedParticipantIds?.length ?? 0), 0);
    const waiting = activities.reduce((sum, activity) => sum + (activity.waitingParticipantIds?.length ?? 0), 0);
    const rejected = activities.reduce((sum, activity) => sum + (activity.rejectedParticipantIds?.length ?? 0), 0);
    const attendanceValues = activities.flatMap((activity) => Object.values(activity.attendanceByParticipant ?? {}));
    const attended = attendanceValues.filter((status) => status === 'attended').length;
    const absent = attendanceValues.filter((status) => status === 'absent').length;
    const attendancePending = attendanceValues.filter((status) => status === 'pending').length;
    const attendanceResolved = attended + absent;
    const participationRate = totalCapacity ? Math.round((selected / totalCapacity) * 100) : 0;
    const attendanceRate = attendanceResolved ? Math.round((attended / attendanceResolved) * 100) : 0;
    const commitmentRate = activities.length ? Math.round((attendanceRate * 0.75) + (participationRate * 0.25)) : 0;
    const noShowProbability = attendanceResolved ? Math.round((absent / attendanceResolved) * 100) : null;

    return {
      total: activities.length,
      pending,
      completed,
      totalCapacity,
      selected,
      waiting,
      rejected,
      attended,
      absent,
      attendancePending,
      participationRate,
      attendanceRate,
      commitmentRate,
      noShowProbability,
      averageCapacity: activities.length ? Math.round(totalCapacity / activities.length) : 0,
      averageSelected: activities.length ? Math.round(selected / activities.length) : 0,
    };
  }, [activities]);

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

  const closeDeleteModal = () => {
    setActivityToDelete(null);
    setDeletePassword('');
    setDeleteError('');
    setShowDeletePassword(false);
  };

  const handleDeleteActivity = async () => {
    if (!activityToDelete) return;

    setDeleteError('');
    setIsDeleting(true);

    try {
      await deleteActivity(activityToDelete.id, deletePassword);
      setSelectedActivityId((currentId) =>
        currentId === activityToDelete.id
          ? activities.find((item) => item.id !== activityToDelete.id)?.id ?? null
          : currentId,
      );
      closeDeleteModal();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'No se pudo eliminar la actividad.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page-shell activities-page">
      <div className="page-header split-header">
        <div>
          <h2>Actividades</h2>
        </div>
        <div className="button-group">
          <button type="button" className="secondary-button statistics-button" onClick={() => setIsStatisticsModalOpen(true)}>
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
          <div className="modal-card activity-editor-card" onClick={(event) => event.stopPropagation()}>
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
                  horaInicio: form.horaInicio,
                  ubicacion: form.ubicacion.trim(),
                  plazas: Number(form.plazas) || 0,
                  coverImage: form.coverImage,
                };

                if (editingActivityId) {
                  void (async () => {
                    setIsSubmitting(true);
                    try {
                      await updateActivity(editingActivityId, activityChanges);
                      setSelectedActivityId(editingActivityId);
                      setForm({ nombre: '', descripcion: '', fechaInicio: '', horaInicio: '09:00', ubicacion: '', plazas: '20', coverImage: '' });
                      setEditingActivityId(null);
                      setIsCreateModalOpen(false);
                    } catch (error) {
                      setFormError(error instanceof Error ? error.message : 'No se pudo actualizar la actividad.');
                    } finally {
                      setIsSubmitting(false);
                    }
                  })();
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
                    setForm({ nombre: '', descripcion: '', fechaInicio: '', horaInicio: '09:00', ubicacion: '', plazas: '20', coverImage: '' });
                    setIsCreateModalOpen(false);
                  } catch (error) {
                    const message = error instanceof Error ? error.message : 'No se pudo crear la actividad.';
                    setFormError(message);
                  } finally {
                    setIsSubmitting(false);
                  }
                })();
              }}
              className="form-grid compact activity-editor-form"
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
              <label>
                <span>Hora inicio</span>
                <input type="time" value={form.horaInicio} onChange={(event) => setForm({ ...form, horaInicio: event.target.value })} />
              </label>
              <label className="activity-cover-field">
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
              <label className="activity-description-field">
                <span>Descripción</span>
                <textarea value={form.descripcion} onChange={(event) => setForm({ ...form, descripcion: event.target.value })} rows={3} />
              </label>

              {formError && <div className="form-error-message full-span-field">{formError}</div>}

              <div className="form-actions activity-form-actions">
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
          <div className="activity-header-controls">
            <div className="search-row activity-search-box">
              <Search size={15} />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Buscar título, descripción o números de fecha"
                aria-label="Buscar actividades"
              />
            </div>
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
                  onClick={() => {
                    setSelectedActivityId(activity.id);
                    navigate(`/activities/${activity.id}`);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelectedActivityId(activity.id);
                      navigate(`/activities/${activity.id}`);
                    }
                  }}
                  role="link"
                  tabIndex={0}
                  aria-label={`Ver información de ${activity.nombre}`}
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
                        {formatDate(activity.fechaInicio)} · {activity.horaInicio || '09:00'}
                      </span>
                    </div>

                    <div className="activity-card-footer" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        className="management-button attendance-button"
                        onClick={() => navigate(`/activities/${activity.id}/attendance`)}
                      >
                        <ClipboardCheck size={15} /> Asistencias
                      </button>
                      <button
                        type="button"
                        className="management-button info-button"
                        onClick={() => navigate(`/activities/${activity.id}`)}
                      >
                        <Info size={15} /> Ver info
                      </button>
                      <button
                        type="button"
                        className="management-button edit-button"
                        onClick={() => openEditModal(activity)}
                      >
                        <Pencil size={15} /> Editar
                      </button>
                      <button
                        type="button"
                        className="management-button delete-button"
                        onClick={() => {
                          setActivityToDelete(activity);
                          setDeletePassword('');
                          setDeleteError('');
                          setShowDeletePassword(false);
                        }}
                      >
                        <Trash2 size={15} /> Eliminar
                      </button>
                    </div>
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

      {isStatisticsModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setIsStatisticsModalOpen(false)}>
          <div className="modal-card participant-statistics-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Resumen anónimo</p>
                <h3>Estadísticas de actividades</h3>
              </div>
              <button type="button" className="icon-button" onClick={() => setIsStatisticsModalOpen(false)}>×</button>
            </div>

            <p className="statistics-privacy-note">Métricas globales agregadas. No se muestran nombres de participantes.</p>
            <div className="anonymous-stats-grid">
              <div><span>Total actividades</span><strong>{activityStatistics.total}</strong></div>
              <div><span>Pendientes</span><strong>{activityStatistics.pending}</strong></div>
              <div><span>Realizadas</span><strong>{activityStatistics.completed}</strong></div>
              <div><span>Compromiso</span><strong>{activityStatistics.commitmentRate}%</strong></div>
              <div><span>Ocupación</span><strong>{activityStatistics.participationRate}%</strong></div>
              <div><span>Asistencia</span><strong>{activityStatistics.attendanceRate}%</strong></div>
              <div><span>Plazas totales</span><strong>{activityStatistics.totalCapacity}</strong></div>
              <div><span>Probabilidad de faltar</span><strong>{activityStatistics.noShowProbability === null ? 'Sin datos' : `${activityStatistics.noShowProbability}%`}</strong></div>
            </div>

            <div className="anonymous-stat-panels">
              <section className="anonymous-stat-panel">
                <h4>Participantes</h4>
                <div className="anonymous-metric-list">
                  <span>Seleccionados <strong>{activityStatistics.selected}</strong></span>
                  <span>En lista de espera <strong>{activityStatistics.waiting}</strong></span>
                  <span>Rechazados <strong>{activityStatistics.rejected}</strong></span>
                  <span>Media seleccionados/actividad <strong>{activityStatistics.averageSelected}</strong></span>
                </div>
              </section>
              <section className="anonymous-stat-panel">
                <h4>Asistencia</h4>
                <div className="anonymous-metric-list">
                  <span>Asistencias registradas <strong>{activityStatistics.attended}</strong></span>
                  <span>Faltas registradas <strong>{activityStatistics.absent}</strong></span>
                  <span>Pendientes <strong>{activityStatistics.attendancePending}</strong></span>
                </div>
              </section>
              <section className="anonymous-stat-panel">
                <h4>Capacidad</h4>
                <div className="anonymous-metric-list">
                  <span>Plazas ofrecidas <strong>{activityStatistics.totalCapacity}</strong></span>
                  <span>Media plazas/actividad <strong>{activityStatistics.averageCapacity}</strong></span>
                  <span>Plazas ocupadas <strong>{activityStatistics.selected}</strong></span>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {activityToDelete && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={closeDeleteModal}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Eliminar actividad</h3>
              <button type="button" className="icon-button" onClick={closeDeleteModal} aria-label="Cerrar modal de eliminación">
                ×
              </button>
            </div>
            <p>
              ¿Seguro que quieres eliminar <strong>{activityToDelete.nombre}</strong>? Esta acción requiere confirmar con tu contraseña actual.
            </p>
            <form className="modal-form" onSubmit={(event) => {
              event.preventDefault();
              void handleDeleteActivity();
            }}>
              <label>
                <span>Contraseña actual</span>
                <div className="password-input-wrap">
                  <input
                    type={showDeletePassword ? 'text' : 'password'}
                    value={deletePassword}
                    onChange={(event) => {
                      setDeletePassword(event.target.value);
                      setDeleteError('');
                    }}
                    placeholder="Introduce tu contraseña actual"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowDeletePassword((current) => !current)}
                    aria-label={showDeletePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showDeletePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              {deleteError && <div className="form-error-message full-span-field">{deleteError}</div>}
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={closeDeleteModal}>Cancelar</button>
                <button type="submit" className="primary-button danger-button" disabled={isDeleting}>
                  {isDeleting ? 'Eliminando...' : 'Eliminar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}