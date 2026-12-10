import { useEffect, useState } from 'react';
import { AlertTriangle, Boxes, ClipboardCheck, Lightbulb, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getOwnerDashboard } from '../../services/dashboardService.js';
import { dayGreeting, formatEGP } from '../../utils/dashboard.js';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import { WasteByReason } from '../../components/dashboard/WasteByReason.jsx';
import { BranchComparison } from '../../components/dashboard/BranchComparison.jsx';

export function OwnerDashboard() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getOwnerDashboard(activeBranchId)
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
        <p>نظرة شاملة على {branchName} — المخزون والهدر والفروع.</p>
      </div>

      <div className="stat-grid">
        <StatCard icon={Boxes} label="قيمة المخزون" value={formatEGP(data.inventoryValue)} sub={branchName} />
        <StatCard icon={Trash2} label="الهدر هذا الشهر" value={formatEGP(data.wasteCost)} sub={`${data.wasteRecords} سجل هدر`} tone="error" />
        <StatCard icon={AlertTriangle} label="هدر جسيم مستني مراجعة" value={data.pendingReviews} sub="بقيمة فوق حد المراجعة" tone="warning" />
        <StatCard icon={ClipboardCheck} label="جرد مستني اعتماد" value={data.pendingCounts} sub="من مديري الفروع" />
      </div>

      <div className="dash-grid">
        <div className="dash-span-7">
          <DashboardCard title="الهدر حسب السبب — هذا الشهر">
            <WasteByReason data={data.wasteByReason} total={data.wasteCost} />
          </DashboardCard>
        </div>
        <div className="dash-span-5">
          <DashboardCard title="أعلى ٥ خامات في الهدر">
            {data.topWasted.length === 0 ? (
              <p className="card__empty">مفيش هدر مسجّل.</p>
            ) : (
              <ul className="list-rows">
                {data.topWasted.map((row) => (
                  <li key={row.material.id} className="list-row">
                    <span>
                      {row.material.name}
                      <span className="list-row__sub">{row.material.category}</span>
                    </span>
                    <strong>{formatEGP(row.cost)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </DashboardCard>
        </div>
        <div className="dash-span-12">
          <DashboardCard title="مقارنة الفروع">
            <BranchComparison rows={data.branchComparison} />
          </DashboardCard>
        </div>
        <div className="dash-span-12">
          <DashboardCard title="أبرز الملاحظات">
            <ul className="insight-list">
              {data.insights.map((insight) => (
                <li key={insight.id} className={`insight insight--${insight.severity}`}>
                  <Lightbulb size={18} aria-hidden />
                  <span>
                    <strong>{insight.title}</strong>
                    <span className="insight__body">{insight.body}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="card__hint">ملاحظات محسوبة من بياناتك الحقيقية — قواعد بسيطة على أرقام آخر ٣٠ يوم، مش ذكاء اصطناعي.</p>
          </DashboardCard>
        </div>
      </div>
    </div>
  );
}
