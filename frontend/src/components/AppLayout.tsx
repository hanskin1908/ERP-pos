import { useMemo } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

import kmcoreLogo from '../assets/kmcore.png';
import { useAuth } from '../context/AuthContext';

const baseLinks = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/inventory', label: 'Inventario' },
  { to: '/sales', label: 'Ventas' },
  { to: '/procurement', label: 'Compras' },
  { to: '/billing', label: 'Facturaci��n' },
  { to: '/finance', label: 'Finanzas' },
  { to: '/crm', label: 'CRM' }
];

const AppLayout = () => {
  const { user, logout, hasPermission } = useAuth();

  const links = useMemo(() => {
    const items = [...baseLinks];
    if (hasPermission('rbac.manage')) {
      items.push({ to: '/admin/roles', label: 'Seguridad' });
    }
    return items;
  }, [hasPermission]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar__header">
          <img src={kmcoreLogo} alt="KmCore" className="sidebar__logo" />
          {user ? <span className="sidebar__role">{user.role}</span> : null}
        </div>
        <nav className="sidebar__nav">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                isActive ? 'sidebar__link sidebar__link--active' : 'sidebar__link'
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <button type="button" className="sidebar__logout" onClick={logout}>
          Cerrar sesi��n
        </button>
      </aside>
      <main className="content">
        <header className="content__header">
          <div className="content__header-brand">
            <img src={kmcoreLogo} alt="KmCore" className="topbar-logo" />
            <div>
              <h2 className="content__title">Hola {user?.name ?? 'Equipo'}</h2>
              <p className="content__subtitle">Gestiona tu operaci��n desde un solo lugar.</p>
            </div>
          </div>
          {user ? (
            <div className="content__user">
              <span className="content__user-name">{user.name}</span>
              <span className="content__user-role">{user.role}</span>
            </div>
          ) : null}
        </header>
        <section className="content__body">
          <Outlet />
        </section>
      </main>
    </div>
  );
};

export default AppLayout;
