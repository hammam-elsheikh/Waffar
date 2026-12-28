import { LogOut } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import Logo from '../common/Logo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { getNavItems } from '../../utils/navigation.js';

export function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const items = getNavItems(user.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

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

      <div className="sidebar__footer">
        <button type="button" className="sidebar__logout" onClick={handleLogout}>
          <LogOut size={18} aria-hidden />
          تسجيل الخروج
        </button>
      </div>
    </aside>
  );
}
