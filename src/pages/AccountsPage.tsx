import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import type { Role } from '../types';

export function AccountsPage() {
  const { profiles, createAccount } = useAppContext();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'volunteer' as Role, active: true });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');

    try {
      await createAccount(form);
      setSuccess('Cuenta creada correctamente.');
      setForm({ fullName: '', email: '', password: '', role: 'volunteer', active: true });
    } catch (creationError) {
      setError(creationError instanceof Error ? creationError.message : 'No se pudo crear la cuenta.');
    }
  };

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Configuración</p>
          <h2>Gestión de cuentas</h2>
        </div>
      </div>

      <div className="content-grid two-columns">
        <section className="panel-block">
          <div className="block-header">
            <strong><UserPlus size={16} /> Crear usuario</strong>
          </div>
          <form onSubmit={handleSubmit} className="form-grid compact">
            <label>
              <span>Nombre</span>
              <input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
            </label>
            <label>
              <span>Correo electrónico</span>
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </label>
            <label>
              <span>Contraseña inicial</span>
              <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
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
            {error && <div className="error-box">{error}</div>}
            {success && <div className="success-box">{success}</div>}
            <button type="submit" className="primary-button">Guardar cuenta</button>
          </form>
        </section>

        <section className="panel-block">
          <div className="block-header">
            <strong>Usuarios registrados</strong>
          </div>
          <div className="list-table">
            {profiles.map((profile) => (
              <div key={profile.id} className="list-row">
                <div>
                  <strong>{profile.fullName}</strong>
                  <small>{profile.email}</small>
                </div>
                <span>{profile.active ? 'Activa' : 'Inactiva'}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
