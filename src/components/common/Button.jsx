import { LoaderCircle } from 'lucide-react';

export default function Button({
  variant = 'primary',
  type = 'button',
  loading = false,
  block = false,
  disabled = false,
  children,
  className = '',
  ...rest
}) {
  const classes = ['btn', `btn--${variant}`, block && 'btn--block', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <LoaderCircle className="spinner" size={20} aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
