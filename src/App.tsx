import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Topbar } from './components/Topbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppProvider, useAppContext } from './context/AppContext';
import { AccountsPage } from './pages/AccountsPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { DashboardPage } from './pages/DashboardPage';
import { GuestPage } from './pages/GuestPage';
import { LoginPage } from './pages/LoginPage';
import { ParticipantsPage } from './pages/ParticipantsPage';
import { ProfilePage } from './pages/ProfilePage';

function AppShell() {
  const { user } = useAppContext();
  const [showScrollHint, setShowScrollHint] = useState(false);

  useEffect(() => {
    const checkScrollState = () => {
      const hasScroll = document.documentElement.scrollHeight > window.innerHeight + 8;
      const isSmallDisplay = window.innerWidth <= 1024;
      setShowScrollHint(hasScroll && !isSmallDisplay);
    };

    checkScrollState();
    window.addEventListener('resize', checkScrollState);
    window.addEventListener('scroll', checkScrollState, { passive: true });

    return () => {
      window.removeEventListener('resize', checkScrollState);
      window.removeEventListener('scroll', checkScrollState);
    };
  }, []);

  const content = user ? (
    user.role === 'guest' ? (
      <div className="app-shell">
        <main className="main-panel main-panel-wide">
          <Topbar />
          <Routes>
            <Route path="/" element={<GuestPage />} />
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
            <Route path="/profile" element={<ProfilePage />} />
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
      {showScrollHint && (
        <div className="scroll-hint-bubble" aria-live="polite">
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
