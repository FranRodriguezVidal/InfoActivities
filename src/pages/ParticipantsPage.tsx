import { useRef, useState } from 'react';
import { ArrowDownAZ, ArrowLeft, ArrowUpAZ, Check, Mail, Minus, Plus, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { normalizeParticipantRow, parseCsvFile, parseXlsxFile } from '../services/importExport';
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

export function ParticipantsPage() {
  const { participants, createParticipant, updateParticipant, deleteParticipant } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'name-asc' | 'name-desc' | 'birth-asc' | 'birth-desc'>('name-asc');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<typeof participants[number] | null>(null);
  const [editingParticipantId, setEditingParticipantId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [importPreview, setImportPreview] = useState<Array<{ row: Record<string, unknown>; participant: Partial<typeof participants[number]>; validation: any }>>([]);
  const [form, setForm] = useState({ nombre: '', apellidos: '', dni: '', telefono: '', email: '', fechaNacimiento: '' });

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
    setEditingParticipantId(null);
  };

  const openCreateModal = () => {
    resetForm();
    setIsCreateModalOpen(true);
  };

  const openEditModal = (participant: typeof participants[number]) => {
    setEditingParticipantId(participant.id);
    setFormError('');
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

    const nextParticipant = {
      nombre: trimmedNombre,
      apellidos: trimmedApellidos,
      dni: form.dni.trim() || undefined,
      telefono: form.telefono.trim() || undefined,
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

  const handleCsvImport = () => {
    fileInputRef.current?.click();
  };

  const handleXlsxImport = () => {
    xlsxInputRef.current?.click();
  };

  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>, type: 'csv' | 'xlsx') => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const rows = type === 'csv' ? await parseCsvFile(file) : await parseXlsxFile(file);
      const preview = rows.map((row) => {
        const normalized = normalizeParticipantRow(row as Record<string, unknown>);
        return {
          row,
          participant: normalized.participant,
          validation: normalized.validation,
        };
      });
      setImportPreview(preview);
    } catch (error) {
      console.error(error);
      setImportPreview([]);
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className="page-shell">
      <input ref={fileInputRef} type="file" accept=".csv,text/csv" hidden onChange={(event) => handleFileImport(event, 'csv')} />
      <input ref={xlsxInputRef} type="file" accept=".xlsx,.xls" hidden onChange={(event) => handleFileImport(event, 'xlsx')} />

      <div className="page-header split-header">
        <div>
          <h2>Base de datos de participantes</h2>
        </div>
        <div className="button-group button-group-wide">
          <button type="button" className="icon-button-square" aria-label="Correo" title="Correo">
            <Mail size={16} />
          </button>
          <button type="button" className="secondary-button" onClick={openCreateModal}>
            <Plus size={16} /> Crear participante
          </button>
          <button type="button" className="secondary-button" onClick={handleCsvImport}>
            Cargar CSV
          </button>
          <button type="button" className="secondary-button" onClick={handleXlsxImport}>
            Cargar XLSX
          </button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      <div className="content-grid one-column">
        <section className="panel-block">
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
                <ArrowDownAZ size={14} />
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
                className={`sort-button ${sortMode === 'birth-asc' ? 'active' : ''}`}
                onClick={() => setSortMode('birth-asc')}
                title="Fecha nacimiento pequeña a grande"
                aria-label="Fecha nacimiento pequeña a grande"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className={`sort-button ${sortMode === 'birth-desc' ? 'active' : ''}`}
                onClick={() => setSortMode('birth-desc')}
                title="Fecha nacimiento grande a pequeña"
                aria-label="Fecha nacimiento grande a pequeña"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
          {importPreview.length > 0 && (
            <div className="import-preview-panel">
              <div className="block-header">
                <strong>Vista previa del archivo importado</strong>
              </div>
              <div className="import-preview-list">
                {importPreview.slice(0, 8).map((item, index) => (
                  <div key={`${index}-${item.participant.nombre ?? 'row'}`} className="import-preview-item">
                    <div className="import-preview-name">
                      <strong>{item.participant.nombre || 'Sin nombre'} {item.participant.apellidos || ''}</strong>
                    </div>
                    <div className="validation-row">
                      <span className={`validation-chip ${item.validation?.nombre ? 'ok' : 'error'}`}>
                        {item.validation?.nombre ? <Check size={12} /> : <X size={12} />} Nombre
                      </span>
                      <span className={`validation-chip ${item.validation?.apellidos ? 'ok' : 'error'}`}>
                        {item.validation?.apellidos ? <Check size={12} /> : <X size={12} />} Apellidos
                      </span>
                      <span className={`validation-chip ${item.validation?.email ? 'ok' : 'error'}`}>
                        {item.validation?.email ? <Check size={12} /> : <X size={12} />} Email
                      </span>
                      <span className={`validation-chip ${item.validation?.telefono ? 'ok' : 'error'}`}>
                        {item.validation?.telefono ? <Check size={12} /> : <X size={12} />} Teléfono
                      </span>
                      <span className={`validation-chip ${item.validation?.fechaNacimiento ? 'ok' : 'error'}`}>
                        {item.validation?.fechaNacimiento ? <Check size={12} /> : <X size={12} />} Fecha
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
                        <span className={`status-badge ${age >= 18 ? 'success' : 'warning'}`}>
                          {age >= 18 ? 'Mayor de edad' : 'Menor de edad'} · {age} años
                        </span>
                      );
                    })()}
                  </div>
                </div>
                <div className="participant-actions">
                  <button type="button" className="tiny-button" onClick={() => openInfoModal(participant)}>
                    Ver info
                  </button>
                  <button type="button" className="tiny-button" onClick={() => openEditModal(participant)}>
                    Editar
                  </button>
                  <button type="button" className="tiny-button danger" onClick={async () => {
                    try {
                      await deleteParticipant(participant.id);
                    } catch (error) {
                      console.error(error);
                    }
                  }}>
                    Borrar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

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
                <span>DNI (opcional)</span>
                <input value={form.dni} onChange={(event) => setForm({ ...form, dni: event.target.value })} />
              </label>
              <label>
                <span>Teléfono (opcional)</span>
                <input value={form.telefono} onChange={(event) => setForm({ ...form, telefono: event.target.value })} inputMode="numeric" />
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
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal-card participant-info-card">
            <div className="modal-header">
              <h3>Información del participante</h3>
              <button type="button" className="icon-button" onClick={() => {
                setIsInfoModalOpen(false);
                setSelectedParticipant(null);
              }} aria-label="Cerrar información del participante">
                ×
              </button>
            </div>

            <div className="participant-info-grid">
              <div className="info-cell">
                <span className="info-label">Nombre</span>
                <strong>{selectedParticipant.nombre}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Apellidos</span>
                <strong>{selectedParticipant.apellidos}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">DNI</span>
                <strong>{selectedParticipant.dni || 'No indicado'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Email</span>
                <strong>{selectedParticipant.email || 'No indicado'}</strong>
              </div>
              <div className="info-cell">
                <span className="info-label">Teléfono</span>
                <strong>{selectedParticipant.telefono || 'No indicado'}</strong>
              </div>
              <div className="info-cell full-span-cell">
                <span className="info-label">Fecha de nacimiento</span>
                <strong>{formatDate(selectedParticipant.fechaNacimiento) || 'No indicada'}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
