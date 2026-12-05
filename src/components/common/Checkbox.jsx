import { Check } from 'lucide-react';
import FieldError from './FieldError.jsx';

export default function Checkbox({ id, name, children, error, ...rest }) {
  const errorId = `${id}-error`;
  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      <label className="checkbox" htmlFor={id}>
        <input
          id={id}
          name={name}
          type="checkbox"
          className="checkbox__input"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          {...rest}
        />
        <span className="checkbox__box" aria-hidden="true">
          <Check size={16} strokeWidth={3} />
        </span>
        <span className="checkbox__text">{children}</span>
      </label>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
