import { useMemo, useRef, useState } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowUpAZ, BarChart3, Check, Eye, EyeOff, FileUp, Info, LoaderCircle, Mail, Minus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { findParticipantDuplicateMatch, normalizeParticipantRow, parseCsvFile, parseXlsxFile } from '../services/importExport';
import { formatDate } from '../utils/format';

function parseDateToIso(dateValue: string): string {
  const value = dateValue.trim();
  if (!value) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return isValidCalendarDate(value) ? value : '';
  }

  const normalized = value.replace(/\s+/g, '');
  const compact = normalized.replace(/[^\d]/g, '');

  if (/^\d{8}$/.test(compact)) {
    const day = compact.slice(0, 2);
    const month = compact.slice(2, 4);
    const year = compact.slice(4, 8);
    const candidate = `${year}-${month}-${day}`;
    return isValidCalendarDate(candidate) ? candidate : '';
  }

  const parts = normalized.split(/[\/.-]/).filter(Boolean);
  if (parts.length === 3) {
    const [first, second, third] = parts;
    const year = third.length === 4 ? third : first.length === 4 ? first : '0';
    const month = year === third ? second : first;
    const day = year === third ? first : second;

    if (year.length === 4 && month && day) {
      const monthNumber = Number(month);
      const dayNumber = Number(day);
      if (monthNumber >= 1 && monthNumber <= 12 && dayNumber >= 1 && dayNumber <= 31) {
        const candidate = `${year}-${String(monthNumber).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
        return isValidCalendarDate(candidate) ? candidate : '';
      }
    }
  }

  return '';
}

function isValidCalendarDate(dateValue: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return false;
  }

  const [year, month, day] = dateValue.split('-').map(Number);
  const candidate = new Date(year, month - 1, day);

  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return false;
  }

  return candidate <= new Date();
}

function formatDateInputValue(dateValue?: string): string {
  if (!dateValue) return '';
  const iso = parseDateToIso(dateValue);
  if (iso) {
    const [year, month, day] = iso.split('-');
    return `${day}/${month}/${year}`;
  }
  return dateValue.trim();
}

function getAge(fechaNacimiento?: string): number | null {
  if (!fechaNacimiento) return null;
  const birthDate = new Date(`${fechaNacimiento}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const birthdayHasPassed =
    today.getMonth() > birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() && today.getDate() >= birthDate.getDate());
  if (!birthdayHasPassed) age -= 1;
  return age >= 0 ? age : null;
}

function getAdultBirthdayNotice(fechaNacimiento?: string): string | null {
  if (!fechaNacimiento || getAge(fechaNacimiento) !== 17) return null;

  const birthDate = new Date(`${fechaNacimiento}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const birthdayThisYear = new Date(today.getFullYear(), birthDate.getMonth(), birthDate.getDate());

  if (birthdayThisYear <= today) return null;

  const daysUntilBirthday = Math.round((birthdayThisYear.getTime() - today.getTime()) / 86400000);
  if (daysUntilBirthday === 1) return 'Cumple 18 mañana';
  if (daysUntilBirthday <= 7) return 'Cumple 18 esta semana';
  if (birthdayThisYear.getMonth() === today.getMonth()) return 'Cumple 18 este mes';
  return 'Cumple 18 este año';
}

export function ParticipantsPage() {
  const { participants, activities, createParticipant, updateParticipant, deleteParticipant } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'name-asc' | 'name-desc' | 'birth-asc' | 'birth-desc'>('name-asc');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [isStatisticsModalOpen, setIsStatisticsModalOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<typeof participants[number] | null>(null);
  const [editingParticipantId, setEditingParticipantId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteParticipantId, setDeleteParticipantId] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<Array<{ row: Record<string, unknown>; participant: Partial<typeof participants[number]>; validation: ReturnType<typeof normalizeParticipantRow>['validation'] & { duplicate: boolean; duplicateMatchId: string | null } }>>([]);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState<{ created: number; merged: number; invalid: number; failed: number } | null>(null);
  const [form, setForm] = useState({ nombre: '', apellidos: '', dni: '', telefono: '', email: '', fechaNacimiento: '' });

  const participantStats = useMemo(() => {
    if (!selectedParticipant) return [];

    const participatedActivities = activities.filter((activity) =>
      (activity.selectedParticipantIds ?? []).includes(selectedParticipant.id),
    );
    const attendance = participatedActivities.map((activity) =>
      activity.attendanceByParticipant?.[selectedParticipant.id] ?? 'pending',
    );
    const attended = attendance.filter((status) => status === 'attended').length;
    const absent = attendance.filter((status) => status === 'absent').length;
    const resolved = attended + absent;
    const attendanceRate = resolved ? Math.round((attended / resolved) * 100) : 0;
    const participationRate = activities.length
      ? Math.round((participatedActivities.length / activities.length) * 100)
      : 0;
    const commitmentRate = resolved
      ? Math.round((attendanceRate * 0.8) + Math.min(participatedActivities.length, 10) * 2)
      : 0;

    return [
      { label: 'Compromiso', value: Math.min(commitmentRate, 100) },
      { label: 'Asistencia', value: attendanceRate },
      { label: 'Participación', value: participationRate },
    ].map((stat) => ({
      ...stat,
      tone: stat.value >= 85 ? 'high' : stat.value >= 70 ? 'mid' : 'low',
    }));
  }, [activities, selectedParticipant]);

  const selectedParticipantActivities = useMemo(() => {
    if (!selectedParticipant) return [];
    return activities
      .filter((activity) => (activity.selectedParticipantIds ?? []).includes(selectedParticipant.id))
      .sort((left, right) => right.fechaInicio.localeCompare(left.fechaInicio));
  }, [activities, selectedParticipant]);

  const aggregateStatistics = useMemo(() => {
    const ages = participants.map((participant) => getAge(participant.fechaNacimiento)).filter((age): age is number => age !== null);
    const minors = ages.filter((age) => age < 18).length;
    const adults = ages.filter((age) => age >= 18).length;
    const turns18 = participants.filter((participant) => getAdultBirthdayNotice(participant.fechaNacimiento)).length;
    const withEmail = participants.filter((participant) => participant.email).length;
    const withPhone = participants.filter((participant) => participant.telefono).length;
    const withDocument = participants.filter((participant) => participant.dni).length;
    const dataConsentYes = participants.filter((participant) => participant.aceptaProteccionDatos === true).length;
    const imageConsentYes = participants.filter((participant) => participant.aceptaUsoImagen === true).length;
    const ageBuckets = [
      { label: '0–17', min: 0, max: 17 },
      { label: '18–25', min: 18, max: 25 },
      { label: '26–40', min: 26, max: 40 },
      { label: '41–60', min: 41, max: 60 },
      { label: '60+', min: 61, max: Infinity },
    ].map((bucket) => ({
      label: bucket.label,
      value: ages.filter((age) => age >= bucket.min && age <= bucket.max).length,
    }));

    let attendanceResolved = 0;
    let attended = 0;
    let absent = 0;
    let pendingAttendance = 0;
    const uniqueParticipations = new Map<string, number>();

    for (const activity of activities) {
      for (const participantId of activity.selectedParticipantIds ?? []) {
        uniqueParticipations.set(participantId, (uniqueParticipations.get(participantId) ?? 0) + 1);
        const status = activity.attendanceByParticipant?.[participantId] ?? 'pending';
        if (status === 'attended') {
          attended += 1;
          attendanceResolved += 1;
        } else if (status === 'absent') {
          absent += 1;
          attendanceResolved += 1;
        } else {
          pendingAttendance += 1;
        }
      }
    }

    const attendanceRate = attendanceResolved ? Math.round((attended / attendanceResolved) * 100) : 0;
    const absenceProbability = attendanceResolved ? Math.round((absent / attendanceResolved) * 100) : null;
    const engagedParticipants = [...uniqueParticipations.values()].filter((count) => count >= 2).length;
    const commitmentRate = participants.length
      ? Math.round((engagedParticipants / participants.length) * 100)
      : 0;

    return {
      total: participants.length,
      minors,
      adults,
      turns18,
      averageAge: ages.length ? Math.round(ages.reduce((sum, age) => sum + age, 0) / ages.length) : null,
      withEmail,
      withPhone,
      withDocument,
      dataConsentYes,
      imageConsentYes,
      ageBuckets,
      attended,
      absent,
      pendingAttendance,
      attendanceRate,
      absenceProbability,
      engagedParticipants,
      commitmentRate,
    };
  }, [activities, participants]);

  const sanitizePhoneInput = (value: string) => value.replace(/\D/g, '').slice(0, 9);
  const sanitizeDocumentInput = (value: string) => value.replace(/\s+/g, '').slice(0, 9).toUpperCase();

  const handleDateInputChange = (value: string) => {
    setFormError('');
    setForm((current) => ({ ...current, fechaNacimiento: value }));
  };

  const filteredParticipants = participants
    .filter((participant) => {
      const value = query.toLowerCase();
      if (!value) return true;
      return `${participant.nombre} ${participant.apellidos} ${participant.email ?? ''}`.toLowerCase().includes(value);
    })
    .sort((left, right) => {
      if (sortMode === 'name-desc') {
        return `${right.nombre} ${right.apellidos}`.localeCompare(`${left.nombre} ${left.apellidos}`);
      }

      if (sortMode === 'birth-asc') {
        const leftDate = left.fechaNacimiento ? new Date(`${left.fechaNacimiento}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
        const rightDate = right.fechaNacimiento ? new Date(`${right.fechaNacimiento}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
        return leftDate - rightDate;
      }

      if (sortMode === 'birth-desc') {
        const leftDate = left.fechaNacimiento ? new Date(`${left.fechaNacimiento}T00:00:00`).getTime() : 0;
        const rightDate = right.fechaNacimiento ? new Date(`${right.fechaNacimiento}T00:00:00`).getTime() : 0;
        return rightDate - leftDate;
      }

      return `${left.nombre} ${left.apellidos}`.localeCompare(`${right.nombre} ${right.apellidos}`);
    });

  const resetForm = () => {
    setForm({ nombre: '', apellidos: '', dni: '', telefono: '', email: '', fechaNacimiento: '' });
    setFormError('');
    setDeleteError('');
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteParticipantId(null);
    setEditingParticipantId(null);
  };

  const openCreateModal = () => {
    resetForm();
    setIsCreateModalOpen(true);
  };

  const openEditModal = (participant: typeof participants[number]) => {
    setEditingParticipantId(participant.id);
    setFormError('');
    setDeleteError('');
    setForm({
      nombre: participant.nombre,
      apellidos: participant.apellidos,
      dni: participant.dni ?? '',
      telefono: participant.telefono ?? '',
      email: participant.email ?? '',
      fechaNacimiento: participant.fechaNacimiento ?? '',
    });
    setIsCreateModalOpen(true);
  };

  const openInfoModal = (participant: typeof participants[number]) => {
    setSelectedParticipant(participant);
    setIsInfoModalOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedNombre = form.nombre.trim();
    const trimmedApellidos = form.apellidos.trim();
    const trimmedEmail = form.email.trim();
    const normalizedDate = parseDateToIso(form.fechaNacimiento);

    if (!trimmedNombre || !trimmedApellidos || !trimmedEmail || !normalizedDate) {
      setFormError(
        !trimmedNombre
          ? 'El nombre es obligatorio.'
          : !trimmedApellidos
            ? 'Los apellidos son obligatorios.'
            : !trimmedEmail
              ? 'El email es obligatorio.'
              : 'La fecha de nacimiento es obligatoria y debe ser válida.'
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('El email no tiene un formato válido.');
      return;
    }

    const normalizedDni = form.dni.trim().toUpperCase();
    const normalizedPhone = sanitizePhoneInput(form.telefono);
    const isValidDniOrNie = !normalizedDni || /^[0-9]{8}[A-Z]$/.test(normalizedDni) || /^[XYZ][0-9]{7}[A-Z]$/.test(normalizedDni);

    if (!isValidDniOrNie) {
      setFormError('El documento debe ser un DNI o NIE válido. Ejemplos: 12345678Z o X1234567L.');
      return;
    }

    if (normalizedPhone && normalizedPhone.length !== 9) {
      setFormError('El teléfono solo acepta 9 cifras.');
      return;
    }

    if (normalizedDni && !/^[0-9]{8}[A-Z]$/.test(normalizedDni) && !/^[XYZ][0-9]{7}[A-Z]$/.test(normalizedDni)) {
      setFormError('El documento debe ser un DNI o NIE válido. Ejemplos: 12345678Z o X1234567L.');
      return;
    }

    const nextParticipant = {
      nombre: trimmedNombre,
      apellidos: trimmedApellidos,
      dni: normalizedDni || undefined,
      telefono: normalizedPhone || undefined,
      email: trimmedEmail,
      fechaNacimiento: normalizedDate,
    };

    try {
      if (editingParticipantId) {
        await updateParticipant(editingParticipantId, nextParticipant);
      } else {
        await createParticipant(nextParticipant);
      }

      resetForm();
      setIsCreateModalOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'No se pudo guardar el participante.');
    }
  };

  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv';
    const isXlsx = file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls') || file.type.includes('sheet') || file.type.includes('excel');

    try {
      const rows = isCsv ? await parseCsvFile(file) : isXlsx ? await parseXlsxFile(file) : await parseCsvFile(file);
      const preview = rows.map((row) => {
        const normalized = normalizeParticipantRow(row as Record<string, unknown>);
        const duplicateMatch = findParticipantDuplicateMatch(normalized.participant, participants);

        return {
          row,
          participant: normalized.participant,
          validation: {
            ...normalized.validation,
            duplicate: Boolean(duplicateMatch),
            duplicateMatchId: duplicateMatch?.id ?? null,
          },
        };
      });
      setImportFileName(file.name);
      setImportError(preview.length === 0 ? 'El archivo no contiene filas válidas para importar.' : '');
      setImportProgress(0);
      setImportResult(null);
      setImportPreview(preview);
      setIsImportModalOpen(true);
    } catch (error) {
      setImportPreview([]);
      setImportFileName(file.name);
      setImportError(error instanceof Error ? error.message : 'No se pudo leer el archivo.');
      setImportResult(null);
      setIsImportModalOpen(true);
    } finally {
      event.target.value = '';
    }
  };

  const closeImportModal = () => {
    if (isImporting) return;
    setIsImportModalOpen(false);
    setImportPreview([]);
    setImportFileName('');
    setImportError('');
    setImportProgress(0);
    setImportResult(null);
  };

  const handleConfirmImport = async () => {
    if (isImporting || importPreview.length === 0) return;

    setIsImporting(true);
    setImportError('');
    setImportProgress(0);
    setImportResult(null);

    let workingParticipants = [...participants];
    let created = 0;
    let merged = 0;
    let invalid = 0;
    let failed = 0;

    for (let index = 0; index < importPreview.length; index += 1) {
      const item = importPreview[index];
      setImportProgress(index + 1);

      if (!item.validation.valid) {
        invalid += 1;
        continue;
      }

      try {
        const existing = findParticipantDuplicateMatch(item.participant, workingParticipants);
        if (existing) {
          const mergedParticipant = await updateParticipant(existing.id, {
            nombre: item.participant.nombre || existing.nombre,
            apellidos: item.participant.apellidos || existing.apellidos,
            email: item.participant.email || existing.email,
            telefono: item.participant.telefono || existing.telefono,
            dni: item.participant.dni || existing.dni,
            fechaNacimiento: item.participant.fechaNacimiento || existing.fechaNacimiento,
            aceptaProteccionDatos: item.participant.aceptaProteccionDatos ?? existing.aceptaProteccionDatos,
            aceptaUsoImagen: item.participant.aceptaUsoImagen ?? existing.aceptaUsoImagen,
            extras: { ...(existing.extras ?? {}), ...(item.participant.extras ?? {}) },
          });
          workingParticipants = workingParticipants.map((participant) => participant.id === existing.id ? mergedParticipant : participant);
          merged += 1;
        } else {
          const createdParticipant = await createParticipant({
            nombre: item.participant.nombre ?? '',
            apellidos: item.participant.apellidos ?? '',
            email: item.participant.email,
            telefono: item.participant.telefono,
            dni: item.participant.dni,
            fechaNacimiento: item.participant.fechaNacimiento,
            aceptaProteccionDatos: item.participant.aceptaProteccionDatos,
            aceptaUsoImagen: item.participant.aceptaUsoImagen,
            extras: item.participant.extras,
          });
          workingParticipants = [createdParticipant, ...workingParticipants];
          created += 1;
        }
      } catch {
        failed += 1;
      }
    }

    setImportResult({ created, merged, invalid, failed });
    setIsImporting(false);
  };

  return (
    <div className="page-shell participants-page">
      <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={handleFileImport} />

      <div className="page-header split-header">
        <div>
          <h2>Participantes</h2>
        </div>
        <div className="button-group button-group-wide">
          <button type="button" className="icon-button-square mail-button" aria-label="Correo" title="Correo">
            <Mail size={16} />
          </button>
          <button type="button" className="secondary-button statistics-button" onClick={() => setIsStatisticsModalOpen(true)}>
            <BarChart3 size={16} /> Estadísticas
          </button>
          <button type="button" className="secondary-button info-style-button" onClick={() => fileInputRef.current?.click()}>
            <FileUp size={16} /> Cargar CSV / XLSX
          </button>
          <button type="button" className="primary-button danger-button" onClick={openCreateModal}>
            <Plus size={16} /> Crear participante
          </button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      <div className="content-grid one-column">
        <section className="panel-block participants-list-panel">
          <div className="block-header">
            <strong>Buscar participantes</strong>
          </div>
          <div className="search-row">
            <div className="search-input-wrap">
              <Search size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre o email" />
            </div>
            <div className="sort-buttons" aria-label="Ordenar participantes">
              <button
                type="button"
                className={`sort-button ${sortMode === 'name-asc' ? 'active' : ''}`}
                onClick={() => setSortMode('name-asc')}
                title="Ordenar A-Z"
                aria-label="Ordenar A-Z"
              >
                <ArrowDownUp size={14} />
              </button>
              <button
                type="button"
                className={`sort-button ${sortMode === 'name-desc' ? 'active' : ''}`}
                onClick={() => setSortMode('name-desc')}
                title="Ordenar Z-A"
                aria-label="Ordenar Z-A"
              >
                <ArrowUpAZ size={14} />
              </button>
              <button
                type="button"
                className={`sort-button ${sortMode === 'birth-desc' ? 'active' : ''}`}
                onClick={() => setSortMode('birth-desc')}
                title="Ordenar de menor a mayor"
                aria-label="Ordenar por edad de menor a mayor"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className={`sort-button ${sortMode === 'birth-asc' ? 'active' : ''}`}
                onClick={() => setSortMode('birth-asc')}
                title="Ordenar de mayor a menor"
                aria-label="Ordenar por edad de mayor a menor"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
          {deleteError && (
            <div className="form-error-message full-span-field" style={{ marginBottom: '12px' }}>{deleteError}</div>
          )}

          <div className="list-table">
            {filteredParticipants.map((participant) => (
              <div key={participant.id} className="list-row">
                <div className="participant-main-info">
                  <div>
                    <strong>{participant.nombre} {participant.apellidos}</strong>
                    <small>{participant.email || 'Sin email'}</small>
                  </div>
                  <div className="participant-meta-row">
                    <span>{formatDate(participant.fechaNacimiento)}</span>
                    {(() => {
                      const age = getAge(participant.fechaNacimiento);
                      if (age === null) return <span className="status-badge info">Edad no disponible</span>;
                      return (
                        <>
                          <span className={`status-badge ${age >= 18 ? 'success' : 'warning'}`}>
                            {age >= 18 ? 'Mayor de edad' : 'Menor de edad'} · {age} años
                          </span>
                              {getAdultBirthdayNotice(participant.fechaNacimiento) && (
                                <span className="status-badge birthday-soon-badge">{getAdultBirthdayNotice(participant.fechaNacimiento)}</span>
                              )}
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div className="participant-actions">
                  <button type="button" className="management-button info-button" onClick={() => openInfoModal(participant)}>
                    <Info size={14} /> Ver info
                  </button>
                  <button type="button" className="management-button edit-button" onClick={() => openEditModal(participant)}>
                    <Pencil size={14} /> Editar
                  </button>
                  <button type="button" className="management-button delete-button" onClick={() => {
                    setDeleteParticipantId(participant.id);
                    setDeletePassword('');
                    setDeleteError('');
                    setShowDeletePassword(false);
                  }}>
                    <Trash2 size={14} /> Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {isImportModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={closeImportModal}>
          <div className="modal-card participant-import-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Importación inteligente</p>
                <h3>{importFileName || 'Participantes'}</h3>
              </div>
              <button type="button" className="icon-button" onClick={closeImportModal} disabled={isImporting}>×</button>
            </div>

            {importError && <div className="form-error-message">{importError}</div>}

            {isImporting ? (
              <div className="import-progress-shell">
                <LoaderCircle className="spin" size={30} />
                <strong>Importando {importProgress} de {importPreview.length} participantes</strong>
                <div className="import-progress-track">
                  <div className="import-progress-fill" style={{ width: `${importPreview.length ? (importProgress / importPreview.length) * 100 : 0}%` }} />
                </div>
                <span>Se validan, crean o fusionan uno a uno.</span>
              </div>
            ) : importResult ? (
              <div className="import-result-shell">
                <div className="success-box">Importación terminada.</div>
                <div className="import-result-grid">
                  <span><strong>{importResult.created}</strong> creados</span>
                  <span><strong>{importResult.merged}</strong> fusionados</span>
                  <span><strong>{importResult.invalid}</strong> revisados/no válidos</span>
                  <span><strong>{importResult.failed}</strong> con error</span>
                </div>
              </div>
            ) : (
              <>
                <div className="import-preview-summary">
                  <span><strong>{importPreview.length}</strong> filas detectadas</span>
                  <span><strong>{importPreview.filter((item) => item.validation.valid).length}</strong> listas para importar</span>
                  <span><strong>{importPreview.filter((item) => item.validation.duplicate).length}</strong> duplicados detectados</span>
                  <span><strong>{importPreview.filter((item) => !item.validation.valid).length}</strong> necesitan revisión</span>
                </div>
                <div className="import-preview-list participant-import-preview-list">
                  {importPreview.map((item, index) => (
                    <div key={`${index}-${item.participant.email ?? item.participant.nombre ?? 'row'}`} className="import-preview-item">
                      <div className="import-preview-name">
                        <strong>{item.participant.nombre || 'Sin nombre'} {item.participant.apellidos || ''}</strong>
                        <small>{item.participant.email || 'Sin email'}</small>
                      </div>
                      <div className="validation-row">
                        <span className={`validation-chip ${item.validation.nombre ? 'ok' : 'error'}`}>{item.validation.nombre ? <Check size={12} /> : <X size={12} />} Nombre</span>
                        <span className={`validation-chip ${item.validation.email ? 'ok' : 'error'}`}>{item.validation.email ? <Check size={12} /> : <X size={12} />} Email</span>
                        <span className={`validation-chip ${item.validation.telefono ? 'ok' : 'error'}`}>{item.validation.telefono ? <Check size={12} /> : <X size={12} />} Teléfono</span>
                        <span className={`validation-chip ${item.validation.fechaNacimiento ? 'ok' : 'error'}`}>{item.validation.fechaNacimiento ? <Check size={12} /> : <X size={12} />} Fecha</span>
                        <span className={`validation-chip ${item.participant.aceptaProteccionDatos === undefined ? 'error' : item.participant.aceptaProteccionDatos ? 'ok' : 'error'}`}>
                          Protección: {item.participant.aceptaProteccionDatos === undefined ? 'sin dato' : item.participant.aceptaProteccionDatos ? 'sí' : 'no'}
                        </span>
                        <span className={`validation-chip ${item.participant.aceptaUsoImagen === undefined ? 'error' : item.participant.aceptaUsoImagen ? 'ok' : 'error'}`}>
                          Imagen: {item.participant.aceptaUsoImagen === undefined ? 'sin dato' : item.participant.aceptaUsoImagen ? 'sí' : 'no'}
                        </span>
                      </div>
                      {item.validation.duplicate && <small className="duplicate-note">Se fusionará con un participante existente.</small>}
                      {item.validation.issues.length > 0 && <small className="import-issue-note">{item.validation.issues.join(' ')}</small>}
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={closeImportModal} disabled={isImporting}>
                {importResult ? 'Cerrar' : 'Cancelar'}
              </button>
              {!importResult && (
                <button type="button" className="primary-button" onClick={() => void handleConfirmImport()} disabled={isImporting || !importPreview.some((item) => item.validation.valid)}>
                  {isImporting ? 'Importando...' : 'Confirmar importación'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteParticipantId && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => resetForm()}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Eliminar participante</h3>
              <button type="button" className="icon-button" onClick={() => resetForm()} aria-label="Cerrar modal de eliminación">
                ×
              </button>
            </div>
            <p>¿Seguro que quieres eliminar este participante? Esta acción requiere confirmar con tu contraseña actual.</p>
            <form className="modal-form" onSubmit={async (event) => {
              event.preventDefault();
              if (!deleteParticipantId) return;

              try {
                await deleteParticipant(deleteParticipantId, deletePassword);
                resetForm();
              } catch (error) {
                setDeleteError(error instanceof Error ? error.message : 'No se pudo borrar el participante.');
              }
            }}>
              <label>
                <span>Contraseña actual</span>
                <div className="password-input-wrap">
                  <input type={showDeletePassword ? 'text' : 'password'} value={deletePassword} onChange={(event) => {
                    setDeleteError('');
                    setDeletePassword(event.target.value);
                  }} placeholder="Introduce tu contraseña actual" />
                  <button type="button" className="password-toggle" onClick={() => setShowDeletePassword((current) => !current)} aria-label={showDeletePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showDeletePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              {deleteError && (
                <div className="form-error-message full-span-field">{deleteError}</div>
              )}
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => resetForm()}>Cancelar</button>
                <button type="submit" className="primary-button danger-button">Eliminar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isCreateModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card participant-modal-card">
            <div className="modal-header">
              <h3>{editingParticipantId ? 'Editar participante' : 'Crear participante'}</h3>
              <button type="button" className="icon-button" onClick={() => {
                setIsCreateModalOpen(false);
                resetForm();
              }} aria-label="Cerrar modal de participante">
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-form two-column-form">
              <label>
                <span>Nombre</span>
                <input value={form.nombre} onChange={(event) => {
                  setFormError('');
                  setForm({ ...form, nombre: event.target.value });
                }} />
              </label>
              <label>
                <span>Apellidos</span>
                <input value={form.apellidos} onChange={(event) => {
                  setFormError('');
                  setForm({ ...form, apellidos: event.target.value });
                }} />
              </label>
              <label>
                <span>DNI o NIE (opcional)</span>
                <input
                  value={form.dni}
                  onChange={(event) => setForm({ ...form, dni: sanitizeDocumentInput(event.target.value) })}
                  placeholder="Ej: 12345678Z o X1234567L"
                  maxLength={9}
                  title="Solo acepta DNI o NIE válidos"
                />
              </label>
              <label>
                <span>Teléfono (opcional)</span>
                <input
                  value={form.telefono}
                  onChange={(event) => setForm({ ...form, telefono: sanitizePhoneInput(event.target.value) })}
                  inputMode="numeric"
                  placeholder="9 dígitos"
                  maxLength={9}
                  title="Solo acepta números de teléfono con 9 cifras"
                />
              </label>
              <label>
                <span>Email</span>
                <input type="email" value={form.email} onChange={(event) => {
                  setFormError('');
                  setForm({ ...form, email: event.target.value });
                }} />
              </label>
              <label className="full-span-field">
                <span>Fecha de nacimiento</span>
                <input
                  type="text"
                  value={form.fechaNacimiento ? formatDateInputValue(form.fechaNacimiento) : ''}
                  onChange={(event) => handleDateInputChange(event.target.value)}
                  placeholder="dd/mm/aaaa"
                  inputMode="numeric"
                  style={{ minHeight: '44px' }}
                />
              </label>

              {formError && (
                <div className="form-error-message full-span-field">{formError}</div>
              )}

              <div className="modal-actions full-span-actions">
                <button type="button" className="secondary-button" onClick={() => {
                  setIsCreateModalOpen(false);
                  resetForm();
                }}>Cancelar</button>
                <button type="submit" className="primary-button">{editingParticipantId ? 'Guardar cambios' : 'Guardar participante'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isInfoModalOpen && selectedParticipant && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => {
          setIsInfoModalOpen(false);
          setSelectedParticipant(null);
        }}>
          <div className="modal-card participant-info-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Perfil del participante</h3>
              <button type="button" className="icon-button" onClick={() => {
                setIsInfoModalOpen(false);
                setSelectedParticipant(null);
              }} aria-label="Cerrar información del participante">
                ×
              </button>
            </div>

            <div className="participant-info-hero">
              <div className="participant-avatar-badge">
                {selectedParticipant.nombre.charAt(0).toUpperCase()}{selectedParticipant.apellidos.charAt(0).toUpperCase()}
              </div>
              <div>
                <h4>{selectedParticipant.nombre} {selectedParticipant.apellidos}</h4>
                <p>{selectedParticipant.email || 'Sin email registrado'}</p>
              </div>
            </div>

            <div className="participant-info-grid">
              <div className="info-cell">
                <span className="info-label">DNI / NIE</span>
                <strong>{selectedParticipant.dni || 'No indicado'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Teléfono</span>
                <strong>{selectedParticipant.telefono || 'No indicado'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Fecha de nacimiento</span>
                <strong>{formatDate(selectedParticipant.fechaNacimiento) || 'No indicada'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Edad</span>
                <strong>{getAge(selectedParticipant.fechaNacimiento) !== null ? `${getAge(selectedParticipant.fechaNacimiento)} años` : 'No disponible'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Protección de datos</span>
                <strong>{selectedParticipant.aceptaProteccionDatos === undefined ? 'No indicado' : selectedParticipant.aceptaProteccionDatos ? 'Sí' : 'No'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Uso de imagen</span>
                <strong>{selectedParticipant.aceptaUsoImagen === undefined ? 'No indicado' : selectedParticipant.aceptaUsoImagen ? 'Sí' : 'No'}</strong>
              </div>
              {Object.entries(selectedParticipant.extras ?? {}).map(([label, value]) => (
                <div key={label} className="info-cell">
                  <span className="info-label">{label}</span>
                  <strong>{String(value)}</strong>
                </div>
              ))}
            </div>

            <div className="participant-metrics-panel">
              <div className="metrics-header">
                <span>Indicadores</span>
                <strong>Actividad</strong>
              </div>

              <div className="metric-list">
                {participantStats.map((stat) => (
                  <div key={stat.label} className="metric-item">
                    <div className="metric-label-row">
                      <span>{stat.label}</span>
                      <strong>{stat.value}%</strong>
                    </div>
                    <div className="progress-track">
                      <div className={`progress-fill ${stat.tone}`} style={{ width: `${stat.value}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="activity-summary-box">
                <span className="info-label">Actividad participada</span>
                {selectedParticipantActivities.length > 0 ? (
                  <>
                    <strong>{selectedParticipantActivities[0].nombre}</strong>
                    <small>
                      {selectedParticipantActivities.length} actividad(es) · Última: {formatDate(selectedParticipantActivities[0].fechaInicio)}
                    </small>
                  </>
                ) : (
                  <>
                    <strong>Sin actividad seleccionada</strong>
                    <small>Aún no existe historial real de participación.</small>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {isStatisticsModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setIsStatisticsModalOpen(false)}>
          <div className="modal-card participant-statistics-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Resumen anónimo</p>
                <h3>Estadísticas de participantes</h3>
              </div>
              <button type="button" className="icon-button" onClick={() => setIsStatisticsModalOpen(false)}>×</button>
            </div>

            <p className="statistics-privacy-note">Este resumen no muestra nombres, correos ni identificadores personales.</p>

            <div className="anonymous-stats-grid">
              <div><span>Total participantes</span><strong>{aggregateStatistics.total}</strong></div>
              <div><span>Mayores de edad</span><strong>{aggregateStatistics.adults}</strong></div>
              <div><span>Menores de edad</span><strong>{aggregateStatistics.minors}</strong></div>
              <div><span>Cumplen 18 este año</span><strong>{aggregateStatistics.turns18}</strong></div>
              <div><span>Compromiso</span><strong>{aggregateStatistics.commitmentRate}%</strong></div>
              <div><span>Edad media</span><strong>{aggregateStatistics.averageAge === null ? 'Sin datos' : `${aggregateStatistics.averageAge} años`}</strong></div>
              <div><span>Con email</span><strong>{aggregateStatistics.withEmail}</strong></div>
              <div><span>Con teléfono</span><strong>{aggregateStatistics.withPhone}</strong></div>
              <div><span>Con DNI/NIE</span><strong>{aggregateStatistics.withDocument}</strong></div>
            </div>

            <div className="anonymous-stat-panels">
              <section className="anonymous-stat-panel">
                <h4>Distribución por edad</h4>
                <div className="anonymous-bar-list">
                  {aggregateStatistics.ageBuckets.map((bucket) => (
                    <div key={bucket.label} className="anonymous-bar-row">
                      <span>{bucket.label}</span>
                      <div className="progress-track">
                        <div className="progress-fill high" style={{ width: `${aggregateStatistics.total ? (bucket.value / aggregateStatistics.total) * 100 : 0}%` }} />
                      </div>
                      <strong>{bucket.value}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="anonymous-stat-panel">
                <h4>Asistencia y compromiso</h4>
                <div className="anonymous-metric-list">
                  <span>Asistencia histórica <strong>{aggregateStatistics.attendanceRate}%</strong></span>
                  <span>Asistencias registradas <strong>{aggregateStatistics.attended}</strong></span>
                  <span>Faltas registradas <strong>{aggregateStatistics.absent}</strong></span>
                  <span>Pendientes de asistencia <strong>{aggregateStatistics.pendingAttendance}</strong></span>
                  <span>Probabilidad general de faltar <strong>{aggregateStatistics.absenceProbability === null ? 'Sin datos' : `${aggregateStatistics.absenceProbability}%`}</strong></span>
                  <span>Participantes recurrentes <strong>{aggregateStatistics.engagedParticipants}</strong></span>
                  <span>Índice de compromiso <strong>{aggregateStatistics.commitmentRate}%</strong></span>
                </div>
              </section>

              <section className="anonymous-stat-panel">
                <h4>Consentimientos</h4>
                <div className="anonymous-metric-list">
                  <span>Aceptan protección de datos <strong>{aggregateStatistics.dataConsentYes}</strong></span>
                  <span>Aceptan uso de imagen <strong>{aggregateStatistics.imageConsentYes}</strong></span>
                  <span>Sin confirmar / no indicado <strong>{Math.max(0, aggregateStatistics.total - aggregateStatistics.dataConsentYes)}</strong></span>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
