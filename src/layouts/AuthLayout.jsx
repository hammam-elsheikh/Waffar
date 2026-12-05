import { Outlet } from 'react-router-dom';
import Logo from '../components/common/Logo.jsx';

/** Split screen: brand panel (inline-start) + page content (Login/Register). */
export default function AuthLayout() {
  return (
    <div className="auth-shell">
      <aside className="auth-brand">
        <svg className="auth-brand__art" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
          <path className="auth-brand__leaf" d="M60 330C40 170 150 50 350 50c0 210-110 320-270 300-9-1-17-6-20-20z" />
          <path className="auth-brand__stem" d="M20 392 170 232" />
        </svg>

        <Logo tone="light" className="auth-brand__logo" />

        <div className="auth-brand__copy">
          <h2>أمين مخزن مطعمك، بيحافظ على فلوسك وبيقلّل الهدر</h2>
          <p>وَفِّر = وفّر فلوسك وخاماتك. الورقة نمو، والساق الليموني هو الوفر اللي بيبان.</p>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
