import { CircleAlert } from 'lucide-react';

export default function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p id={id} className="field__error">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
