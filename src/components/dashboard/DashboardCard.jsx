export function DashboardCard({ title, action, children }) {
  return (
    <section className="card dash-card">
      <div className="dash-card__head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
