import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useAppContext();
  const [email, setEmail] = useState('admin1@fesorcam.org');
  const [password, setPassword] = useState('FeSorCam2026');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      await signIn(email, password);
      navigate('/');
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Error al iniciar sesión.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark large">InfoAc</div>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label>
            <span>Correo electrónico</span>
            <div className="password-field">
              <input type="text" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin" />
            </div>
          </label>

          <label>
            <span>Contraseña</span>
            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="admin"
              />
              <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label="Mostrar u ocultar contraseña">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {error && <div className="error-box">{error}</div>}

          <button type="submit" className="primary-button" disabled={isSubmitting}>
            <ShieldCheck size={18} />
            {isSubmitting ? 'Iniciando sesión...' : 'Iniciar sesión'}
          </button>
        </form>

        <p className="login-note">Acceso restringido solo para personal autorizado.</p>
        <p className="login-copyright">© 2026 InfoActivities</p>
      </div>
    </div>
  );
}
