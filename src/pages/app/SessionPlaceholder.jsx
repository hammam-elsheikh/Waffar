import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Button from '../../components/common/Button.jsx';
import Logo from '../../components/common/Logo.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { getRoleLabel } from '../../utils/roles.js';

/**
 * TEMPORARY. Not a dashboard — it only proves the session works, shows who is
 * signed in and exercises logout. Remove when the real layout/dashboards land.
 */
export default function SessionPlaceholder() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const onLogout = async () => {
    setBusy(true);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <main className="session-page">
      <section className="session-card">
        <Logo tone="dark" />
        <h1>تم تسجيل الدخول</h1>
        <dl>
          <div>
            <dt>الاسم</dt>
            <dd>{user.fullName}</dd>
          </div>
          <div>
            <dt>الدور</dt>
            <dd>{getRoleLabel(user.role)}</dd>
          </div>
          <div>
            <dt>الفرع</dt>
            <dd>{user.branchName ?? 'كل الفروع'}</dd>
          </div>
        </dl>
        <p className="field__hint">صفحة مؤقتة لحد ما نبني لوحات التحكم.</p>
        <Link className="btn btn--primary btn--block" to="/profile">
          ملفي الشخصي
        </Link>
        <Button variant="outline" block loading={busy} onClick={onLogout}>
          <LogOut size={18} aria-hidden="true" /> تسجيل الخروج
        </Button>
      </section>
    </main>
  );
}
