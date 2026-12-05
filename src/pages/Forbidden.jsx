import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import Logo from '../components/common/Logo.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { getHomePath } from '../utils/roles.js';
import { getRoleLabel } from '../utils/roles.js';

/** 403 — signed in, but this role may not open the requested page. */
export default function Forbidden() {
  const { user } = useAuth();

  return (
    <main className="session-page">
      <section className="session-card">
        <Logo tone="dark" />
        <p className="forbidden-icon" aria-hidden="true">
          <ShieldAlert size={40} />
        </p>
        <h1>معندكش صلاحية للصفحة دي</h1>
        <p className="field__hint">
          {user
            ? `دورك الحالي (${getRoleLabel(user.role)}) مش مسموح له يفتح الصفحة دي. لو شايف إن ده غلط، كلّم إدارة النظام.`
            : 'سجّل دخولك بحساب عنده الصلاحية المناسبة.'}
        </p>
        <Link className="btn btn--primary btn--block" to={user ? getHomePath(user.role) : '/login'}>
          {user ? 'الرجوع للوحة الرئيسية' : 'تسجيل الدخول'}
        </Link>
      </section>
    </main>
  );
}
