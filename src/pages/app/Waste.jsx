import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, Clock, Plus, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getWaste, getWasteReasons, approveWaste, rejectWaste, groupWasteRows } from '../../services/wasteService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { formatEGP, timeAgo, WASTE_STATUS_META } from '../../utils/dashboard.js';
import { ACTIONS, can, canSeeFinancials, MODULES } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

const STATUS_FILTERS = Object.freeze({
  ALL: 'all',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
});

const STATUS_LABELS = {
  [STATUS_FILTERS.ALL]: 'الكل',
  [STATUS_FILTERS.PENDING]: 'مستني مراجعة',
  [STATUS_FILTERS.APPROVED]: 'معتمد',
  [STATUS_FILTERS.REJECTED]: 'مرفوض',
};

function formatQty(qty, unit) {
  return `${Number(qty).toLocaleString('ar-EG')} ${unit}`;
}

export function WastePage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [reasons, setReasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(STATUS_FILTERS.ALL);
  const [reasonFilter, setReasonFilter] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const showMoney = canSeeFinancials(user?.role);
  const canLog = can(user?.role, MODULES.WASTE_LOG, ACTIONS.CREATE);
  const canReview = can(user?.role, MODULES.WASTE_REVIEW, ACTIONS.APPROVE);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      // One unfiltered call serves both the list and the stat cards; the
      // status and reason filters apply client-side (see `visible` below).
      const [waste, reasonList] = await Promise.all([
        getWaste({ branchId: activeBranchId }, user?.role),
        getWasteReasons(),
      ]);
      setData(waste);
      setSummary(waste);
      setReasons(reasonList);
    } catch {
      setError('تعذّر تحميل سجل الهدر. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    load().catch(() => {
      if (!cancelled) setError('تعذّر تحميل سجل الهدر. جرّب تاني.');
    });
    return () => {
      cancelled = true;
    };
    // Reload when the branch changes; the status/reason filters are client-side now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranchId]);

  // Dish-waste lines collapse into one row per group ("N × dish"); the
  // stat cards count events, not recipe lines. Status, reason, and search
  // filter client-side as the user types (the API has no name search).
  const grouped = useMemo(() => {
    if (!data) return [];
    return groupWasteRows(data.records);
  }, [data]);
  const groupedSummary = useMemo(() => {
    if (!summary) return [];
    return groupWasteRows(summary.records);
  }, [summary]);

  const visible = useMemo(() => {
    const q = query.trim();
    return grouped.filter((r) => {
      if (statusFilter !== STATUS_FILTERS.ALL && r.status !== statusFilter) return false;
      if (reasonFilter && r.reasonId !== reasonFilter) return false;
      if (q && !(r.ingredientName.includes(q) || (r.displayName ?? '').includes(q))) return false;
      return true;
    });
  }, [grouped, query, statusFilter, reasonFilter]);

  const handleReview = async (record, action) => {
    // A dish row reviews its whole group from any one line.
    const reviewId = record.firstLineId ?? record.id;
    setBusyId(reviewId);
    setActionError(null);
    try {
      if (action === 'approve') await approveWaste(reviewId, null, user?.role);
      else await rejectWaste(reviewId, null, user?.role);
      await load();
    } catch (err) {
      setActionError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) return <p className="dash-loading">جارٍ تحميل سجل الهدر…</p>;
  if (error || !data || !summary) {
    return (
      <div className="alert alert--error" role="alert">
        {error ?? 'تعذّر تحميل سجل الهدر.'}
      </div>
    );
  }

  const pendingCount = groupedSummary.filter((r) => r.status === 'pending').length;

  return (
    <div className="dash">
      <div className="page-head">
        <h1>الهدر والتقارير</h1>
        <p>سجل هدر {branchName} — الكمية بتتخصم من المخزون أول ما السجل يعتمد.</p>
      </div>

      <div className="stat-grid">
        {showMoney && (
          <StatCard icon={Trash2} label="قيمة الهدر" value={formatEGP(summary.totalValue ?? 0)} sub={`${groupedSummary.length} سجل`} tone="error" />
        )}
        <StatCard icon={Clock} label="مستني مراجعة" value={pendingCount} sub="هدر فوق 500 ج" tone="warning" />
        <StatCard icon={ClipboardList} label="عدد السجلات" value={groupedSummary.length} sub={branchName} />
      </div>

      {canLog && (
        <div className="page-actions">
          <Link to="/waste/new" className="btn btn--primary">
            <Plus size={20} aria-hidden /> تسجيل هدر
          </Link>
        </div>
      )}

      {actionError && (
        <div className="alert alert--error" role="alert">
          {actionError}
        </div>
      )}

      <div className="inv-toolbar">
        <TextField
          id="waste-search"
          label="ابحث عن خامة أو طبق"
          icon={Search}
          placeholder="مثال: دجاج"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <SelectField
          id="waste-reason"
          label="السبب"
          placeholder="كل الأسباب"
          options={reasons.map((r) => ({ value: r.id, label: r.label }))}
          value={reasonFilter}
          onChange={(e) => setReasonFilter(e.target.value)}
        />
        <div className="inv-filters" role="group" aria-label="تصفية السجلات">
          {Object.values(STATUS_FILTERS).map((f) => (
            <button
              key={f}
              type="button"
              className={`filter-chip ${statusFilter === f ? 'filter-chip--active' : ''}`}
              aria-pressed={statusFilter === f}
              onClick={() => setStatusFilter(f)}
            >
              {STATUS_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="card__empty">مفيش سجلات هدر مطابقة للبحث أو التصفية.</p>
      ) : (
        <div className="inv-grid">
          {visible.map((r) => (
            <DashboardCard
              key={r.id}
              title={r.displayName ?? r.ingredientName}
              action={<span className={`pill pill--${WASTE_STATUS_META[r.status]?.tone ?? 'warning'}`}>{r.statusLabel}</span>}
            >
              <p className="inv-card__meta">
                {formatQty(r.qty, r.baseUnit)} · {r.reasonLabel}
                {showMoney && r.grossValue !== undefined && (
                  <>
                    {' · '}القيمة <strong>{formatEGP(r.grossValue)}</strong>
                  </>
                )}
              </p>
              {r.isDish && r.lines?.length > 0 && (
                <p className="inv-card__meta">
                  {r.lines.map((l) => `${l.ingredientName} ${formatQty(l.qty, l.baseUnit)}`).join(' · ')}
                </p>
              )}
              <p className="inv-card__meta">
                سجّلها {r.recordedBy} · {timeAgo(r.createdAt)}
                {data && r.branchName && activeBranchId === BRANCH_ALL && ` · ${r.branchName}`}
              </p>
              {r.reviewedBy && (
                <p className="inv-card__meta">
                  راجعها {r.reviewedBy}
                  {r.reviewNotes ? ` — ${r.reviewNotes}` : ''}
                </p>
              )}
              {r.notes && <p className="inv-card__meta">ملاحظات: {r.notes}</p>}
              {canReview && r.status === 'pending' && (
                <div className="card-actions">
                  <Button
                    variant="primary"
                    loading={busyId === (r.firstLineId ?? r.id)}
                    onClick={() => handleReview(r, 'approve')}
                  >
                    <Check size={18} aria-hidden /> اعتماد
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busyId === (r.firstLineId ?? r.id)}
                    onClick={() => handleReview(r, 'reject')}
                  >
                    <X size={18} aria-hidden /> رفض
                  </Button>
                </div>
              )}
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
}
