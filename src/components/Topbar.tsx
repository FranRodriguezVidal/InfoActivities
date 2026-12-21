import { CalendarDays, ChevronDown, FileClock, LayoutDashboard, LogOut, UserCircle2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { getInitials } from '../utils/format';

const statusMessages = {
  GOOD: [
    'Panel operativo y listo para la gestión diaria.',
    'La plataforma responde con claridad y estabilidad.',
    'La sesión está activa y el flujo principal funciona correctamente.',
    'Los datos se gestionan con orden y sin incidencias.',
    'La app está preparada para atender la administración de FESORCAM.',
    'Todo está disponible y listo para trabajar con normalidad.',
    'La navegación es estable y la información se muestra correctamente.',
  ],
  AVERAGE: [
    'El sistema está operativo y preparado para seguir mejorando.',
    'La aplicación responde bien y mantiene un uso estable.',
    'El flujo principal funciona correctamente con ajustes menores pendientes.',
    'La plataforma está en funcionamiento y la experiencia es clara.',
    'La gestión de usuarios y actividades está disponible sin bloqueos.',
    'La app responde con normalidad y mantiene un uso estable.',
    'Todo está funcionando con un nivel de servicio correcto.',
  ],
  FAIL: [
    'La aplicación necesita revisión antes de continuar con uso normal.',
    'Se detectó una incidencia en el flujo principal y requiere atención.',
  ],
} as const;

export function Topbar() {
  const { user, signOut, demoMode } = useAppContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const status = demoMode ? 'GOOD' : 'AVERAGE';
  const isHome = location.pathname === '/' || location.pathname === '/inicio';
  const isProfile = location.pathname === '/profile';
  const isCalendar = location.pathname === '/calendar';
  const isRecords = location.pathname === '/records';

  const statusKey = status as keyof typeof statusMessages;
  const randomText = useMemo(
    () => statusMessages[statusKey][Math.floor(Math.random() * statusMessages[statusKey].length)],
    [statusKey],
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const handleSignOut = () => {
    setMenuOpen(false);
    signOut();
  };

  return (
    <header className="topbar">
      <div className="topbar-title">
        <div className="brand-mark brand-mark-small">InfoAc</div>
        <h1>InfoActivities</h1>
      </div>

      <div className="topbar-status-group">
        <span className={`status-badge status-badge-inline ${status.toLowerCase()}`}>ESTADO: {status}</span>
        <div className="topbar-status-copy">
          <div className="topbar-status-message">{randomText}</div>
        </div>
      </div>

      <div className="topbar-actions">
        <div className="profile-menu" ref={menuRef}>
          <button
            type="button"
            className="profile-summary"
            onClick={() => setMenuOpen((current) => !current)}
            aria-expanded={menuOpen}
            aria-label="Abrir menú del perfil"
          >
            {user.avatarUrl ? (
              <img className="avatar-image" src={user.avatarUrl} alt={user.fullName} />
            ) : (
              <div className="avatar-circle">{getInitials(user.fullName)}</div>
            )}
            <div className="profile-summary-text">
              <strong>{user.fullName}</strong>
              <small>{user.email}</small>
            </div>
            <ChevronDown size={16} />
          </button>

          {menuOpen && (
            <div className="profile-dropdown" role="menu" aria-label="Menú del perfil">
              <Link to="/" onClick={() => setMenuOpen(false)} className={isHome ? 'menu-item-active' : ''}>
                <span className={`menu-indicator ${isHome ? 'active' : ''}`} aria-hidden="true" />
                <LayoutDashboard size={16} />
                Inicio
              </Link>
              <Link to="/profile" onClick={() => setMenuOpen(false)} className={isProfile ? 'menu-item-active' : ''}>
                <span className={`menu-indicator ${isProfile ? 'active' : ''}`} aria-hidden="true" />
                <UserCircle2 size={16} />
                Mi perfil
              </Link>
              {(user.role === 'admin' || user.role === 'volunteer') && (
                <Link to="/calendar" onClick={() => setMenuOpen(false)} className={isCalendar ? 'menu-item-active' : ''}>
                  <span className={`menu-indicator ${isCalendar ? 'active' : ''}`} aria-hidden="true" />
                  <CalendarDays size={16} />
                  Calendario
                </Link>
              )}
              {user.role === 'admin' && (
                <Link to="/records" onClick={() => setMenuOpen(false)} className={isRecords ? 'menu-item-active' : ''}>
                  <span className={`menu-indicator ${isRecords ? 'active' : ''}`} aria-hidden="true" />
                  <FileClock size={16} />
                  Registros
                </Link>
              )}
              <button type="button" onClick={handleSignOut} className="logout-button">
                <LogOut size={16} />
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
