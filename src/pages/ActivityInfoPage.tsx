import { ArrowLeft, CalendarDays, CheckCircle2, ClipboardCheck, Clock3, FileUp, MapPin, Pencil, Trash2, UserRoundX, UsersRound, UserX } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { findParticipantDuplicateMatch, normalizeParticipantRow, parseCsvFile, parseXlsxFile } from '../services/importExport';
import { formatDate } from '../utils/format';

type ActivityList = 'participants' | 'selected' | 'attendance' | 'waiting' | 'rejected';

export function ActivityInfoPage() {
  const { activityId } = useParams();
  const navigate = useNavigate();
  const { user, activities, participants, createParticipant, updateActivity } = useAppContext();
  const [activeList, setActiveList] = useState<ActivityList>('participants');
  const [importMessage, setImportMessage] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activity = activities.find((item) => item.id === activityId);

  if (!activity) {
    return (
      <div className="page-shell">
        <div className="page-header split-header">
          <div>
            <h2>Actividad no encontrada</h2>
          </div>
          <Link to="/activities" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver a actividades
          </Link>
        </div>
        <section className="panel-block empty-state">
          <p>No se ha encontrado la actividad solicitada.</p>
        </section>
      </div>
    );
  }

  const selectedIds = new Set(activity.selectedParticipantIds ?? []);
  const selectedParticipants = participants.filter((participant) => selectedIds.has(participant.id));

  const handleParticipantImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportMessage('');
    setIsImporting(true);

    try {
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      const rows = isCsv ? await parseCsvFile(file) : await parseXlsxFile(file);
      const importedIds = new Set<string>(activity.selectedParticipantIds ?? []);
      let importedCount = 0;

      for (const row of rows) {
        const normalized = normalizeParticipantRow(row as Record<string, unknown>);
        if (!normalized.validation.valid) continue;

        const existing = findParticipantDuplicateMatch(normalized.participant, participants);
        const importedParticipant = existing ?? await createParticipant({
          nombre: normalized.participant.nombre ?? '',
          apellidos: normalized.participant.apellidos ?? '',
          email: normalized.participant.email,
          dni: normalized.participant.dni,
          telefono: normalized.participant.telefono,
          fechaNacimiento: normalized.participant.fechaNacimiento,
        });

        if (!importedIds.has(importedParticipant.id)) {
          importedIds.add(importedParticipant.id);
          importedCount += 1;
        }
      }

      if (importedIds.size > selectedIds.size) {
        await updateActivity(activity.id, { selectedParticipantIds: [...importedIds] });
      }

      setActiveList('participants');
      setImportMessage(importedCount
        ? `${importedCount} participante${importedCount === 1 ? '' : 's'} añadido${importedCount === 1 ? '' : 's'} a la actividad.`
        : 'No se encontraron participantes nuevos válidos en el archivo.');
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : 'No se pudo importar el archivo.');
    } finally {
      setIsImporting(false);
      event.target.value = '';
    }
  };

  const tabs = [
    { id: 'participants' as const, label: 'Participantes', icon: UsersRound, count: selectedParticipants.length },
    { id: 'selected' as const, label: 'Seleccionados', icon: CheckCircle2, count: selectedParticipants.length },
    { id: 'waiting' as const, label: 'Lista de espera', icon: Clock3, count: 0 },
    { id: 'rejected' as const, label: 'Lista negra / rechazados', icon: UserRoundX, count: 0 },
    { id: 'attendance' as const, label: 'Asistencias', icon: ClipboardCheck, count: Object.values(activity.attendanceByParticipant ?? {}).filter((status) => status === 'attended').length },
  ];

  return (
    <div className="page-shell activity-detail-page">
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        hidden
        onChange={handleParticipantImport}
      />
      <div className="page-header split-header">
        <div className="activity-detail-header-actions">
          <section className="activity-detail-summary">
            <div className="activity-detail-cover" style={activity.coverImage ? { backgroundImage: `url(${activity.coverImage})` } : undefined}>
              {!activity.coverImage && <span>{activity.nombre.slice(0, 2).toUpperCase()}</span>}
            </div>
            <div className="activity-detail-summary-content">
              <div className="activity-detail-title-row">
                <h2>{activity.nombre}</h2>
                <div className="activity-detail-facts">
                  <span><CalendarDays size={14} /> {formatDate(activity.fechaInicio)} · {activity.horaInicio || '09:00'}</span>
                  <span><MapPin size={14} /> {activity.ubicacion || 'Sin ubicación'}</span>
                  <span><UsersRound size={14} /> {activity.plazas} plazas</span>
                </div>
              </div>
              <p>{activity.descripcion || 'Esta actividad no tiene descripción.'}</p>
            </div>
            {user?.role !== 'guest' && <div className="activity-detail-actions">
              <button
                type="button"
                className="management-button info-button import-button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isImporting}
              >
                <FileUp size={14} /> {isImporting ? 'Importando...' : 'Cargar CSV / XLSX'}
              </button>
              <button
                type="button"
                className="management-button edit-button"
                onClick={() => navigate('/activities', { state: { editActivityId: activity.id } })}
              >
                <Pencil size={14} /> Editar
              </button>
              <button
                type="button"
                className="management-button delete-button"
                onClick={() => navigate('/activities', { state: { deleteActivityId: activity.id } })}
              >
                <Trash2 size={14} /> Eliminar
              </button>
            </div>}
            <Link to={user?.role === 'guest' ? '/' : '/activities'} className="secondary-button back-link-button activity-detail-back-button">
              <ArrowLeft size={15} /> {user?.role === 'guest' ? 'Volver al inicio' : 'Volver a actividades'}
            </Link>
          </section>
        </div>
      </div>

      <section className="panel-block activity-participants-panel">
        {importMessage && <div className="activity-import-message">{importMessage}</div>}
        <div className="activity-list-tabs" role="tablist" aria-label="Listas de participantes">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            if (tab.id === 'attendance') {
              return (
                <Link
                  key={tab.id}
                  to={`/activities/${activity.id}/attendance`}
                  className="activity-list-tab attendance-tab"
                >
                  <Icon size={16} />
                  {tab.label}
                  <span className="tab-count">{tab.count}</span>
                </Link>
              );
            }

            return (
            <button
                key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeList === tab.id}
              className={`activity-list-tab ${activeList === tab.id ? 'active' : ''} ${tab.id === 'rejected' ? 'rejected' : ''}`}
              onClick={() => setActiveList(tab.id)}
              >
                <Icon size={16} />
                {tab.label}
                <span className="tab-count">{tab.count}</span>
            </button>
            );
          })}
        </div>

        <div className="activity-list-content">
          {(activeList === 'participants' || activeList === 'selected' || activeList === 'attendance') && selectedParticipants.length > 0 ? (
            selectedParticipants.map((participant) => (
              <div key={participant.id} className="list-row activity-participant-row">
                <div className="participant-avatar-mini">
                  {participant.nombre.charAt(0)}{participant.apellidos.charAt(0)}
                </div>
                <div>
                  <strong>{participant.nombre} {participant.apellidos}</strong>
                  <small>{participant.email || 'Sin email'}</small>
                </div>
                {activeList === 'attendance' && (
                  <span className={`status-badge ${activity.attendanceByParticipant?.[participant.id] === 'attended' ? 'success' : activity.attendanceByParticipant?.[participant.id] === 'absent' ? 'fail' : 'warning'}`}>
                    {activity.attendanceByParticipant?.[participant.id] === 'attended'
                      ? 'Asistió'
                      : activity.attendanceByParticipant?.[participant.id] === 'absent'
                        ? 'No asistió'
                        : 'Pendiente'}
                  </span>
                )}
              </div>
            ))
          ) : (
            <div className="activity-list-empty-state">
              <UserX size={30} />
              <strong>
                {activeList === 'participants'
                  ? 'Todavía no hay participantes en esta actividad'
                  : activeList === 'selected'
                    ? 'Todavía no hay participantes seleccionados'
                  : activeList === 'attendance'
                    ? 'No hay participantes para registrar asistencia'
                  : activeList === 'waiting'
                    ? 'La lista de espera está vacía'
                    : 'No hay personas rechazadas'}
              </strong>
              <p>Más adelante podrás gestionar aquí esta lista.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
