import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Plus } from 'lucide-react';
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
  const { activities, createActivity } = useAppContext();
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(activities[0]?.id ?? null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('pending');
  const [currentPage, setCurrentPage] = useState(1);
  const [form, setForm] = useState({ nombre: '', descripcion: '', fechaInicio: '', ubicacion: '', plazas: '20', coverImage: '' });
  const coverInputRef = useRef<HTMLInputElement | null>(null);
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
          <button type="button" className="primary-button" onClick={() => setIsCreateModalOpen(true)}>
            <Plus size={16} /> Crear actividad
          </button>
          <button type="button" className="secondary-button" onClick={() => undefined}>
            <BarChart3 size={16} /> Estadísticas
          </button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      {isCreateModalOpen && (
        <div className="modal-overlay" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-card wide-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Nueva actividad</p>
                <h3>Crear actividad</h3>
              </div>
              <button type="button" className="icon-button" onClick={() => setIsCreateModalOpen(false)} aria-label="Cerrar modal">
                ×
              </button>
            </div>

            <form onSubmit={(event) => {
              event.preventDefault();
              if (!form.nombre.trim()) return;

              const newActivity = createActivity({
                nombre: form.nombre.trim(),
                descripcion: form.descripcion.trim(),
                fechaInicio: form.fechaInicio,
                fechaFin: form.fechaInicio,
                ubicacion: form.ubicacion.trim(),
                plazas: Number(form.plazas) || 0,
                coverImage: form.coverImage,
                selectedParticipantIds: [],
                attendanceByParticipant: {},
              });

              setSelectedActivityId(newActivity.id);
              setForm({ nombre: '', descripcion: '', fechaInicio: '', ubicacion: '', plazas: '20', coverImage: '' });
              setIsCreateModalOpen(false);
            }} className="form-grid compact">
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
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        setForm((current) => ({ ...current, coverImage: String(reader.result ?? '') }));
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                  {form.coverImage ? (
                    <img src={form.coverImage} alt="Previsualización de la portada" className="cover-preview-image" />
                  ) : (
                    <div className="cover-upload-placeholder">
                      <span>Selecciona una imagen</span>
                    </div>
                  )}
                </div>
              </label>
              <label className="full-width">
                <span>Descripción</span>
                <textarea value={form.descripcion} onChange={(event) => setForm({ ...form, descripcion: event.target.value })} rows={4} />
              </label>
              <div className="form-actions">
                <button type="button" className="secondary-button" onClick={() => {
                  setIsCreateModalOpen(false);
                  if (coverInputRef.current) coverInputRef.current.value = '';
                }}>Cancelar</button>
                <button type="submit" className="primary-button">Guardar actividad</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <section className="panel-block activity-list-panel">
        <div className="block-header activity-header-with-tabs">
          <strong>Actividades</strong>
          <div className="activity-tabs" aria-label="Filtros de actividades">
            {(Object.keys(activityFilterLabels) as ActivityFilter[]).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                className={activityFilter === filterKey ? 'activity-tab active' : 'activity-tab'}
                onClick={() => handleFilterChange(filterKey)}
              >
                {activityFilterLabels[filterKey]}
              </button>
            ))}
          </div>
        </div>

        {currentPageActivities.length === 0 ? (
          <div className="empty-state-card">
            <p>No hay actividades {activityFilter === 'pending' ? 'pendientes' : activityFilter === 'completed' ? 'realizadas' : 'disponibles'}.</p>
          </div>
        ) : (
          <>
            <div className="list-table activity-list-wrapper">
              {currentPageActivities.map((activity) => {
                const isSelected = selectedActivity?.id === activity.id;
                const selectedCount = activity.selectedParticipantIds?.length ?? 0;

                return (
                  <button
                    key={activity.id}
                    type="button"
                    className={`activity-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedActivityId(activity.id)}
                  >
                    <div className="activity-card-cover" style={activity.coverImage ? { backgroundImage: `url(${activity.coverImage})` } : undefined}>
                      {!activity.coverImage && <span>{activity.nombre.slice(0, 2).toUpperCase()}</span>}
                    </div>

                    <div className="activity-card-content">
                      <div className="activity-card-header">
                        <div>
                          <h3>{activity.nombre}</h3>
                          <span>{activity.ubicacion || 'Sin ubicación'}</span>
                        </div>
                        <button
                          type="button"
                          className="tiny-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedActivityId(activity.id);
                          }}
                        >
                          Más info
                        </button>
                      </div>

                      <p>{activity.descripcion || 'Sin descripción'}</p>

                      <div className="activity-card-meta">
                        <span>{formatDate(activity.fechaInicio)}</span>
                        <span>{activity.plazas} plazas</span>
                        <span>{selectedCount} seleccionados</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {filteredActivities.length > pageSize && (
              <div className="pagination-row" aria-label="Paginación de actividades">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={currentPage === 1}
                >
                  Anterior
                </button>
                <span className="pagination-info">
                  Mostrando {Math.min((currentPage - 1) * pageSize + 1, filteredActivities.length)}-{Math.min(currentPage * pageSize, filteredActivities.length)} de {filteredActivities.length}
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
            )}
          </>
        )}

      </section>
    </div>
  );
}
