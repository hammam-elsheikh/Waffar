import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getQuickActions } from '../../utils/navigation.js';

export function QuickActionsSheet({ open, onClose }) {
  const { user } = useAuth();
  if (!open || !user) return null;
  const actions = getQuickActions(user.role);

  return (
    <div className="sheet-wrap" role="dialog" aria-label="عايز تعمل إيه؟">
      <button type="button" className="sheet-backdrop" aria-label="إغلاق" onClick={onClose} />
      <div className="sheet">
        <div className="sheet__handle" aria-hidden />
        <h2 className="sheet__title">عايز تعمل إيه؟</h2>
        {actions.length === 0 ? (
          <p className="sheet__empty">دورك الحالي مفيهوش إجراءات سريعة.</p>
        ) : (
          <ul className="sheet__list">
            {actions.map((action) => {
              const Icon = action.icon;
              return (
                <li key={action.id}>
                  <Link to={action.to} onClick={onClose}>
                    <span className="sheet__action-icon" aria-hidden>
                      <Icon size={22} />
                    </span>
                    <span className="sheet__action-text">
                      <span className="sheet__action-label">{action.label}</span>
                      <span className="sheet__action-hint">{action.hint}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className="btn btn--outline btn--block sheet__cancel" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </div>
  );
}
