import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Timer, Trash2, UtensilsCrossed } from 'lucide-react';
import { useBranch } from '../../context/BranchContext.jsx';
import { getKitchenDashboard } from '../../services/dashboardService.js';
import { BATCH_STATUS_META, dayGreeting } from '../../utils/dashboard.js';
import { useAuth } from '../../hooks/useAuth.js';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

export function KitchenDashboard() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getKitchenDashboard(activeBranchId)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setError('تعذّر تحميل اللوحة. جرّب تاني.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId]);

  if (loading) return <p className="dash-loading">جارٍ تحميل اللوحة…</p>;
  if (error || !data) {
    return (
      <div className="alert alert--error" role="alert">
        {error ?? 'تعذّر تحميل اللوحة.'}
      </div>
    );
  }

  return (
    <div className="dash">
      <div className="page-head">
        <h1>
          {dayGreeting()}، {user?.fullName?.split(' ')[0]}
        </h1>
        <p>مطبخ {branchName} — الهدر بتاع النهاردة والخامات اللي قربت تنتهي.</p>
      </div>

      <div className="quick-actions">
        <Link to="/waste/new" className="quick-action">
          <span className="quick-action__icon" aria-hidden>
            <Trash2 size={22} />
          </span>
          تسجيل هدر
        </Link>
      </div>

      <div className="stat-grid">
        <StatCard icon={Trash2} label="هدر النهاردة" value={data.todayWaste.length} sub={data.todayWaste.length === 1 ? 'سجل واحد' : 'سجلات'} tone="error" />
        <StatCard icon={UtensilsCrossed} label="أطباق في المنيو" value={data.menuItems.length} sub={branchName} />
        <StatCard icon={Timer} label="دفعات قرب تنتهي" value={data.expiringSoon.length} sub="خلال ٧ أيام — خطط التحضير عليها" tone="warning" />
      </div>

      <div className="dash-grid">
        <div className="dash-span-6">
          <DashboardCard title="هدر النهاردة">
            {data.todayWaste.length === 0 ? (
              <p className="card__empty">مفيش هدر مسجّل النهاردة — كمّل كده.</p>
            ) : (
              <ul className="list-rows">
                {data.todayWaste.map((r) => (
                  <li key={r.id} className="list-row">
                    <span>
                      {r.displayName ?? r.material.name} — {r.reasonLabel}
                      <span className="list-row__sub">سجّلها {r.recordedBy}</span>
                    </span>
                    <strong>
                      {r.qty} {r.material.baseUnit}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>

        <div className="dash-span-6">
          <DashboardCard title="خامات قربت تنتهي — استخدمها الأول">
            {data.expiringSoon.length === 0 ? (
              <p className="card__empty">مفيش دفعات قرب تنتهي خلال ٧ أيام.</p>
            ) : (
              <ul className="list-rows">
                {data.expiringSoon.map((b) => (
                  <li key={b.id} className="list-row">
                    <span>
                      {b.material.name}
                      <span className="list-row__sub">
                        {b.qtyRemaining} {b.material.baseUnit} · ينتهي خلال {b.daysLeft} {b.daysLeft === 1 ? 'يوم' : 'أيام'}
                      </span>
                    </span>
                    <span className={`pill pill--${BATCH_STATUS_META[b.status].tone}`}>{BATCH_STATUS_META[b.status].label}</span>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>

        <div className="dash-span-12">
          <DashboardCard title="المنيو">
            <ul className="menu-grid">
              {data.menuItems.map((dish) => (
                <li key={dish.id} className="menu-item">
                  <span className="menu-item__icon" aria-hidden>
                    <UtensilsCrossed size={20} />
                  </span>
                  <span className="menu-item__text">
                    <span className="menu-item__name">{dish.name}</span>
                    <span className="menu-item__cat">{dish.category}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="card__hint">دوس على أي طبق في صفحة المنيو عشان تشوف مكوناته.</p>
          </DashboardCard>
        </div>
      </div>
    </div>
  );
}
