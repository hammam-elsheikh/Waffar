import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, ClipboardCheck, ClipboardList, Package, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getManagerDashboard } from '../../services/dashboardService.js';
import { BATCH_STATUS_META, dayGreeting, formatEGP } from '../../utils/dashboard.js';
import { getQuickActions } from '../../utils/navigation.js';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

export function ManagerDashboard() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getManagerDashboard(activeBranchId)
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

  const { expiring, receipts, counts, lowStock } = data.neededToday;
  const quickActions = user ? getQuickActions(user.role) : [];

  return (
    <div className="dash">
      <div className="page-head">
        <h1>
          {dayGreeting()}، {user?.fullName?.split(' ')[0]}
        </h1>
        <p>
          {branchName} — دي الحاجات اللي محتاجة منك النهاردة.
        </p>
      </div>

      <div className="quick-actions">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link key={action.id} to={action.to} className="quick-action">
              <span className="quick-action__icon" aria-hidden>
                <Icon size={22} />
              </span>
              {action.label}
            </Link>
          );
        })}
      </div>

      <div className="stat-grid">
        <StatCard icon={Boxes} label="قيمة المخزون" value={formatEGP(data.inventoryValue)} sub={branchName} />
        <StatCard icon={Trash2} label="الهدر هذا الشهر" value={formatEGP(data.wasteCost)} sub="كل الأسباب" tone="error" />
        <StatCard icon={ClipboardCheck} label="جرد مستني اعتماد" value={counts.length} sub={counts.length > 0 ? `أحدثهم ${counts[0].number}` : 'مفيش جرد معلّق'} />
        <StatCard icon={Package} label="استلامات منتظرة" value={receipts.length} sub={receipts.length > 0 ? `أقربهم ${receipts[0].number}` : 'مفيش طلبات معلّقة'} />
      </div>

      <div className="dash-grid">
        <div className="dash-span-6">
          <DashboardCard title="دفعات قرب تنتهي">
            {expiring.length === 0 ? (
              <p className="card__empty">مفيش دفعات قرب تنتهي خلال ١٤ يوم.</p>
            ) : (
              <ul className="list-rows">
                {expiring.map((b) => (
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

        <div className="dash-span-6">
          <DashboardCard title="أصناف تحت الحد الأدنى">
            {lowStock.length === 0 ? (
              <p className="card__empty">كل الأصناف فوق الحد الأدنى.</p>
            ) : (
              <ul className="list-rows">
                {lowStock.map((m) => (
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

        <div className="dash-span-6">
          <DashboardCard title="استلامات منتظرة">
            {receipts.length === 0 ? (
              <p className="card__empty">مفيش طلبات شراء معلّقة.</p>
            ) : (
              <ul className="list-rows">
                {receipts.map((po) => (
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
          <DashboardCard title="جرد مستني اعتماد">
            {counts.length === 0 ? (
              <p className="card__empty">مفيش جرد معلّق.</p>
            ) : (
              <ul className="list-rows">
                {counts.map((c) => (
                  <li key={c.id} className="list-row">
                    <span>
                      جرد {c.number}
                      <span className="list-row__sub">
                        {c.itemsCount} أصناف · الفرق الكلي {c.totalDiffKg} كجم
                      </span>
                    </span>
                    <Link className="link" to="/stock-count/new">
                      مراجعة
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>

        <div className="dash-span-12">
          <DashboardCard title="آخر سجلات الهدر">
            {data.recentWaste.length === 0 ? (
              <p className="card__empty">مفيش هدر مسجّل.</p>
            ) : (
              <ul className="list-rows">
                {data.recentWaste.map((r) => (
                  <li key={r.id} className="list-row">
                    <span>
                      {r.material.name} — {r.reasonLabel}
                      <span className="list-row__sub">
                        {r.qty} {r.material.baseUnit} · سجّلها {r.recordedBy}
                      </span>
                    </span>
                    <strong>{formatEGP(r.qty * r.unitCost)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>
      </div>

      <p className="card__hint">
        <ClipboardList size={14} aria-hidden /> زراير «استلام» و«مراجعة» بتفتح صفحات المرحلة ٣ — لسه قيد التنفيذ.
      </p>
    </div>
  );
}
