import { LogOut, User } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import Logo from '../common/Logo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { getNavItems } from '../../utils/navigation.js';
import { getRoleLabel } from '../../utils/roles.js';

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
        <Link to="/profile" className="sidebar__user">
          <span className="sidebar__avatar" aria-hidden>
            <User size={20} />
          </span>
          <span className="sidebar__user-text">
            <span className="sidebar__user-name">{user.fullName}</span>
            <span className="sidebar__user-role">{getRoleLabel(user.role)}</span>
          </span>
        </Link>
        <button type="button" className="sidebar__logout" onClick={handleLogout}>
          <LogOut size={18} aria-hidden />
          تسجيل الخروج
        </button>
      </div>
    </aside>
  );
}
