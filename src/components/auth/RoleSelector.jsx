import { Building2, ChefHat, Warehouse } from 'lucide-react';
import { PUBLIC_REGISTRATION_ROLES, ROLE_META, ROLES } from '../../utils/roles.js';
import FieldError from '../common/FieldError.jsx';

const ROLE_ICONS = {
  [ROLES.BRANCH_MANAGER]: Building2,
  [ROLES.STORE_KEEPER]: Warehouse,
  [ROLES.KITCHEN_STAFF]: ChefHat,
};

/** Radio-card group. Lists only roles allowed in public registration. */
export default function RoleSelector({ value, onChange, onBlur, error }) {
  const errorId = 'role-error';
  return (
    <fieldset className={`role-selector ${error ? 'field--error' : ''}`} aria-describedby={error ? errorId : undefined}>
      <legend className="field__label">دورك في الفرع</legend>
      <div className="role-grid">
        {PUBLIC_REGISTRATION_ROLES.map((role) => {
          const Icon = ROLE_ICONS[role];
          const meta = ROLE_META[role];
          return (
            <label key={role} className="role-card">
              <input
                type="radio"
                name="role"
                value={role}
                checked={value === role}
                onChange={onChange}
                onBlur={onBlur}
                className="role-card__input"
                aria-invalid={error ? 'true' : undefined}
              />
              <span className="role-card__body">
                <span className="role-card__head">
                  <span className="role-card__icon" aria-hidden="true">
                    {Icon && <Icon size={20} />}
                  </span>
                  <span className="role-card__title">{meta.labelAr}</span>
                </span>
                <span className="role-card__desc">{meta.description}</span>
              </span>
            </label>
          );
        })}
      </div>
      <FieldError id={errorId}>{error}</FieldError>
    </fieldset>
  );
}
