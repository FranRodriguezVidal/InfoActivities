import { Camera, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { getInitials } from '../utils/format';

const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function ProfilePage() {
  const { user, updateProfileAvatar } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!user) return null;

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(null);

    if (!allowedImageTypes.includes(file.type)) {
      setError('Solo se permiten imágenes JPG, PNG, WebP o GIF.');
      event.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('La imagen debe pesar menos de 2 MB.');
      event.target.value = '';
      return;
    }

    try {
      await updateProfileAvatar(file);
      setSuccess('Foto de perfil actualizada correctamente.');
    } catch {
      setError('No se pudo cargar la imagen seleccionada.');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className="page-shell">
      <div className="page-header">
        <div>
          <h2>Mi perfil</h2>
        </div>
      </div>

      <div className="profile-card">
        <div className="profile-main">
          {user.avatarUrl ? (
            <img className="avatar-image large" src={user.avatarUrl} alt={user.fullName} />
          ) : (
            <div className="avatar-circle large">{getInitials(user.fullName)}</div>
          )}
          <div>
            <h3>{user.fullName}</h3>
            <p>{user.email}</p>
            <span className="status-badge info">{user.role}</span>
          </div>
        </div>

        {error && <div className="error-box">{error}</div>}
        {success && <div className="success-box">{success}</div>}

        <div className="profile-actions">
          <button type="button" className="secondary-button file-input-button" onClick={() => fileInputRef.current?.click()}>
            <Camera size={16} /> Cambiar fotografía
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleImageChange}
              aria-label="Subir foto de perfil"
            />
          </button>
          <button type="button" className="secondary-button"><Mail size={16} /> Cambiar correo</button>
          <button type="button" className="secondary-button"><KeyRound size={16} /> Cambiar contraseña</button>
          <button type="button" className="secondary-button"><ShieldCheck size={16} /> Seguridad</button>
        </div>
      </div>
    </div>
  );
}
