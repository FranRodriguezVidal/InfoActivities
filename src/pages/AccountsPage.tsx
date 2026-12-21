import { AlertTriangle, ArrowLeft, Eye, EyeOff, Pencil, Search, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import type { Profile, Role } from '../types';

export function AccountsPage() {
  const { user, profiles, createAccount, updateProfileByAdmin, deleteProfileByAdmin } = useAppContext();
  const [form, setForm] = useState({ fullName: '', lastName: '', email: '', password: '', role: 'volunteer' as Role, active: true });
  const [search, setSearch] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<'all' | 'admin' | 'regular'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', lastName: '', email: '', password: '', role: 'volunteer' as Role, active: true, adminPassword: '' });
  const [deleteUser, setDeleteUser] = useState<Profile | null>(null);
  const [deleteAdminPassword, setDeleteAdminPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [showEditAdminPassword, setShowEditAdminPassword] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(3);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const filteredProfiles = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    let nextProfiles = profiles;

    if (accountTab === 'admin') {
      nextProfiles = nextProfiles.filter((profile) => profile.role === 'admin');
    }
    if (accountTab === 'regular') {
      nextProfiles = nextProfiles.filter((profile) => profile.role !== 'admin');
    }

    if (!normalized) return nextProfiles;
    return nextProfiles.filter((profile) => profile.fullName.toLowerCase().includes(normalized) || profile.email.toLowerCase().includes(normalized));
  }, [accountTab, profiles, search]);

  const totalPages = Math.max(1, Math.ceil(filteredProfiles.length / pageSize));
  const currentPageProfiles = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredProfiles.slice(startIndex, startIndex + pageSize);
  }, [currentPage, filteredProfiles, pageSize]);

  const handleTabChange = (nextTab: 'all' | 'admin' | 'regular') => {
    setAccountTab(nextTab);
    setCurrentPage(1);
  };

  const openEdit = (profile: Profile) => {
    const [firstName, ...rest] = (profile.fullName || '').split(/\s+/).filter(Boolean);
    const lastNameValue = rest.join(' ');

    setEditingId(profile.id);
    setEditForm({
      fullName: firstName || profile.fullName,
      lastName: lastNameValue || profile.lastName || '',
      email: profile.email,
      password: '',
      role: profile.role,
      active: profile.active,
      adminPassword: '',
    });
    setError('');
    setSuccess('');
  };

  const resetEdit = () => {
    setEditingId(null);
    setEditForm({ fullName: '', lastName: '', email: '', password: '', role: 'volunteer', active: true, adminPassword: '' });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    try {
      await createAccount({
        email: form.email,
        fullName: form.fullName,
        lastName: form.lastName,
        password: form.password,
        role: form.role,
        active: form.active,
      });
      setSuccess('Cuenta creada correctamente.');
      setForm({ fullName: '', lastName: '', email: '', password: '', role: 'volunteer', active: true });
    } catch (creationError) {
      setError(creationError instanceof Error ? creationError.message : 'No se pudo crear la cuenta.');
    }
  };

  const handleSaveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!editingId) return;

    try {
      const profile = profiles.find((item) => item.id === editingId);
      if (!profile) {
        throw new Error('No se encontró la cuenta a editar.');
      }

      const nextPayload = {
        id: profile.id,
        fullName: editForm.fullName.trim(),
        lastName: editForm.lastName.trim(),
        email: editForm.email.trim(),
        role: editForm.role,
        active: editForm.active,
        password: editForm.password.trim(),
        adminPassword: editForm.adminPassword.trim(),
      };

      if (!nextPayload.fullName || !nextPayload.email) {
        throw new Error('Nombre y correo son obligatorios.');
      }

      if (!nextPayload.adminPassword) {
        throw new Error('La contraseña de administrador es obligatoria para guardar cambios.');
      }

      await updateProfileByAdmin(nextPayload);
      setSuccess('Usuario actualizado correctamente.');
      resetEdit();
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : 'No se pudo actualizar la cuenta.');
    }
  };

  const handleDelete = async () => {
    if (!deleteUser) return;
    setError('');
    setSuccess('');
    setIsDeleting(true);

    try {
      if (!deleteAdminPassword.trim()) {
        throw new Error('Introduce la contraseña del administrador para confirmar la eliminación.');
      }

      await deleteProfileByAdmin({ profileId: deleteUser.id, adminPassword: deleteAdminPassword.trim() });
      setSuccess('Usuario eliminado correctamente.');
      setDeleteUser(null);
      setDeleteAdminPassword('');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar la cuenta.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page-shell accounts-page">
      <div className="page-header split-header">
        <div>
          <h2>Usuarios</h2>
        </div>
        <div className="button-group">
          <button type="button" className="primary-button" onClick={() => setIsCreateModalOpen(true)}>
            <UserPlus size={16} /> Crear usuario
          </button>
          <Link to="/" className="secondary-button back-link-button">
            <ArrowLeft size={16} /> Volver al inicio
          </Link>
        </div>
      </div>

      <div className="content-grid one-column">
        <section className="panel-block accounts-list-panel">
          <div className="block-header">
            <strong>Usuarios registrados</strong>
            <div className="account-tabs" aria-label="Filtros de usuarios">
              <button type="button" className={accountTab === 'all' ? 'account-tab active' : 'account-tab'} onClick={() => handleTabChange('all')}>
                Todos
              </button>
              <button type="button" className={accountTab === 'admin' ? 'account-tab active admin-tab' : 'account-tab admin-tab'} onClick={() => handleTabChange('admin')}>
                Administradores
              </button>
              <button type="button" className={accountTab === 'regular' ? 'account-tab active' : 'account-tab'} onClick={() => handleTabChange('regular')}>
                Voluntarios
              </button>
            </div>
          </div>

          {accountTab === 'admin' && (
            <div className="admin-warning-banner">
              <AlertTriangle size={16} />
              Zona sensible: edición y eliminación de administradores.
            </div>
          )}

          <div className="search-row">
            <Search size={16} color="#64748b" />
            <input value={search} onChange={(event) => {
              setSearch(event.target.value);
              setCurrentPage(1);
            }} placeholder="Buscar por nombre o correo" />
          </div>

          <div className={accountTab === 'admin' ? 'list-table admin-zone' : 'list-table'}>
            {currentPageProfiles.map((profile) => (
              <div key={profile.id} className={profile.role === 'admin' ? 'list-row account-row admin-row' : 'list-row account-row'}>
                <div>
                  <strong>{profile.fullName}</strong>
                  <small>{profile.email}</small>
                </div>
                <div className="account-actions">
                  {user?.id === profile.id && (
                    <span className="current-user-warning">
                      Eres tú · cuidado, podrías perder el acceso
                    </span>
                  )}
                  <span className={`status-badge ${profile.role === 'admin' ? 'info' : profile.active ? 'success' : 'fail'}`}>
                    {profile.role === 'admin' ? 'Admin' : profile.active ? 'Activa' : 'Inactiva'}
                  </span>
                  <div className="button-group compact-actions">
                    <button type="button" className="management-button edit-button" onClick={() => openEdit(profile)}><Pencil size={14} /> Editar</button>
                    <button type="button" className="management-button delete-button" onClick={() => setDeleteUser(profile)}><Trash2 size={14} /> Eliminar</button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredProfiles.length > pageSize && (
            <div className="pagination-row" aria-label="Paginación de usuarios">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1}
              >
                Anterior
              </button>
              <span className="pagination-info">Mostrando {Math.min((currentPage - 1) * pageSize + 1, filteredProfiles.length)}-{Math.min(currentPage * pageSize, filteredProfiles.length)} de {filteredProfiles.length}</span>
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
        </section>
      </div>

      {isCreateModalOpen && (
        <div className="modal-overlay" onClick={() => setIsCreateModalOpen(false)}>
          <div className="modal-card full-screen-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Nueva cuenta</p>
                <h3>Crear usuario</h3>
              </div>
              <button type="button" className="icon-button" onClick={() => setIsCreateModalOpen(false)}>×</button>
            </div>

            <form onSubmit={(event) => {
              void handleSubmit(event);
              if (!error) {
                setIsCreateModalOpen(false);
              }
            }} className="modal-form">
              <div className="two-column-form">
                <label>
                  <span>Nombre</span>
                  <input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
                </label>
                <label>
                  <span>Apellidos</span>
                  <input value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
                </label>
                <label>
                  <span>Correo electrónico</span>
                  <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
                </label>
                <label>
                  <span>Contraseña inicial</span>
                  <div className="password-input-wrap">
                    <input type={showCreatePassword ? 'text' : 'password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
                    <button type="button" className="password-toggle" onClick={() => setShowCreatePassword((current) => !current)} aria-label={showCreatePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                      {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
                <label>
                  <span>Tipo de usuario</span>
                  <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as Role })}>
                    <option value="admin">Administrador</option>
                    <option value="volunteer">Voluntario</option>
                    <option value="guest">Voluntario invitado</option>
                  </select>
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
                  <span>Cuenta activa</span>
                </label>
              </div>

              {(error || success) && (
                <div className="form-status-block">
                  {error && <div className="error-box">{error}</div>}
                  {success && <div className="success-box">{success}</div>}
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setIsCreateModalOpen(false)}>Cancelar</button>
                <button type="submit" className="primary-button">Crear cuenta</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingId && (
        <div className="modal-overlay" onClick={resetEdit}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Editar usuario</h3>
              <button type="button" className="icon-button" onClick={resetEdit}>×</button>
            </div>
            <form className="modal-form" onSubmit={handleSaveEdit}>
              <label>
                <span>Nombre</span>
                <input value={editForm.fullName} onChange={(event) => setEditForm({ ...editForm, fullName: event.target.value })} />
              </label>
              <label>
                <span>Apellidos</span>
                <input value={editForm.lastName} onChange={(event) => setEditForm({ ...editForm, lastName: event.target.value })} />
              </label>
              <label>
                <span>Correo electrónico</span>
                <input type="email" value={editForm.email} onChange={(event) => setEditForm({ ...editForm, email: event.target.value })} />
              </label>
              <label>
                <span>Nueva contraseña (opcional)</span>
                <div className="password-input-wrap">
                  <input type={showEditPassword ? 'text' : 'password'} value={editForm.password} onChange={(event) => setEditForm({ ...editForm, password: event.target.value })} placeholder="Dejar vacío para no cambiarla" />
                  <button type="button" className="password-toggle" onClick={() => setShowEditPassword((current) => !current)} aria-label={showEditPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showEditPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <label>
                <span>Tipo de usuario</span>
                <select value={editForm.role} onChange={(event) => setEditForm({ ...editForm, role: event.target.value as Role })}>
                  <option value="admin">Administrador</option>
                  <option value="volunteer">Voluntario</option>
                  <option value="guest">Voluntario invitado</option>
                </select>
              </label>
              <label className="checkbox-row">
                <input type="checkbox" checked={editForm.active} onChange={(event) => setEditForm({ ...editForm, active: event.target.checked })} />
                <span>Cuenta activa</span>
              </label>
              <label>
                <span>Contraseña de administrador</span>
                <div className="password-input-wrap">
                  <input type={showEditAdminPassword ? 'text' : 'password'} value={editForm.adminPassword} onChange={(event) => setEditForm({ ...editForm, adminPassword: event.target.value })} placeholder="Requerida para guardar" />
                  <button type="button" className="password-toggle" onClick={() => setShowEditAdminPassword((current) => !current)} aria-label={showEditAdminPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showEditAdminPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={resetEdit}>Cancelar</button>
                <button type="submit" className="primary-button"><ShieldCheck size={16} /> Guardar cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteUser && (
        <div className="modal-overlay" onClick={() => setDeleteUser(null)}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Eliminar usuario</h3>
              <button type="button" className="icon-button" onClick={() => setDeleteUser(null)}>×</button>
            </div>
            <p>¿Seguro que quieres eliminar a <strong>{deleteUser.fullName}</strong>? Esta acción requiere confirmar con la contraseña del administrador.</p>
            <form className="modal-form" onSubmit={(event) => { event.preventDefault(); void handleDelete(); }}>
              <label>
                <span>Contraseña del administrador</span>
                <div className="password-input-wrap">
                  <input type={showDeletePassword ? 'text' : 'password'} value={deleteAdminPassword} onChange={(event) => setDeleteAdminPassword(event.target.value)} placeholder="Introduce la contraseña del administrador" />
                  <button type="button" className="password-toggle" onClick={() => setShowDeletePassword((current) => !current)} aria-label={showDeletePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                    {showDeletePassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setDeleteUser(null)}>Cancelar</button>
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
