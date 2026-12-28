import { Link, NavLink } from 'react-router-dom';
import Logo from '../common/Logo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { getNavItems } from '../../utils/navigation.js';

export function Sidebar() {
  const { user } = useAuth();
  if (!user) return null;
  const items = getNavItems(user.role);

  return (
    <aside className="sidebar" aria-label="القائمة الرئيسية">
      <Link to="/" className="sidebar__logo" aria-label="وَفِّر — الرئيسية">
        <Logo tone="light" />
      </Link>

      <nav className="sidebar__nav">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.id} to={item.to} end={item.id === 'home'} className="sidebar__link">
              <Icon size={20} aria-hidden />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}
