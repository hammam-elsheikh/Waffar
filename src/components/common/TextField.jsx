import FieldError from './FieldError.jsx';

/** Labelled input with optional start icon, end adornment, hint and error. */
export default function TextField({
  id,
  name,
  label,
  icon: Icon,
  endAdornment,
  error,
  hint,
  ltr = false,
  type = 'text',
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
        <input
          id={id}
          name={name}
          type={type}
          className={`field__input ${ltr ? 'field__input--ltr' : ''}`}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...rest}
        />
        {endAdornment}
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
