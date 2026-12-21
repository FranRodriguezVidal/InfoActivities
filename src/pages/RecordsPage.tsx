import { jsPDF } from 'jspdf';
import { ArrowLeft, Download, Eye, EyeOff, FileClock, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, supabaseConfig } from '../config/supabase';
import { useAppContext } from '../context/AppContext';
import { exportCsv, exportXlsx } from '../services/importExport';
import type { AuditRecord } from '../types';

const actionLabels: Record<string, string> = {
  INSERT_activity: 'Actividad creada',
  UPDATE_activity: 'Actividad modificada',
  UPDATE_attendance: 'Asistencia registrada',
  UPDATE_selection: 'Selección modificada',
  DELETE_activity: 'Actividad eliminada',
  INSERT_participant: 'Participante creado',
  UPDATE_participant: 'Participante modificado',
  DELETE_participant: 'Participante eliminado',
};

function mapAuditRecord(row: Record<string, unknown>): AuditRecord {
  return {
    id: String(row.id),
    actorId: row.actor_profile_id ? String(row.actor_profile_id) : undefined,
    actorName: String(row.actor_name ?? 'Usuario desconocido'),
    actorEmail: String(row.actor_email ?? ''),
    actorRole: row.actor_role === 'volunteer' || row.actor_role === 'guest' ? row.actor_role : 'admin',
    action: String(row.action ?? ''),
    entityType: row.entity_type === 'participant' ? 'participant' : 'activity',
    entityId: row.entity_id ? String(row.entity_id) : undefined,
    entityName: String(row.entity_name ?? ''),
    details: row.details && typeof row.details === 'object' ? row.details as Record<string, unknown> : {},
    createdAt: String(row.created_at),
  };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function getExportRows(records: AuditRecord[]) {
  return records.map((record) => ({
    Fecha: new Date(record.createdAt).toLocaleString('es-ES'),
    Usuario: record.actorName,
    Correo: record.actorEmail,
    Rol: record.actorRole,
    Accion: actionLabels[record.action] ?? record.action,
    Entidad: record.entityType === 'activity' ? 'Actividad' : 'Participante',
    Nombre: record.entityName,
    Detalles: JSON.stringify(record.details),
  }));
}

export function RecordsPage() {
  const { user } = useAppContext();
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'activity' | 'participant'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteMode, setDeleteMode] = useState<'selected' | 'all' | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');

    if (!supabase || !supabaseConfig.isConfigured) {
      setRecords([]);
      setLoading(false);
      return;
    }

    const { data, error: loadError } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);

    if (loadError) {
      setError(loadError.message || 'No se pudieron cargar los registros.');
      setRecords([]);
    } else {
      setRecords((data ?? []).map((row) => mapAuditRecord(row as Record<string, unknown>)));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('es');
    return records.filter((record) => {
      if (typeFilter !== 'all' && record.entityType !== typeFilter) return false;
      if (!query) return true;
      return [
        record.actorName,
        record.actorEmail,
        record.actorRole,
        record.entityName,
        actionLabels[record.action] ?? record.action,
      ].some((value) => value.toLocaleLowerCase('es').includes(query));
    });
  }, [records, search, typeFilter]);

  const toggleRecord = (recordId: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(recordId)) next.delete(recordId);
      else next.add(recordId);
      return next;
    });
  };

  const closeDeleteModal = () => {
    setDeleteMode(null);
    setCurrentPassword('');
    setShowPassword(false);
    setError('');
  };

  const handleDelete = async () => {
    if (!deleteMode || !user?.email || !supabase) return;
    if (!currentPassword.trim()) {
      setError('Introduce tu contraseña actual para eliminar registros.');
      return;
    }

    setDeleting(true);
    setError('');

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword.trim(),
      });
      if (signInError || !data.user) {
        throw new Error('La contraseña actual no es correcta.');
      }

      const ids = deleteMode === 'all' ? records.map((record) => record.id) : [...selectedIds];
      if (ids.length === 0) {
        closeDeleteModal();
        return;
      }

      const { error: deleteError } = await supabase
        .from('audit_logs')
        .delete()
        .in('id', ids);

      if (deleteError) throw new Error(deleteError.message || 'No se pudieron eliminar los registros.');

      setRecords((current) => current.filter((record) => !ids.includes(record.id)));
      setSelectedIds(new Set());
      closeDeleteModal();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'No se pudieron eliminar los registros.');
    } finally {
      setDeleting(false);
    }
  };

  const exportRows = useMemo(() => getExportRows(filteredRecords), [filteredRecords]);
  const dateStamp = new Date().toISOString().slice(0, 10);

  const exportPdf = () => {
    const document = new jsPDF({ orientation: 'landscape' });
    document.setFontSize(16);
    document.text('Registro de InfoActivities', 14, 16);
    document.setFontSize(8);

    let y = 27;
    for (const row of exportRows) {
      const line = `${row.Fecha} | ${row.Usuario} (${row.Rol}) | ${row.Accion} | ${row.Entidad}: ${row.Nombre}`;
      const wrapped = document.splitTextToSize(line, 270) as string[];
      if (y + wrapped.length * 4 > 190) {
        document.addPage();
        y = 16;
      }
      document.text(wrapped, 14, y);
      y += wrapped.length * 4 + 2;
    }

    document.save(`registros-${dateStamp}.pdf`);
  };

  return (
    <div className="page-shell records-page">
      <div className="page-header split-header">
        <h2>Registros</h2>
        <div className="button-group">
          <button type="button" className="secondary-button" onClick={() => void loadRecords()}>
            <RefreshCw size={16} /> Actualizar
          </button>
          <button type="button" className="management-button import-button" onClick={() => downloadBlob(new Blob([exportCsv(exportRows)], { type: 'text/csv;charset=utf-8' }), `registros-${dateStamp}.csv`)}>
            <Download size={14} /> CSV
          </button>
          <button type="button" className="management-button import-button" onClick={() => downloadBlob(exportXlsx(exportRows), `registros-${dateStamp}.xlsx`)}>
            <Download size={14} /> XLSX
          </button>
          <button type="button" className="management-button import-button" onClick={exportPdf}>
            <Download size={14} /> PDF
          </button>
          <button type="button" className="management-button delete-button" disabled={selectedIds.size === 0} onClick={() => setDeleteMode('selected')}>
            <Trash2 size={14} /> Borrar seleccionados
          </button>
          <button type="button" className="management-button delete-button" disabled={records.length === 0} onClick={() => setDeleteMode('all')}>
            <Trash2 size={14} /> Borrar todo
          </button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      <section className="panel-block records-panel">
        <div className="records-toolbar">
          <div className="search-row records-search">
            <Search size={16} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar usuario, acción o nombre" />
          </div>
          <div className="activity-tabs">
            <button type="button" className={`activity-tab ${typeFilter === 'all' ? 'active' : ''}`} onClick={() => setTypeFilter('all')}>Todos</button>
            <button type="button" className={`activity-tab ${typeFilter === 'activity' ? 'active' : ''}`} onClick={() => setTypeFilter('activity')}>Actividades</button>
            <button type="button" className={`activity-tab ${typeFilter === 'participant' ? 'active' : ''}`} onClick={() => setTypeFilter('participant')}>Participantes</button>
          </div>
        </div>

        {error && !deleteMode && <div className="form-error-message">{error}</div>}

        <div className="records-table-wrap">
          {loading ? (
            <div className="activity-list-empty-state">Cargando registros...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="activity-list-empty-state">
              <FileClock size={30} />
              <strong>No hay registros para mostrar</strong>
              <p>Las nuevas acciones quedarán guardadas automáticamente.</p>
            </div>
          ) : (
            <table className="records-table">
              <thead>
                <tr>
                  <th><input type="checkbox" aria-label="Seleccionar todos los registros visibles" checked={filteredRecords.length > 0 && filteredRecords.every((record) => selectedIds.has(record.id))} onChange={(event) => setSelectedIds(event.target.checked ? new Set(filteredRecords.map((record) => record.id)) : new Set())} /></th>
                  <th>Fecha</th>
                  <th>Usuario</th>
                  <th>Acción</th>
                  <th>Elemento</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((record) => (
                  <tr key={record.id}>
                    <td><input type="checkbox" aria-label={`Seleccionar registro de ${record.entityName}`} checked={selectedIds.has(record.id)} onChange={() => toggleRecord(record.id)} /></td>
                    <td>{new Date(record.createdAt).toLocaleString('es-ES')}</td>
                    <td><strong>{record.actorName}</strong><small>{record.actorEmail}</small><small>{record.actorRole}</small></td>
                    <td><span className="status-badge info">{actionLabels[record.action] ?? record.action}</span></td>
                    <td><strong>{record.entityName || 'Sin nombre'}</strong><small>{record.entityType === 'activity' ? 'Actividad' : 'Participante'}</small></td>
                    <td className="records-detail-cell">{Object.entries(record.details).map(([key, value]) => <span key={key}><b>{key}:</b> {typeof value === 'object' ? JSON.stringify(value) : String(value)}</span>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {deleteMode && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={closeDeleteModal}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Eliminar registros</h3>
              <button type="button" className="icon-button" onClick={closeDeleteModal}>×</button>
            </div>
            <p>{deleteMode === 'all' ? 'Se eliminarán todos los registros.' : `Se eliminarán ${selectedIds.size} registros.`} Esta acción requiere tu contraseña actual.</p>
            <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void handleDelete(); }}>
              <label>
                <span>Contraseña actual</span>
                <div className="password-input-wrap">
                  <input type={showPassword ? 'text' : 'password'} value={currentPassword} onChange={(event) => { setCurrentPassword(event.target.value); setError(''); }} autoComplete="current-password" />
                  <button type="button" className="password-toggle" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              {error && <div className="form-error-message">{error}</div>}
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={closeDeleteModal}>Cancelar</button>
                <button type="submit" className="primary-button danger-button" disabled={deleting}>{deleting ? 'Eliminando...' : 'Eliminar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
