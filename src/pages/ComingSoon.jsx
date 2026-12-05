import { Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { getHomePath } from '../utils/roles.js';

/**
 * Placeholder for a page that belongs to a later phase. The route exists so
 * sidebar / quick-action links never dead-end; the real page replaces this
 * component when its phase lands.
 */
export function ComingSoon({ title, phase, description }) {
  const { user } = useAuth();
  return (
    <div className="coming-soon">
      <span className="coming-soon__icon" aria-hidden>
        <Construction size={32} />
      </span>
      <h1>{title}</h1>
      <p>
        الصفحة دي جزء من <strong>المرحلة {phase}</strong> ولسه قيد التنفيذ.
      </p>
      {description && <p className="coming-soon__desc">{description}</p>}
      <Link to={user ? getHomePath(user.role) : '/login'} className="btn btn--primary">
        الرجوع للوحة الرئيسية
      </Link>
    </div>
  );
}
