import { useState } from 'react';
import { LogOut, MoreHorizontal, Plus, User } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getBottomNavItems, getNavItems } from '../../utils/navigation.js';
import { getRoleLabel } from '../../utils/roles.js';

export function BottomNav({ onQuickAction }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  if (!user) return null;
  const items = getBottomNavItems(user.role);
  const allItems = getNavItems(user.role);
  const extraItems = allItems.filter((item) => !items.some((b) => b.id === item.id));

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderLink = (item) => {
    const Icon = item.icon;
    return (
      <NavLink key={item.id} to={item.to} end={item.id === 'home'} className="bottom-nav__link">
        <Icon size={20} aria-hidden />
        <span>{item.label}</span>
      </NavLink>
    );
  };

  return (
    <>
      <nav className="bottom-nav" aria-label="القائمة السفلية">
        {items.slice(0, 2).map(renderLink)}
        <button type="button" className="bottom-nav__fab" aria-label="إجراء سريع" onClick={onQuickAction}>
          <Plus size={26} aria-hidden />
        </button>
        {items.slice(2).map(renderLink)}
        <button type="button" className="bottom-nav__link bottom-nav__more" aria-label="المزيد" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
          <MoreHorizontal size={20} aria-hidden />
          <span>المزيد</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="sheet-wrap" role="dialog" aria-label="المزيد">
          <button type="button" className="sheet-backdrop" aria-label="إغلاق" onClick={() => setMoreOpen(false)} />
          <div className="sheet">
            <div className="sheet__handle" aria-hidden />
            <p className="sheet__user">
              {user.fullName} · {getRoleLabel(user.role)}
            </p>
            <ul className="sheet__list">
              {extraItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <Link to={item.to} onClick={() => setMoreOpen(false)}>
                      <Icon size={20} aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link to="/profile" onClick={() => setMoreOpen(false)}>
                  <User size={20} aria-hidden />
                  الملف الشخصي
                </Link>
              </li>
              <li>
                <button type="button" onClick={handleLogout}>
                  <LogOut size={20} aria-hidden />
                  تسجيل الخروج
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
