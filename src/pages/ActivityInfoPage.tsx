import { ArrowLeft, CalendarDays, CheckCircle2, ClipboardCheck, Clock3, FileUp, GitCompareArrows, Info, ListChecks, Mail, MapPin, Pencil, Plus, Sparkles, Trash2, UserRoundCheck, UserRoundX, UsersRound, UserX } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { findParticipantDuplicateMatch, normalizeParticipantRow, parseCsvFile, parseXlsxFile } from '../services/importExport';
import { formatDate } from '../utils/format';

type ActivityList = 'participants' | 'selected' | 'attendance' | 'waiting' | 'rejected';

function isMinor(fechaNacimiento?: string): boolean {
  if (!fechaNacimiento) return false;
  const birthDate = new Date(`${fechaNacimiento}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return false;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  if (
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() < birthDate.getDate())
  ) {
    age -= 1;
  }
  return age < 18;
}

export function ActivityInfoPage() {
  const { activityId } = useParams();
  const navigate = useNavigate();
  const { user, activities, participants, createParticipant, updateParticipant, updateActivity } = useAppContext();
  const [activeList, setActiveList] = useState<ActivityList>('participants');
  const [importMessage, setImportMessage] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [participantInfo, setParticipantInfo] = useState<(typeof participants)[number] | null>(null);
  const [isUpdatingSelection, setIsUpdatingSelection] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [comparisonSort, setComparisonSort] = useState<'commitment-desc' | 'commitment-asc' | 'attendance-desc' | 'attendance-asc' | 'absence-desc' | 'absence-asc'>('commitment-desc');
  const [isParticipantModalOpen, setIsParticipantModalOpen] = useState(false);
  const [participantForm, setParticipantForm] = useState({ nombre: '', apellidos: '', dni: '', email: '', telefono: '', fechaNacimiento: '' });
  const [participantFormError, setParticipantFormError] = useState('');
  const [isCreatingParticipant, setIsCreatingParticipant] = useState(false);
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
  const waitingIds = new Set(activity.waitingParticipantIds ?? []);
  const rejectedIds = new Set(activity.rejectedParticipantIds ?? []);
  const selectedParticipants = participants.filter((participant) => selectedIds.has(participant.id));
  const waitingParticipants = participants.filter((participant) => waitingIds.has(participant.id));
  const rejectedParticipants = participants.filter((participant) => rejectedIds.has(participant.id));
  const activityParticipantIds = new Set([
    ...(activity.participantIds ?? []),
    ...selectedIds,
    ...waitingIds,
    ...rejectedIds,
  ]);
  const activityParticipants = participants.filter((participant) => activityParticipantIds.has(participant.id));
  const visibleParticipants = activeList === 'participants'
    ? activityParticipants
    : activeList === 'selected'
      ? selectedParticipants
      : activeList === 'waiting'
        ? waitingParticipants
        : rejectedParticipants;

  const getComparisonMetrics = (participantId: string) => {
    let attended = 0;
    let absent = 0;
    let pending = 0;
    let participations = 0;

    for (const currentActivity of activities) {
      if (!(currentActivity.selectedParticipantIds ?? []).includes(participantId)) continue;
      participations += 1;
      const status = currentActivity.attendanceByParticipant?.[participantId] ?? 'pending';
      if (status === 'attended') attended += 1;
      else if (status === 'absent') absent += 1;
      else pending += 1;
    }

    const resolved = attended + absent;
    const attendanceRate = resolved > 0 ? Math.round((attended / resolved) * 100) : 0;
    const noShowProbability = resolved > 0 ? Math.round((absent / resolved) * 100) : null;
    const commitment = resolved > 0
      ? Math.round((attended * 100 / Math.max(1, resolved)) * 0.8 + Math.min(participations, 10) * 2)
      : Math.min(participations * 5, 20);

    return { attended, absent, pending, participations, attendanceRate, noShowProbability, commitment: Math.min(commitment, 100) };
  };

  const comparedParticipants = participants
    .filter((participant) => compareIds.has(participant.id))
    .map((participant) => ({ participant, metrics: getComparisonMetrics(participant.id) }))
    .sort((left, right) => {
      if (comparisonSort === 'commitment-asc') return left.metrics.commitment - right.metrics.commitment;
      if (comparisonSort === 'attendance-desc') return right.metrics.attendanceRate - left.metrics.attendanceRate;
      if (comparisonSort === 'attendance-asc') return left.metrics.attendanceRate - right.metrics.attendanceRate;
      if (comparisonSort === 'absence-desc') return (right.metrics.noShowProbability ?? -1) - (left.metrics.noShowProbability ?? -1);
      if (comparisonSort === 'absence-asc') return (left.metrics.noShowProbability ?? 101) - (right.metrics.noShowProbability ?? 101);
      return right.metrics.commitment - left.metrics.commitment;
    });

  const toggleCompareParticipant = (participantId: string) => {
    setCompareIds((current) => {
      const next = new Set(current);
      if (next.has(participantId)) next.delete(participantId);
      else next.add(participantId);
      return next;
    });
  };

  const openComparison = (participantIds: string[]) => {
    setCompareIds(new Set(participantIds));
    setComparisonOpen(true);
    setCompareMode(false);
  };

  const persistParticipantList = async (
    participantId: string,
    destination: 'selected' | 'waiting' | 'rejected' | 'unselect' | 'remove',
  ) => {
    setIsUpdatingSelection(true);
    try {
      const nextSelected = new Set(selectedIds);
      const nextWaiting = new Set(waitingIds);
      const nextRejected = new Set(rejectedIds);
      nextSelected.delete(participantId);
      nextWaiting.delete(participantId);
      nextRejected.delete(participantId);

      if (destination === 'selected') nextSelected.add(participantId);
      if (destination === 'waiting') nextWaiting.add(participantId);
      if (destination === 'rejected') nextRejected.add(participantId);

      await updateActivity(activity.id, {
        participantIds: destination === 'remove'
          ? [...activityParticipantIds].filter((id) => id !== participantId)
          : [...activityParticipantIds],
        selectedParticipantIds: [...nextSelected],
        waitingParticipantIds: [...nextWaiting],
        rejectedParticipantIds: [...nextRejected],
        participantSelectionMode: 'manual',
      });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const applyAutomaticSelection = async () => {
    const eligibleIds = [...selectedIds, ...waitingIds];
    const uniqueEligibleIds = [...new Set(eligibleIds)];
    const ordered = uniqueEligibleIds.sort((leftId, rightId) => {
      const left = participants.find((participant) => participant.id === leftId);
      const right = participants.find((participant) => participant.id === rightId);
      return String(left?.createdAt ?? '').localeCompare(String(right?.createdAt ?? ''));
    });
    const nextSelected = ordered.slice(0, Math.max(0, activity.plazas));
    const nextWaiting = ordered.slice(Math.max(0, activity.plazas));

    setIsUpdatingSelection(true);
    try {
      await updateActivity(activity.id, {
        participantIds: [...activityParticipantIds],
        selectedParticipantIds: nextSelected,
        waitingParticipantIds: nextWaiting,
        rejectedParticipantIds: [...rejectedIds],
        participantSelectionMode: 'automatic',
      });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const removeAllParticipants = async () => {
    if (activityParticipantIds.size === 0) return;
    setIsUpdatingSelection(true);
    try {
      await updateActivity(activity.id, {
        participantIds: [],
        selectedParticipantIds: [],
        waitingParticipantIds: [],
        rejectedParticipantIds: [],
        participantSelectionMode: 'manual',
      });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const createAndAttachParticipant = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setParticipantFormError('');
    if (!participantForm.nombre.trim() || !participantForm.apellidos.trim() || !participantForm.email.trim() || !participantForm.fechaNacimiento) {
      setParticipantFormError('Nombre, apellidos, email y fecha de nacimiento son obligatorios.');
      return;
    }
    if (participantForm.dni && !/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(participantForm.dni.toUpperCase())) {
      setParticipantFormError('El documento debe ser un DNI o NIE válido.');
      return;
    }

    setIsCreatingParticipant(true);
    try {
      const participantPayload = {
        nombre: participantForm.nombre.trim(),
        apellidos: participantForm.apellidos.trim(),
        email: participantForm.email.trim().toLowerCase(),
        dni: participantForm.dni.trim().toUpperCase(),
        telefono: participantForm.telefono.replace(/\D/g, '').slice(0, 9),
        fechaNacimiento: participantForm.fechaNacimiento,
      };
      const existing = findParticipantDuplicateMatch(participantPayload, participants);
      const participant = existing
        ? await updateParticipant(existing.id, {
            ...participantPayload,
            extras: existing.extras,
          })
        : await createParticipant(participantPayload);
      await updateActivity(activity.id, {
        participantIds: [...activityParticipantIds, participant.id],
        selectedParticipantIds: [...selectedIds],
        waitingParticipantIds: [...waitingIds],
        rejectedParticipantIds: [...rejectedIds],
      });
      setIsParticipantModalOpen(false);
      setParticipantForm({ nombre: '', apellidos: '', dni: '', email: '', telefono: '', fechaNacimiento: '' });
      setActiveList('participants');
    } catch (error) {
      setParticipantFormError(error instanceof Error ? error.message : 'No se pudo crear el participante.');
    } finally {
      setIsCreatingParticipant(false);
    }
  };

  const deselectAllParticipants = async () => {
    if (selectedIds.size === 0) return;
    setIsUpdatingSelection(true);
    try {
      await updateActivity(activity.id, {
        participantIds: [...activityParticipantIds],
        selectedParticipantIds: [],
        waitingParticipantIds: [...waitingIds],
        rejectedParticipantIds: [...rejectedIds],
        participantSelectionMode: 'manual',
      });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const restoreCurrentListToPending = async () => {
    setIsUpdatingSelection(true);
    try {
      await updateActivity(activity.id, {
        participantIds: [...activityParticipantIds],
        selectedParticipantIds: [...selectedIds],
        waitingParticipantIds: activeList === 'waiting' ? [] : [...waitingIds],
        rejectedParticipantIds: activeList === 'rejected' ? [] : [...rejectedIds],
        participantSelectionMode: 'manual',
      });
    } finally {
      setIsUpdatingSelection(false);
    }
  };

  const handleParticipantImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImportMessage('');
    setIsImporting(true);

    try {
      const isCsv = file.name.toLowerCase().endsWith('.csv');
      const rows = isCsv ? await parseCsvFile(file) : await parseXlsxFile(file);
      const importedIds = new Set<string>([
        ...(activity.selectedParticipantIds ?? []),
        ...(activity.waitingParticipantIds ?? []),
        ...(activity.rejectedParticipantIds ?? []),
      ]);
      let workingParticipants = [...participants];
      let importedCount = 0;
      let mergedCount = 0;
      let invalidCount = 0;
      let failedCount = 0;

      for (const row of rows) {
        const normalized = normalizeParticipantRow(row as Record<string, unknown>);
        if (!normalized.validation.valid) {
          invalidCount += 1;
          continue;
        }

        try {
          const existing = findParticipantDuplicateMatch(normalized.participant, workingParticipants);
          const importedParticipant = existing
            ? await updateParticipant(existing.id, {
                nombre: normalized.participant.nombre || existing.nombre,
                apellidos: normalized.participant.apellidos || existing.apellidos,
                email: normalized.participant.email || existing.email,
                telefono: normalized.participant.telefono || existing.telefono,
                dni: normalized.participant.dni || existing.dni,
                fechaNacimiento: normalized.participant.fechaNacimiento || existing.fechaNacimiento,
                aceptaProteccionDatos: normalized.participant.aceptaProteccionDatos ?? existing.aceptaProteccionDatos,
                aceptaUsoImagen: normalized.participant.aceptaUsoImagen ?? existing.aceptaUsoImagen,
                extras: { ...(existing.extras ?? {}), ...(normalized.participant.extras ?? {}) },
              })
            : await createParticipant({
                nombre: normalized.participant.nombre ?? '',
                apellidos: normalized.participant.apellidos ?? '',
                email: normalized.participant.email,
                dni: normalized.participant.dni,
                telefono: normalized.participant.telefono,
                fechaNacimiento: normalized.participant.fechaNacimiento,
                aceptaProteccionDatos: normalized.participant.aceptaProteccionDatos,
                aceptaUsoImagen: normalized.participant.aceptaUsoImagen,
                extras: normalized.participant.extras,
              });

          if (existing) {
            mergedCount += 1;
            workingParticipants = workingParticipants.map((participant) =>
              participant.id === importedParticipant.id ? importedParticipant : participant,
            );
          } else {
            workingParticipants = [importedParticipant, ...workingParticipants];
          }

          if (!importedIds.has(importedParticipant.id)) {
            importedIds.add(importedParticipant.id);
            importedCount += 1;
          }
        } catch {
          failedCount += 1;
        }
      }

      if (importedIds.size > selectedIds.size) {
        const allIds = [...importedIds];
        await updateActivity(activity.id, {
          participantIds: allIds,
          selectedParticipantIds: [...selectedIds],
          waitingParticipantIds: [...waitingIds],
          rejectedParticipantIds: [...rejectedIds],
        });
      }

      setActiveList('participants');
      setImportMessage(importedCount
        ? `${importedCount} añadido${importedCount === 1 ? '' : 's'} · ${mergedCount} fusionado${mergedCount === 1 ? '' : 's'} · ${invalidCount} no válido${invalidCount === 1 ? '' : 's'} · ${failedCount} con error.`
        : 'No se encontraron participantes nuevos válidos en el archivo.');
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : 'No se pudo importar el archivo.');
    } finally {
      setIsImporting(false);
      event.target.value = '';
    }
  };

  const tabs = [
    { id: 'participants' as const, label: 'Participantes', icon: UsersRound, count: activityParticipants.length },
    { id: 'selected' as const, label: 'Seleccionados', icon: CheckCircle2, count: selectedParticipants.length },
    { id: 'waiting' as const, label: 'Lista de espera', icon: Clock3, count: waitingParticipants.length },
    { id: 'rejected' as const, label: 'Lista negra / rechazados', icon: UserRoundX, count: rejectedParticipants.length },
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

        <div className="activity-selection-toolbar">
          <span>Selección</span>
          {activeList === 'participants' && (
            <button type="button" className="management-button create-participant-button" onClick={() => setIsParticipantModalOpen(true)}>
              <Plus size={14} /> Crear participante
            </button>
          )}
          {activeList === 'selected' ? (
            <>
              <button
                type="button"
                className="management-button mail-selected-button"
                onClick={() => {
                  const emails = selectedParticipants.map((participant) => participant.email).filter(Boolean);
                  if (emails.length) window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}`;
                }}
                disabled={selectedParticipants.length === 0}
              >
                <Mail size={14} /> Enviar correo a seleccionados
              </button>
              <button
                type="button"
                className="management-button edit-button"
                onClick={() => void deselectAllParticipants()}
                disabled={isUpdatingSelection || selectedParticipants.length === 0}
              >
                <UserRoundCheck size={14} /> Deseleccionar a todos
              </button>
            </>
          ) : activeList === 'waiting' || activeList === 'rejected' ? (
            <>
              <button
                type="button"
                className="management-button mail-selected-button"
                onClick={() => {
                  const list = activeList === 'waiting' ? waitingParticipants : rejectedParticipants;
                  const emails = list.map((participant) => participant.email).filter(Boolean);
                  if (emails.length) window.location.href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}`;
                }}
                disabled={(activeList === 'waiting' ? waitingParticipants.length : rejectedParticipants.length) === 0}
              >
                <Mail size={14} /> Enviar correo a {activeList === 'waiting' ? 'lista de espera' : 'rechazados'}
              </button>
              <button
                type="button"
                className="management-button pending-button"
                onClick={() => void restoreCurrentListToPending()}
                disabled={isUpdatingSelection || (activeList === 'waiting' ? waitingParticipants.length : rejectedParticipants.length) === 0}
              >
                <UsersRound size={14} /> Volver todos a pendientes
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`activity-mode-button ${(activity.participantSelectionMode ?? 'manual') === 'manual' ? 'active' : ''}`}
                onClick={() => void updateActivity(activity.id, { participantSelectionMode: 'manual' })}
                disabled={isUpdatingSelection}
              >
                <ListChecks size={14} /> Selección manual
              </button>
              <button
                type="button"
                className={`activity-mode-button ${(activity.participantSelectionMode ?? 'manual') === 'automatic' ? 'active' : ''}`}
                onClick={() => void applyAutomaticSelection()}
                disabled={isUpdatingSelection}
              >
                <Sparkles size={14} /> Selección automática
              </button>
            </>
          )}
          {!compareMode ? (
            <button type="button" className="management-button compare-button" onClick={() => {
              setCompareMode(true);
              setCompareIds(new Set());
            }}>
              <GitCompareArrows size={14} /> Comparar
            </button>
          ) : (
            <>
              <button type="button" className="management-button compare-button" onClick={() => openComparison([...compareIds])} disabled={compareIds.size < 2}>
                <GitCompareArrows size={14} /> Comparar participantes ({compareIds.size})
              </button>
              <button type="button" className="management-button compare-button" onClick={() => openComparison(visibleParticipants.map((participant) => participant.id))} disabled={visibleParticipants.length < 2}>
                <GitCompareArrows size={14} /> Comparar todos
              </button>
              <button type="button" className="secondary-button" onClick={() => {
                setCompareMode(false);
                setCompareIds(new Set());
              }}>
                Cancelar
              </button>
            </>
          )}
          <button type="button" className="management-button delete-button" onClick={() => void removeAllParticipants()} disabled={isUpdatingSelection || activityParticipantIds.size === 0}>
            <Trash2 size={14} /> Eliminar todos
          </button>
        </div>

        <div className="activity-list-content">
          {((activeList === 'participants' && activityParticipants.length > 0)
            || (activeList === 'selected' && selectedParticipants.length > 0)
            || (activeList === 'waiting' && waitingParticipants.length > 0)
            || (activeList === 'rejected' && rejectedParticipants.length > 0)) ? (
            (activeList === 'participants'
              ? activityParticipants
              : activeList === 'selected'
                ? selectedParticipants
                : activeList === 'waiting'
                  ? waitingParticipants
                  : rejectedParticipants).map((participant) => (
              <div key={participant.id} className={`list-row activity-participant-row ${compareMode && compareIds.has(participant.id) ? 'comparison-selected' : ''}`}>
                {compareMode && (
                  <label className="compare-checkbox" onClick={(event) => event.stopPropagation()}>
                    <input type="checkbox" checked={compareIds.has(participant.id)} onChange={() => toggleCompareParticipant(participant.id)} aria-label={`Comparar a ${participant.nombre} ${participant.apellidos}`} />
                  </label>
                )}
                <div className="participant-avatar-mini">
                  {participant.nombre.charAt(0)}{participant.apellidos.charAt(0)}
                </div>
                <div>
                  <strong>{participant.nombre} {participant.apellidos}</strong>
                  <small>{participant.email || 'Sin email'}</small>
                </div>
                {isMinor(participant.fechaNacimiento) && (
                  <label className="minor-authorization-check">
                    <input
                      type="checkbox"
                      checked={activity.authorizationByParticipant?.[participant.id] ?? false}
                      onChange={(event) => void updateActivity(activity.id, {
                        authorizationByParticipant: {
                          ...(activity.authorizationByParticipant ?? {}),
                          [participant.id]: event.target.checked,
                        },
                      })}
                    />
                    <span>Posee autorización ({activity.authorizationByParticipant?.[participant.id] ? 'SÍ' : 'NO'})</span>
                  </label>
                )}
                <div className="activity-participant-actions">
                  {activeList === 'participants' && (
                    <span className={`activity-participant-state ${selectedIds.has(participant.id) ? 'selected' : waitingIds.has(participant.id) ? 'waiting' : rejectedIds.has(participant.id) ? 'rejected' : 'pending'}`}>
                      {selectedIds.has(participant.id) ? 'Seleccionado' : waitingIds.has(participant.id) ? 'En espera' : rejectedIds.has(participant.id) ? 'Rechazado' : 'Pendiente'}
                    </span>
                  )}
                  <button type="button" className="management-button info-button" onClick={() => setParticipantInfo(participant)}>
                    <Info size={13} /> Ver info
                  </button>
                  {activeList === 'selected' ? (
                    <button type="button" className="management-button edit-button" onClick={() => void persistParticipantList(participant.id, 'unselect')} disabled={isUpdatingSelection}>
                      <UserRoundCheck size={13} /> Deseleccionar
                    </button>
                  ) : selectedIds.has(participant.id) ? (
                    <button type="button" className="management-button edit-button" onClick={() => void persistParticipantList(participant.id, 'unselect')} disabled={isUpdatingSelection}>
                      <UserRoundCheck size={13} /> Deseleccionar
                    </button>
                  ) : (
                    <button type="button" className="management-button edit-button" onClick={() => void persistParticipantList(participant.id, 'selected')} disabled={isUpdatingSelection}>
                      <UserRoundCheck size={13} /> Seleccionar
                    </button>
                  )}
                  {activeList !== 'waiting' && !waitingIds.has(participant.id) && (
                    <button type="button" className="management-button waiting-button" onClick={() => void persistParticipantList(participant.id, 'waiting')} disabled={isUpdatingSelection}>
                      <Clock3 size={13} /> Espera
                    </button>
                  )}
                  {activeList !== 'rejected' && !rejectedIds.has(participant.id) && (
                    <button type="button" className="management-button rejected-button" onClick={() => void persistParticipantList(participant.id, 'rejected')} disabled={isUpdatingSelection}>
                      <UserRoundX size={13} /> Rechazar
                    </button>
                  )}
                  {(activeList === 'waiting' || activeList === 'rejected') && (
                    <button type="button" className="management-button pending-button" onClick={() => void persistParticipantList(participant.id, 'unselect')} disabled={isUpdatingSelection}>
                      <UsersRound size={13} /> Volver a pendientes
                    </button>
                  )}
                  <button type="button" className="management-button delete-button" onClick={() => void persistParticipantList(participant.id, 'remove')} disabled={isUpdatingSelection}>
                    <Trash2 size={13} /> Quitar
                  </button>
                </div>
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

      {isParticipantModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setIsParticipantModalOpen(false)}>
          <div className="modal-card participant-modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Crear participante en la actividad</h3>
              <button type="button" className="icon-button" onClick={() => setIsParticipantModalOpen(false)}>×</button>
            </div>
            <form className="modal-form two-column-form" onSubmit={createAndAttachParticipant}>
              <label><span>Nombre</span><input value={participantForm.nombre} onChange={(event) => setParticipantForm({ ...participantForm, nombre: event.target.value })} /></label>
              <label><span>Apellidos</span><input value={participantForm.apellidos} onChange={(event) => setParticipantForm({ ...participantForm, apellidos: event.target.value })} /></label>
              <label><span>DNI o NIE (opcional)</span><input value={participantForm.dni} maxLength={9} onChange={(event) => setParticipantForm({ ...participantForm, dni: event.target.value.replace(/\s+/g, '').slice(0, 9).toUpperCase() })} placeholder="Ej: 12345678Z o X1234567L" /></label>
              <label><span>Teléfono (opcional)</span><input inputMode="numeric" maxLength={9} value={participantForm.telefono} onChange={(event) => setParticipantForm({ ...participantForm, telefono: event.target.value.replace(/\D/g, '').slice(0, 9) })} placeholder="9 dígitos" /></label>
              <label><span>Email</span><input type="email" value={participantForm.email} onChange={(event) => setParticipantForm({ ...participantForm, email: event.target.value })} /></label>
              <label className="full-span-field"><span>Fecha de nacimiento</span><input type="date" value={participantForm.fechaNacimiento} onChange={(event) => setParticipantForm({ ...participantForm, fechaNacimiento: event.target.value })} /></label>
              {participantFormError && <div className="form-error-message full-span-field">{participantFormError}</div>}
              <div className="modal-actions full-span-actions">
                <button type="button" className="secondary-button" onClick={() => setIsParticipantModalOpen(false)}>Cancelar</button>
                <button type="submit" className="primary-button" disabled={isCreatingParticipant}>{isCreatingParticipant ? 'Creando...' : 'Crear y añadir'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {participantInfo && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setParticipantInfo(null)}>
          <div className="modal-card participant-mini-info-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>{participantInfo.nombre} {participantInfo.apellidos}</h3>
              <button type="button" className="icon-button" onClick={() => setParticipantInfo(null)}>×</button>
            </div>
            <div className="participant-info-grid">
              <div className="info-cell"><span className="info-label">Email</span><strong>{participantInfo.email || 'No indicado'}</strong></div>
              <div className="info-cell"><span className="info-label">Teléfono</span><strong>{participantInfo.telefono || 'No indicado'}</strong></div>
              <div className="info-cell"><span className="info-label">Fecha de nacimiento</span><strong>{participantInfo.fechaNacimiento ? formatDate(participantInfo.fechaNacimiento) : 'No indicada'}</strong></div>
              <div className="info-cell"><span className="info-label">DNI / NIE</span><strong>{participantInfo.dni || 'No indicado'}</strong></div>
            </div>
          </div>
        </div>
      )}

      {comparisonOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setComparisonOpen(false)}>
          <div className="modal-card participant-comparison-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Comparativa histórica</p>
                <h3>{comparedParticipants.length} participantes</h3>
              </div>
              <button type="button" className="icon-button" onClick={() => setComparisonOpen(false)}>×</button>
            </div>

            <div className="comparison-filter-row">
              <label>
                <span>Ordenar por</span>
                <select value={comparisonSort} onChange={(event) => setComparisonSort(event.target.value as typeof comparisonSort)}>
                  <option value="commitment-desc">Más compromiso</option>
                  <option value="commitment-asc">Menos compromiso</option>
                  <option value="attendance-desc">Más asistencia</option>
                  <option value="attendance-asc">Menos asistencia</option>
                  <option value="absence-desc">Mayor probabilidad de faltar</option>
                  <option value="absence-asc">Menor probabilidad de faltar</option>
                </select>
              </label>
              <p>El compromiso combina asistencia histórica y participación en actividades. Sin datos, se marca el indicador como no calculable.</p>
            </div>

            <div className="comparison-list">
              {comparedParticipants.map(({ participant, metrics }, index) => (
                <div key={participant.id} className="comparison-card">
                  <div className="comparison-rank">#{index + 1}</div>
                  <div className="comparison-person">
                    <strong>{participant.nombre} {participant.apellidos}</strong>
                    <small>{participant.email || 'Sin email'}</small>
                  </div>
                  <div className="comparison-stat">
                    <span>Compromiso</span>
                    <strong>{metrics.commitment}%</strong>
                    <div className="progress-track"><div className="progress-fill high" style={{ width: `${metrics.commitment}%` }} /></div>
                  </div>
                  <div className="comparison-stat">
                    <span>Asistencia</span>
                    <strong>{metrics.attendanceRate}%</strong>
                    <small>{metrics.attended} sí · {metrics.absent} no · {metrics.pending} pendiente</small>
                  </div>
                  <div className="comparison-stat">
                    <span>Prob. de faltar</span>
                    <strong>{metrics.noShowProbability === null ? 'Sin datos' : `${metrics.noShowProbability}%`}</strong>
                    <small>{metrics.participations} actividad(es)</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
