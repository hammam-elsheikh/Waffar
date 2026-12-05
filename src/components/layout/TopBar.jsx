import { useState } from 'react';
import { ChevronDown, LogOut, Search, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getRoleLabel } from '../../utils/roles.js';
import { BranchSelector } from './BranchSelector.jsx';
import { GlobalSearch } from './GlobalSearch.jsx';
import { NotificationBell } from './NotificationBell.jsx';

export function TopBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="topbar">
      <button type="button" className="topbar__search" onClick={() => setSearchOpen(true)} aria-label="بحث شامل">
        <Search size={18} aria-hidden />
        <span>ابحث عن خامة أو مورد أو طبق…</span>
      </button>

      <div className="topbar__spacer" />

      <BranchSelector />
      <NotificationBell />

      {user && (
        <div className="topbar__user">
          <button type="button" className="topbar__user-btn" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            <span className="topbar__avatar" aria-hidden>
              <User size={18} />
            </span>
            <span className="topbar__user-text">
              <span className="topbar__user-name">{user.fullName}</span>
              <span className="topbar__user-role">{getRoleLabel(user.role)}</span>
            </span>
            <ChevronDown size={16} aria-hidden />
          </button>
          {menuOpen && (
            <>
              <button type="button" className="notif__backdrop" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)} />
              <div className="topbar__menu">
                <Link to="/profile" onClick={() => setMenuOpen(false)}>
                  <User size={16} aria-hidden />
                  الملف الشخصي
                </Link>
                <button type="button" onClick={handleLogout}>
                  <LogOut size={16} aria-hidden />
                  تسجيل الخروج
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
