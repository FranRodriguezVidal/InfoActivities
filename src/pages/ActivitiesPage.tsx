import { useMemo, useState } from 'react';
import { FileSpreadsheet, Plus, Trash2, UploadCloud, Pencil, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { parseCsvFile, parseXlsxFile, detectDuplicateEmails, exportCsv, exportXlsx } from '../services/importExport';
import { formatDate } from '../utils/format';

export function ActivitiesPage() {
  const { activities, createActivity, updateActivity, deleteActivity } = useAppContext();
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);
  const [duplicateRows, setDuplicateRows] = useState<Record<string, unknown>[]>([]);
  const [selectedRows, setSelectedRows] = useState<Record<string, unknown>[]>([]);
  const [form, setForm] = useState({ nombre: '', descripcion: '', fechaInicio: '', fechaFin: '', ubicacion: '', plazas: '20' });
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);

  const assignedPreview = useMemo(() => {
    return previewRows.slice(0, 5);
  }, [previewRows]);

 const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  if (!form.nombre.trim()) return;

  const activityData = {
    nombre: form.nombre.trim(),
    descripcion: form.descripcion.trim(),
    fechaInicio: form.fechaInicio,
    fechaFin: form.fechaFin,
    ubicacion: form.ubicacion.trim(),
    plazas: Number(form.plazas) || 0,
  };

  if (editingActivityId) {
    updateActivity(editingActivityId, activityData);
  } else {
    createActivity(activityData);
  }

  setForm({
    nombre: '',
    descripcion: '',
    fechaInicio: '',
    fechaFin: '',
    ubicacion: '',
    plazas: '20',
  });

  setEditingActivityId(null);
};
const handleEdit = (activity: typeof activities[number]) => {
  setEditingActivityId(activity.id);

  setForm({
    nombre: activity.nombre,
    descripcion: activity.descripcion,
    fechaInicio: activity.fechaInicio,
    fechaFin: activity.fechaFin,
    ubicacion: activity.ubicacion,
    plazas: String(activity.plazas),
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
};
  const handleFileImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const rows = file.name.endsWith('.csv') ? await parseCsvFile(file) : await parseXlsxFile(file);
      const duplicates = detectDuplicateEmails(rows, 'email');
      setPreviewRows(rows);
      setDuplicateRows(duplicates);
      setSelectedRows(rows.slice(0, 10));
    } catch (error) {
      console.error(error);
      setPreviewRows([]);
      setDuplicateRows([]);
    }
  };

  const handleExport = (type: 'csv' | 'xlsx') => {
    const data = selectedRows.length ? selectedRows : activities.map((activity) => ({
      nombre: activity.nombre,
      descripcion: activity.descripcion,
      ubicacion: activity.ubicacion,
      plazas: activity.plazas,
      fechaInicio: activity.fechaInicio,
      fechaFin: activity.fechaFin,
    }));

    const blob = type === 'csv' ? new Blob([exportCsv(data)], { type: 'text/csv;charset=utf-8;' }) : exportXlsx(data);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `export-actividad-${Date.now()}.${type}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page-shell">
      <div className="page-header split-header">
        <div>
          <p className="eyebrow">Actividades</p>
          <h2>Gestión de actividades</h2>
        </div>
        <div className="button-group">
          <label className="secondary-button file-input-button">
            <UploadCloud size={16} />
            Importar
            <input type="file" accept=".csv,.xlsx" onChange={handleFileImport} />
          </label>
          <button type="button" className="secondary-button" onClick={() => handleExport('csv')}>
            <FileSpreadsheet size={16} /> CSV
          </button>
          <button type="button" className="secondary-button" onClick={() => handleExport('xlsx')}>
            <FileSpreadsheet size={16} /> XLSX
          </button>
        </div>
      </div>

      <div className="content-grid two-columns">
        <section className="panel-block">
          <div className="block-header">
            <strong>{editingActivityId ? 'Editar actividad' : 'Crear actividad'}</strong>
          </div>
          <form onSubmit={handleSubmit} className="form-grid compact">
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
              <span>Fecha fin</span>
              <input type="date" value={form.fechaFin} onChange={(event) => setForm({ ...form, fechaFin: event.target.value })} />
            </label>
            <label className="full-width">
              <span>Descripción</span>
              <textarea value={form.descripcion} onChange={(event) => setForm({ ...form, descripcion: event.target.value })} rows={3} />
            </label>
            <button type="submit" className="primary-button">
  {editingActivityId ? <Pencil size={16} /> : <Plus size={16} />}
  {editingActivityId ? 'Guardar cambios' : 'Guardar actividad'}
</button>

{editingActivityId && (
  <button
    type="button"
    className="secondary-button"
    onClick={() => {
      setEditingActivityId(null);
      setForm({
        nombre: '',
        descripcion: '',
        fechaInicio: '',
        fechaFin: '',
        ubicacion: '',
        plazas: '20',
      });
    }}
  >
    <X size={16} /> Cancelar
  </button>
)}
          </form>
        </section>

        <section className="panel-block">
          <div className="block-header">
            <strong>Vista previa de importación</strong>
          </div>
          {previewRows.length === 0 ? (
            <p className="muted-copy">No hay archivos importados todavía.</p>
          ) : (
            <>
              <div className="preview-summary">
                <span>{previewRows.length} registros</span>
                {duplicateRows.length > 0 && <span className="status-badge warning">{duplicateRows.length} duplicados</span>}
              </div>
              <div className="list-table small-list">
                {assignedPreview.map((row, index) => (
                  <div key={`${Object.values(row).join('-')}-${index}`} className="list-row">
                    <div>
                      <strong>{String(row.email ?? 'Sin email')}</strong>
                      <small>{Object.keys(row).join(' • ')}</small>
                    </div>
                    <span>{index + 1}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="panel-block activity-list-panel">
        <div className="block-header">
          <strong>Actividades existentes</strong>
        </div>
        <div className="list-table">
          {activities.map((activity) => (
            <div key={activity.id} className="list-row activity-row">
              <div>
                <strong>{activity.nombre}</strong>
                <small>{activity.descripcion || 'Sin descripción'}</small>
              </div>
              <div className="date-column">
                <span>{formatDate(activity.fechaInicio)}</span>
                <small>{activity.ubicacion}</small>
              </div>
              <div className="action-buttons">
  <button
    type="button"
    className="tiny-button"
    onClick={() => handleEdit(activity)}
  >
    <Pencil size={14} /> Editar
  </button>

  <button
    type="button"
    className="tiny-button"
    onClick={() => updateActivity(activity.id, {
      plazas: activity.plazas + 1
    })}
  >
    +1 plaza
  </button>

  <button
    type="button"
    className="tiny-button danger"
    onClick={() => deleteActivity(activity.id)}
  >
    <Trash2 size={14} /> Eliminar
  </button>
</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
