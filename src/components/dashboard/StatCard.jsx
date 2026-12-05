export function StatCard({ icon: Icon, label, value, sub, tone = 'default' }) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      <span className="stat-card__icon" aria-hidden>
        <Icon size={22} />
      </span>
      <span className="stat-card__label">{label}</span>
      <strong className="stat-card__value">{value}</strong>
      {sub && <span className="stat-card__sub">{sub}</span>}
    </div>
  );
}
