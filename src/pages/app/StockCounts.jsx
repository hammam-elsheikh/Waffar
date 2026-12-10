import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, Plus, Scale } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { approveCount, getCounts, submitCount } from '../../services/countService.js';
import { COUNT_STATUS_META, timeAgo } from '../../utils/dashboard.js';
import { ACTIONS, can, MODULES } from '../../utils/permissions.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import Button from '../../components/common/Button.jsx';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

function formatDiff(value, unit) {
  const sign = value > 0 ? '+' : '';
  return `${sign}${Number(value).toLocaleString('ar-EG')} ${unit}`;
}

function diffTone(value) {
  if (value < 0) return 'neg';
  if (value > 0) return 'pos';
  return 'zero';
}

/**
 * Stock counts list (/stock-counts) with an inline detail view: per-item
 * rows (theoretical vs counted, difference, tolerance flag) and the
 * submit/approve actions for the role. Variance is in kg only — no money
 * anywhere on this page.
 */
export function StockCountsPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [counts, setCounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const canCreate = can(user?.role, MODULES.STOCK_COUNT, ACTIONS.CREATE);
  const canApprove = can(user?.role, MODULES.STOCK_COUNT, ACTIONS.APPROVE);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setCounts(await getCounts(activeBranchId, user?.role));
    } catch {
      setError('تعذّر تحميل الجرود. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    load().catch(() => {
      if (!cancelled) setError('تعذّر تحميل الجرود. جرّب تاني.');
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranchId]);

  const selected = useMemo(
    () => counts?.find((c) => c.id === selectedId) ?? null,
    [counts, selectedId],
  );

  const handleAction = async (count, action) => {
    setBusyId(count.id);
    setActionError(null);
    try {
      if (action === 'submit') await submitCount(count.id);
      else await approveCount(count.id);
      await load();
    } catch (err) {
      setActionError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !counts) return <p className="dash-loading">جارٍ تحميل الجرود…</p>;
  if (error || !counts) {
    return (
      <div className="alert alert--error" role="alert">
        {error ?? 'تعذّر تحميل الجرود.'}
      </div>
    );
  }

  const pendingCount = counts.filter((c) => c.status === 'pending_approval').length;

  return (
    <div className="dash">
      <div className="page-head">
        <h1>الجرد</h1>
        <p>
          جرد {branchName} — عدّ الفعلي وقارنه بالنظري؛ الفرق اللي يعدّي 3% بيتعلّم. الاعتماد هو اللي بيحرّك المخزون.
        </p>
      </div>

      <div className="stat-grid">
        <StatCard icon={ClipboardList} label="جرود مستنية اعتماد" value={pendingCount} sub={`${counts.length} جرد في ${branchName}`} tone="warning" />
        <StatCard icon={Scale} label="إجمالي الجرود" value={counts.length} sub={branchName} />
      </div>

      {canCreate && (
        <div className="page-actions">
          <Link to="/stock-count/new" className="btn btn--primary">
            <Plus size={20} aria-hidden /> بدء جرد
          </Link>
        </div>
      )}

      {actionError && (
        <div className="alert alert--error" role="alert">
          {actionError}
        </div>
      )}

      {selected && (
        <DashboardCard
          title={`جرد ${selected.number}`}
          action={<span className={`pill pill--${COUNT_STATUS_META[selected.status]?.tone ?? 'warning'}`}>{selected.statusLabel}</span>}
        >
          <p className="inv-card__meta">
            {selected.branchName} · {timeAgo(selected.createdAt)} · عمله {selected.createdBy}
            {selected.approvedBy && ` · اعتمده ${selected.approvedBy}`}
          </p>
          <p className="inv-card__meta">
            {selected.varianceFinal
              ? 'الفروقات دي نهائية — اتثبتت وقت الاعتماد.'
              : 'الفروقات دي معاينة من المخزون الحالي — هتتثبت بعد الاعتماد.'}
          </p>
          <ul className="list-rows">
            {selected.items.map((it) => (
              <li key={it.ingredientId} className="list-row">
                <span>
                  {it.ingredientName}
                  <span className="list-row__sub">
                    النظري {formatDiff(it.theoreticalQty, it.baseUnit)} · المعدود {formatDiff(it.countedQty, it.baseUnit)}
                  </span>
                </span>
                <span className="count-diff">
                  <strong className={`diff--${diffTone(it.difference)}`}>
                    {formatDiff(it.difference, it.baseUnit)}
                    {it.differencePct !== null && it.differencePct !== undefined ? ` (${it.differencePct}%)` : ''}
                  </strong>
                  {it.exceedsTolerance && <span className="pill pill--error">خارج الحد</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="inv-card__meta">
            الفرق الكلي <strong className={`diff--${diffTone(selected.totalDiff)}`}>{formatDiff(selected.totalDiff, 'كجم')}</strong>
          </p>
          <div className="card-actions">
            {selected.status === 'draft' && canCreate && (
              <Button loading={busyId === selected.id} onClick={() => handleAction(selected, 'submit')}>
                ابعت للاعتماد
              </Button>
            )}
            {selected.status === 'pending_approval' && canApprove && (
              <Button loading={busyId === selected.id} onClick={() => handleAction(selected, 'approve')}>
                <Check size={18} aria-hidden /> اعتماد الجرد
              </Button>
            )}
            <Button variant="outline" onClick={() => setSelectedId(null)}>
              إغلاق التفاصيل
            </Button>
          </div>
        </DashboardCard>
      )}

      {counts.length === 0 ? (
        <p className="card__empty">مفيش جرود لسه. ابدأ أول جرد من الزرار اللي فوق.</p>
      ) : (
        <div className="inv-grid">
          {counts.map((c) => (
            <DashboardCard
              key={c.id}
              title={`جرد ${c.number}`}
              action={<span className={`pill pill--${COUNT_STATUS_META[c.status]?.tone ?? 'warning'}`}>{c.statusLabel}</span>}
            >
              <p className="inv-card__meta">
                {c.branchName && activeBranchId === BRANCH_ALL ? `${c.branchName} · ` : ''}
                {timeAgo(c.createdAt)} · {c.itemsCount} أصناف
              </p>
              <p className="inv-card__meta">
                الفرق الكلي <strong className={`diff--${diffTone(c.totalDiff)}`}>{formatDiff(c.totalDiff, 'كجم')}</strong>
              </p>
              <div className="card-actions">
                <Button variant="outline" onClick={() => setSelectedId(c.id)}>
                  <Scale size={18} aria-hidden /> التفاصيل
                </Button>
              </div>
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
}
