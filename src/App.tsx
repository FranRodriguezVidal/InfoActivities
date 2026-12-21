import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Topbar } from './components/Topbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppProvider, useAppContext } from './context/AppContext';
import { AccountsPage } from './pages/AccountsPage';
import { ActivityInfoPage } from './pages/ActivityInfoPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { DashboardPage } from './pages/DashboardPage';
import { GuestPage } from './pages/GuestPage';
import { LoginPage } from './pages/LoginPage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { ProfilePage } from './pages/ProfilePage';
import { CalendarPage } from './pages/CalendarPage';
import { RecordsPage } from './pages/RecordsPage';

function AppShell() {
  const { user, showSessionWarning, dismissSessionWarning } = useAppContext();
  const [isScrollHintDismissed, setIsScrollHintDismissed] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);

  useEffect(() => {
    const checkScrollState = () => {
      const hasScroll = document.documentElement.scrollHeight > window.innerHeight + 8;
      const isSmallDisplay = window.innerWidth <= 1024;
      setShowScrollHint(hasScroll && !isSmallDisplay && !isScrollHintDismissed);
    };

    checkScrollState();
    window.addEventListener('resize', checkScrollState);
    window.addEventListener('scroll', checkScrollState, { passive: true });

    return () => {
      window.removeEventListener('resize', checkScrollState);
      window.removeEventListener('scroll', checkScrollState);
    };
  }, [isScrollHintDismissed]);

  const dismissScrollHint = () => {
    setIsScrollHintDismissed(true);
    setShowScrollHint(false);
  };

  const content = user ? (
    user.role === 'guest' ? (
      <div className="app-shell">
        <main className="main-panel main-panel-wide">
          <Topbar />
          <Routes>
            <Route path="/" element={<GuestPage />} />
            <Route path="/activities/:activityId" element={<ActivityInfoPage />} />
            <Route
              path="/activities/:activityId/attendance"
              element={
                <div className="page-shell">
                  <section className="panel-block empty-state attendance-placeholder">
                    <strong>404</strong>
                    <h2>Asistencias aún no disponible</h2>
                    <p>Esta sección se añadirá próximamente.</p>
                    <a className="secondary-button" href="/">Volver al inicio</a>
                  </section>
                </div>
              }
            />
            <Route path="/profile" element={<ProfilePage />} />
          </Routes>
        </main>
      </div>
    ) : (
      <div className="app-shell">
        <main className="main-panel main-panel-wide">
          <Topbar />
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/inicio" element={<DashboardPage />} />
            <Route path="/participants" element={<ParticipantsPage />} />
            <Route path="/activities" element={<ActivitiesPage />} />
            <Route path="/activities/:activityId" element={<ActivityInfoPage />} />
            <Route
              path="/activities/:activityId/attendance"
              element={
                <div className="page-shell">
                  <section className="panel-block empty-state attendance-placeholder">
                    <strong>404</strong>
                    <h2>Asistencias aún no disponible</h2>
                    <p>Esta sección se añadirá próximamente.</p>
                    <a className="secondary-button" href="/activities">Volver a actividades</a>
                  </section>
                </div>
              }
            />
            <Route path="/profile" element={<ProfilePage />} />
            <Route
              path="/calendar"
              element={
                <ProtectedRoute allowedRoles={['admin', 'volunteer']}>
                  <CalendarPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/records"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <RecordsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/config"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AccountsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounts"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AccountsPage />
                </ProtectedRoute>
              }
            />
          </Routes>
        </main>
      </div>
    )
  ) : (
    <LoginPage />
  );

  return (
    <>
      {content}
      {showSessionWarning && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="session-warning-title">
          <div className="modal-card session-warning-modal">
            <div className="modal-header">
              <h3 id="session-warning-title">¿Sigues ahí?</h3>
              <button type="button" className="icon-button" onClick={dismissSessionWarning} aria-label="Cerrar aviso de sesión">
                ×
              </button>
            </div>
            <div className="modal-form">
              <p className="session-warning-text">Tu sesión está a punto de cerrarse por inactividad. Si sigues trabajando, pulsa continuar.</p>
              <div className="modal-actions">
                <button type="button" className="primary-button" onClick={dismissSessionWarning}>Sí, estoy aquí</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showScrollHint && (
        <div className="scroll-hint-bubble" aria-live="polite">
          <button type="button" className="scroll-hint-close" onClick={dismissScrollHint} aria-label="Cerrar aviso de scroll">
            ×
          </button>
          <strong>Tip:</strong> si ves que la página tiene scroll, prueba a ajustar el zoom para una mejor experiencia visual.
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
