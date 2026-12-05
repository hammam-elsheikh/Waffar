import { Link } from 'react-router-dom';
import Logo from '../components/common/Logo.jsx';

export default function NotFound() {
  return (
    <main className="session-page">
      <section className="session-card">
        <Logo tone="dark" />
        <h1>الصفحة دي مش موجودة</h1>
        <p className="field__hint">يمكن الرابط اتغيّر أو فيه خطأ في العنوان.</p>
        <Link className="btn btn--primary btn--block" to="/login">
          الرجوع للرئيسية
        </Link>
      </section>
    </main>
  );
}
