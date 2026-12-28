import { useEffect, useMemo, useState } from 'react';
import { Boxes, LayoutGrid, Package, Search, Table2, Timer } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getInventory } from '../../services/inventoryService.js';
import { BATCH_STATUS_META, formatEGP } from '../../utils/dashboard.js';
import { canSeeFinancials } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

const FILTERS = Object.freeze({
  ALL: 'all',
  BELOW_PAR: 'below_par',
  EXPIRING_SOON: 'expiring_soon',
});

const VIEWS = Object.freeze({
  CARDS: 'cards',
  TABLE: 'table',
});

const VIEW_STORAGE_KEY = 'waffer.inventory.view';

const FILTER_LABELS = {
  [FILTERS.ALL]: 'الكل',
  [FILTERS.BELOW_PAR]: 'تحت الحد الأدنى',
  [FILTERS.EXPIRING_SOON]: 'قرب ينتهي',
};

function formatExpiryDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
}

function batchExpiryText(batch) {
  if (batch.status === 'expired') return `انتهى ${formatExpiryDate(batch.expiryDate)}`;
  if (batch.daysLeft === 0) return 'ينتهي اليوم';
  if (batch.daysLeft === 1) return 'ينتهي بكرة';
  return `ينتهي خلال ${batch.daysLeft} أيام · ${formatExpiryDate(batch.expiryDate)}`;
}

export function InventoryPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(FILTERS.ALL);
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem(VIEW_STORAGE_KEY) === VIEWS.TABLE ? VIEWS.TABLE : VIEWS.CARDS;
    } catch {
      return VIEWS.CARDS;
    }
  });

  const changeView = (next) => {
    setView(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const showMoney = canSeeFinancials(user?.role);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getInventory(activeBranchId, user?.role)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) setError('تعذّر تحميل المخزون. جرّب تاني.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId, user?.role]);

  const visible = useMemo(() => {
    if (!data) return [];
    const q = query.trim();
    return data.materials.filter((m) => {
      if (q && !m.name.includes(q) && !m.category.includes(q)) return false;
      if (filter === FILTERS.BELOW_PAR && !m.belowPar) return false;
      if (filter === FILTERS.EXPIRING_SOON && !m.expiringSoon) return false;
      return true;
    });
  }, [data, query, filter]);

  if (loading) return <p className="dash-loading">جارٍ تحميل المخزون…</p>;
  if (error || !data) {
    return (
      <div className="alert alert--error" role="alert">
        {error ?? 'تعذّر تحميل المخزون.'}
      </div>
    );
  }

  return (
    <div className="dash">
      <div className="page-head">
        <h1>المخزون</h1>
        <p>مخزن {branchName} — الخامات والدفعات (FEFO — الأقرب انتهاءً يُستخدم أولاً).</p>
      </div>

      <div className="stat-grid">
        {showMoney && (
          <StatCard icon={Boxes} label="قيمة المخزون" value={formatEGP(data.totalValue)} sub={`${data.materialsCount} صنف · ${data.batchesCount} دفعة`} />
        )}
        <StatCard icon={Package} label="أصناف تحت الحد الأدنى" value={data.belowParCount} sub="محتاجة طلب شراء" tone="error" />
        <StatCard icon={Timer} label="أصناف قرب تنتهي" value={data.expiringSoonCount} sub="دفعة تنتهي خلال ١٤ يوم" tone="warning" />
        <StatCard icon={Boxes} label="عدد الأصناف" value={data.materialsCount} sub={`${data.batchesCount} دفعة في المخزن`} />
      </div>

      <div className="inv-toolbar">
        <TextField
          id="inventory-search"
          label="ابحث عن خامة"
          icon={Search}
          placeholder="مثال: دجاج"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="inv-filters" role="group" aria-label="تصفية الخامات">
          {Object.values(FILTERS).map((f) => (
            <button
              key={f}
              type="button"
              className={`filter-chip ${filter === f ? 'filter-chip--active' : ''}`}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {FILTER_LABELS[f]}
            </button>
          ))}
        </div>
        <div className="inv-filters" role="group" aria-label="طريقة العرض">
          <button
            type="button"
            className={`filter-chip ${view === VIEWS.CARDS ? 'filter-chip--active' : ''}`}
            aria-pressed={view === VIEWS.CARDS}
            onClick={() => changeView(VIEWS.CARDS)}
          >
            <LayoutGrid size={16} aria-hidden /> كروت
          </button>
          <button
            type="button"
            className={`filter-chip ${view === VIEWS.TABLE ? 'filter-chip--active' : ''}`}
            aria-pressed={view === VIEWS.TABLE}
            onClick={() => changeView(VIEWS.TABLE)}
          >
            <Table2 size={16} aria-hidden /> جدول
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="card__empty">مفيش خامات مطابقة للبحث أو التصفية.</p>
      ) : view === VIEWS.TABLE ? (
        <DashboardCard title="الخامات">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>الخامة</th>
                  <th>التصنيف</th>
                  <th>المتاح</th>
                  <th>الحد الأدنى</th>
                  <th>الدفعات</th>
                  <th>أقرب انتهاء</th>
                  {showMoney && <th>القيمة</th>}
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => {
                  const nearest = m.batches.length
                    ? m.batches.reduce((a, b) => (b.daysLeft < a.daysLeft ? b : a))
                    : null;
                  return (
                    <tr key={m.id}>
                      <td><strong>{m.name}</strong></td>
                      <td>{m.category}</td>
                      <td>{m.stock} {m.baseUnit}</td>
                      <td>{m.parLevel} {m.baseUnit}</td>
                      <td>{m.batches.length}</td>
                      <td>{nearest ? batchExpiryText(nearest) : '—'}</td>
                      {showMoney && <td>{formatEGP(m.value)}</td>}
                      <td>
                        {m.belowPar ? (
                          <span className="pill pill--error">تحت الحد الأدنى</span>
                        ) : (
                          <span className="pill pill--ok">متاح</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      ) : (
        <div className="inv-grid">
          {visible.map((m) => (
            <DashboardCard
              key={m.id}
              title={m.name}
              action={
                m.belowPar ? (
                  <span className="pill pill--error">تحت الحد الأدنى</span>
                ) : (
                  <span className="pill pill--ok">متاح</span>
                )
              }
            >
              <p className="inv-card__meta">
                {m.category} · المتاح <strong>{m.stock} {m.baseUnit}</strong> · الحد الأدنى {m.parLevel} {m.baseUnit}
                {showMoney && (
                  <>
                    {' · '}القيمة <strong>{formatEGP(m.value)}</strong>
                  </>
                )}
              </p>
              <ul className="list-rows">
                {m.batches.map((b) => (
                  <li key={b.id} className="list-row">
                    <span>
                      {b.qtyRemaining} {m.baseUnit}
                      <span className="list-row__sub">
                        {batchExpiryText(b)}
                        {data.showBranchNames && ` · ${b.branchName}`}
                      </span>
                    </span>
                    <span className={`pill pill--${BATCH_STATUS_META[b.status].tone}`}>{BATCH_STATUS_META[b.status].label}</span>
                  </li>
                ))}
              </ul>
            </DashboardCard>
          ))}
        </div>
      )}
    </div>
  );
}
