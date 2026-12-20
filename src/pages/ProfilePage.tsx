import { ArrowLeft, Camera, Eye, EyeOff, KeyRound, Mail, Trash2, X } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { getInitials } from '../utils/format';

export function ProfilePage() {
  const { user, updateProfileAvatar, removeProfileAvatar, changePassword, changeEmail } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [isSubmittingEmail, setIsSubmittingEmail] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showEmailCurrentPassword, setShowEmailCurrentPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [emailForm, setEmailForm] = useState({
    newEmail: '',
    currentPassword: '',
  });

  if (!user) return null;

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccess(null);

    const imageExtension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const isAllowedImage = file.type.startsWith('image/')
      || ['heic', 'heif', 'jpg', 'jpeg', 'png', 'webp', 'gif'].includes(imageExtension);

    if (!isAllowedImage) {
      setError('Selecciona una imagen válida desde Fotos.');
      event.target.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('La imagen debe pesar menos de 10 MB.');
      event.target.value = '';
      return;
    }

    try {
      setIsUploadingAvatar(true);
      await updateProfileAvatar(file);
      setSuccess('Foto de perfil actualizada correctamente.');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'No se pudo cargar la imagen seleccionada.');
    } finally {
      setIsUploadingAvatar(false);
      event.target.value = '';
    }
  };

  const resetPasswordForm = () => {
    setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setShowPasswordModal(false);
  };

  const resetEmailForm = () => {
    setEmailForm({ newEmail: '', currentPassword: '' });
    setShowEmailCurrentPassword(false);
    setShowEmailModal(false);
  };

  const handlePasswordChange = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmittingPassword(true);

    try {
      await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      });
      setSuccess('La contraseña se ha actualizado correctamente.');
      resetPasswordForm();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  const handleEmailChange = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmittingEmail(true);

    try {
      const nextEmail = emailForm.newEmail.trim();
      if (!nextEmail) {
        throw new Error('Escribe el nuevo correo para continuar.');
      }

      await changeEmail({
        newEmail: nextEmail,
        currentPassword: emailForm.currentPassword,
      });
      setSuccess('El correo se ha actualizado correctamente.');
      resetEmailForm();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : 'No se pudo cambiar el correo.');
    } finally {
      setIsSubmittingEmail(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="page-header split-header">
        <div>
          <h2>Mi perfil</h2>
        </div>
        <Link to="/" className="secondary-button back-link-button">
          <ArrowLeft size={16} /> Volver al inicio
        </Link>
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
          <button type="button" className="secondary-button" onClick={() => fileInputRef.current?.click()} disabled={isUploadingAvatar}>
            <Camera size={16} /> {isUploadingAvatar ? 'Subiendo foto...' : user.avatarUrl ? 'Cambiar foto de perfil' : 'Añadir foto de perfil'}
          </button>
          <input
            ref={fileInputRef}
            className="visually-hidden-file-input"
            type="file"
            accept="image/*,.heic,.heif"
            onChange={handleImageChange}
            aria-label="Subir foto de perfil"
          />
          {user.avatarUrl && (
            <button
              type="button"
              className="secondary-button danger-button"
              onClick={async () => {
                try {
                  await removeProfileAvatar();
                  setSuccess('Foto de perfil eliminada correctamente.');
                  setError(null);
                } catch {
                  setError('No se pudo eliminar la foto de perfil.');
                  setSuccess(null);
                }
              }}
            >
              <Trash2 size={16} /> Eliminar foto de perfil
            </button>
          )}
          <button type="button" className="secondary-button" onClick={() => setShowEmailModal(true)} aria-label="Cambiar correo">
            <Mail size={16} /> Cambiar correo
          </button>
          <button type="button" className="secondary-button" onClick={() => setShowPasswordModal(true)}>
            <KeyRound size={16} /> Cambiar contraseña
          </button>
        </div>
      </div>

      {showEmailModal && (
        <div className="modal-overlay" onClick={resetEmailForm}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Cambiar correo</h3>
              <button type="button" className="icon-button" onClick={resetEmailForm} aria-label="Cerrar modal">
                <X size={16} />
              </button>
            </div>

            <form className="modal-form" onSubmit={handleEmailChange}>
              <label>
                <span>Correo actual</span>
                <div className="password-field compact read-only-field">
                  <input
                    type="text"
                    value={user.email}
                    readOnly
                    aria-label="Correo actual"
                  />
                </div>
              </label>

              <label>
                <span>Nuevo correo</span>
                <div className="password-field compact email-input-field">
                  <input
                    type="email"
                    value={emailForm.newEmail}
                    onChange={(event) => setEmailForm((current) => ({ ...current, newEmail: event.target.value }))}
                    placeholder="nuevo@correo.com"
                    autoComplete="email"
                  />
                </div>
              </label>

              <label>
                <span>Contraseña actual</span>
                <div className="password-field compact">
                  <input
                    type={showEmailCurrentPassword ? 'text' : 'password'}
                    value={emailForm.currentPassword}
                    onChange={(event) => setEmailForm((current) => ({ ...current, currentPassword: event.target.value }))}
                    placeholder="Escribe tu contraseña actual"
                    autoComplete="current-password"
                  />
                  <button type="button" onClick={() => setShowEmailCurrentPassword((value) => !value)} aria-label="Mostrar contraseña actual">
                    {showEmailCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={resetEmailForm}>
                  Cancelar
                </button>
                <button type="submit" className="primary-button" disabled={isSubmittingEmail}>
                  {isSubmittingEmail ? 'Cambiando...' : 'Confirmar cambio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPasswordModal && (
        <div className="modal-overlay" onClick={resetPasswordForm}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>Cambiar contraseña</h3>
              <button type="button" className="icon-button" onClick={resetPasswordForm} aria-label="Cerrar modal">
                <X size={16} />
              </button>
            </div>

            <form className="modal-form" onSubmit={handlePasswordChange}>
              <label>
                <span>Contraseña actual</span>
                <div className="password-field compact">
                  <input
                    type={showCurrentPassword ? 'text' : 'password'}
                    value={passwordForm.currentPassword}
                    onChange={(event) => setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))}
                    placeholder="Escribe tu contraseña actual"
                    autoComplete="current-password"
                  />
                  <button type="button" onClick={() => setShowCurrentPassword((value) => !value)} aria-label="Mostrar contraseña actual">
                    {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <label>
                <span>Nueva contraseña</span>
                <div className="password-field compact">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={passwordForm.newPassword}
                    onChange={(event) => setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))}
                    placeholder="Mínimo 6 caracteres"
                    autoComplete="new-password"
                  />
                  <button type="button" onClick={() => setShowNewPassword((value) => !value)} aria-label="Mostrar nueva contraseña">
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <label>
                <span>Repetir nueva contraseña</span>
                <div className="password-field compact">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={passwordForm.confirmPassword}
                    onChange={(event) => setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                    placeholder="Repite la nueva contraseña"
                    autoComplete="new-password"
                  />
                  <button type="button" onClick={() => setShowConfirmPassword((value) => !value)} aria-label="Mostrar repetición de la nueva contraseña">
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={resetPasswordForm}>
                  Cancelar
                </button>
                <button type="submit" className="primary-button" disabled={isSubmittingPassword}>
                  {isSubmittingPassword ? 'Cambiando...' : 'Confirmar cambio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
