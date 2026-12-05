import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Package, PackageCheck, Timer } from 'lucide-react';
import { useBranch } from '../../context/BranchContext.jsx';
import { getKeeperDashboard } from '../../services/dashboardService.js';
import { BATCH_STATUS_META, dayGreeting, formatEGP } from '../../utils/dashboard.js';
import { useAuth } from '../../hooks/useAuth.js';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

export function KeeperDashboard() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getKeeperDashboard(activeBranchId)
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
        <p>مخزن {branchName} — الاستلامات والأصناف والدفعات.</p>
      </div>

      <div className="stat-grid">
        <StatCard icon={Boxes} label="قيمة المخزون" value={formatEGP(data.inventoryValue)} sub={`${data.materialsCount} صنف · ${data.batchesCount} دفعة`} />
        <StatCard icon={Package} label="استلامات منتظرة" value={data.pendingReceipts.length} sub="طلبات شراء لسه موصلتش" />
        <StatCard icon={Timer} label="دفعات قرب تنتهي" value={data.expiring.length} sub="خلال ١٤ يوم" tone="warning" />
        <StatCard icon={PackageCheck} label="أصناف تحت الحد الأدنى" value={data.lowStock.length} sub="محتاجة طلب شراء" tone="error" />
      </div>

      <div className="dash-grid">
        <div className="dash-span-6">
          <DashboardCard title="استلامات منتظرة">
            {data.pendingReceipts.length === 0 ? (
              <p className="card__empty">مفيش طلبات شراء معلّقة.</p>
            ) : (
              <ul className="list-rows">
                {data.pendingReceipts.map((po) => (
                  <li key={po.id} className="list-row">
                    <span>
                      {po.number} — {po.supplier.name}
                      <span className="list-row__sub">
                        {po.items.length} {po.items.length === 1 ? 'صنف' : 'أصناف'} · {po.status === 'sent' ? 'تم الإرسال للمورد' : 'تم استلام جزء منه'}
                      </span>
                    </span>
                    <Link className="link" to="/receiving">
                      استلام
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>

        <div className="dash-span-6">
          <DashboardCard title="أصناف تحت الحد الأدنى">
            {data.lowStock.length === 0 ? (
              <p className="card__empty">كل الأصناف فوق الحد الأدنى.</p>
            ) : (
              <ul className="list-rows">
                {data.lowStock.map((m) => (
                  <li key={m.id} className="list-row">
                    <span>
                      {m.name}
                      <span className="list-row__sub">الحد الأدنى {m.parLevel} {m.baseUnit}</span>
                    </span>
                    <span className="pill pill--error">
                      المتاح {m.stock} {m.baseUnit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>

        <div className="dash-span-12">
          <DashboardCard title="دفعات قرب تنتهي (FEFO — الأقرب انتهاءً يُستخدم أولاً)">
            {data.expiring.length === 0 ? (
              <p className="card__empty">مفيش دفعات قرب تنتهي خلال ١٤ يوم.</p>
            ) : (
              <ul className="list-rows">
                {data.expiring.map((b) => (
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
      </div>
    </div>
  );
}
