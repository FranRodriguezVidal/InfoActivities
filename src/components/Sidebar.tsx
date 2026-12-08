import { BriefcaseBusiness, FileSpreadsheet, FolderKanban, Settings, ShieldCheck, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';

export function Sidebar() {
  const { user } = useAppContext();

  if (!user) return null;

  const links = [
    { to: '/', label: 'Inicio', icon: FolderKanban },
    { to: '/participants', label: 'Participantes', icon: Users },
    { to: '/activities', label: 'Actividades', icon: BriefcaseBusiness },
    { to: '/import-export', label: 'Importar / Exportar', icon: FileSpreadsheet },
  ];

  if (user.role === 'admin') {
    links.splice(1, 0, { to: '/config', label: 'Configuración', icon: Settings });
    links.splice(2, 0, { to: '/accounts', label: 'Cuentas', icon: ShieldCheck });
  }

  return (
    <aside className="sidebar">
      <div className="brand-block">
        <div className="brand-mark">IA</div>
        <div>
          <strong>InfoActivities</strong>
          <small>{user.role === 'admin' ? 'Administración' : user.role === 'volunteer' ? 'Voluntariado' : 'Invitado'}</small>
        </div>
      </div>

      <nav className="nav-menu">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <Icon size={18} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
