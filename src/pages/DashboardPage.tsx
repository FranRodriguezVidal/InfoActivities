import { BriefcaseBusiness, Settings2, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { UpcomingActivityCard } from '../components/UpcomingActivityCard';

export function DashboardPage() {
  const { user, participants, activities, demoMode } = useAppContext();

  if (!user) return null;

  const status = demoMode ? 'GOOD' : 'AVERAGE';

  const cards = [
    { title: 'Configuración', description: 'Gestión general, cuentas y roles.', icon: Settings2, visible: user.role === 'admin', href: '/config' },
    { title: 'Participantes', description: `${participants.length} fichas registradas.`, icon: Users, visible: true, href: '/participants' },
    { title: 'Actividades', description: `${activities.length} actividades creadas.`, icon: BriefcaseBusiness, visible: true, href: '/activities' },
  ];

  void status;

  return (
    <div className="page-shell">
      <div className="page-header home-header">
        <div className="home-header-copy">
          <h2>Inicio</h2>
        </div>
      </div>

      <div className={`stats-grid stats-grid-compact ${user.role === 'volunteer' ? 'volunteer-dashboard-grid' : ''}`}>
        {cards.filter((card) => card.visible).map(({ title, description, icon: Icon, href }) => (
          <Link key={title} to={href} className="stat-card stat-card-link">
            <div className="card-head">
              <div className="card-icon"><Icon size={20} /></div>
              <h3>{title}</h3>
            </div>
            <p>{description}</p>
          </Link>
        ))}
        {user.role === 'volunteer' && (
          <UpcomingActivityCard activities={activities} compact />
        )}
      </div>

      {user.role === 'admin' && <UpcomingActivityCard activities={activities} />}

    </div>
  );
}
