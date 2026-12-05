export default function AuthHeader({ title, subtitle }) {
  return (
    <header className="auth-header">
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}
