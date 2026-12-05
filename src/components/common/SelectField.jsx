import { ChevronDown } from 'lucide-react';
import FieldError from './FieldError.jsx';

export default function SelectField({
  id,
  name,
  label,
  icon: Icon,
  options,
  placeholder,
  error,
  hint,
  className = '',
  ...rest
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className={`field__control ${Icon ? 'has-icon' : ''}`}>
        {Icon && (
          <span className="field__icon" aria-hidden="true">
            <Icon size={20} />
          </span>
        )}
        <select
          id={id}
          name={name}
          className="field__input field__select"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...rest}
        >
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="field__chevron" aria-hidden="true">
          <ChevronDown size={20} />
        </span>
      </div>
      {hint && !error && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
