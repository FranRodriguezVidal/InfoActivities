import { Camera, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { getInitials } from '../utils/format';

export function ProfilePage() {
  const { user } = useAppContext();

  if (!user) return null;

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Perfil</p>
          <h2>Mi perfil</h2>
        </div>
      </div>

      <div className="profile-card">
        <div className="profile-main">
          <div className="avatar-circle large">{getInitials(user.fullName)}</div>
          <div>
            <h3>{user.fullName}</h3>
            <p>{user.email}</p>
            <span className="status-badge info">{user.role}</span>
          </div>
        </div>

        <div className="profile-actions">
          <button type="button" className="secondary-button"><Camera size={16} /> Cambiar fotografía</button>
          <button type="button" className="secondary-button"><Mail size={16} /> Cambiar correo</button>
          <button type="button" className="secondary-button"><KeyRound size={16} /> Cambiar contraseña</button>
          <button type="button" className="secondary-button"><ShieldCheck size={16} /> Seguridad</button>
        </div>
      </div>
    </div>
  );
}
