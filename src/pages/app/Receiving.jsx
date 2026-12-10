import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Package, Plus, Search } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getReceipts } from '../../services/receiptService.js';
import { getIngredients } from '../../services/catalogService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { formatEGP, timeAgo } from '../../utils/dashboard.js';
import { ACTIONS, can, canSeeFinancials, MODULES } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import Button from '../../components/common/Button.jsx';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

function formatQty(qty, unit) {
  return `${Number(qty).toLocaleString('ar-EG')}${unit ? ` ${unit}` : ''}`;
}

export function ReceivingPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [data, setData] = useState(null);
  const [units, setUnits] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const showMoney = canSeeFinancials(user?.role);
  const canCreate = can(user?.role, MODULES.RECEIVING, ACTIONS.CREATE);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([getReceipts({ branchId: activeBranchId }, user?.role), getIngredients()])
      .then(([receipts, materials]) => {
        if (!cancelled) {
          setData(receipts);
          setUnits(Object.fromEntries(materials.map((m) => [m.id, m.baseUnit])));
        }
      })
      .catch(() => {
        if (!cancelled) setError('تعذّر تحميل الاستلامات. جرّب تاني.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId, user?.role]);

  // Search filters client-side as the user types (the API has no search).
  const visible = useMemo(() => {
    if (!data) return [];
    const q = query.trim();
    if (!q) return data.receipts;
    return data.receipts.filter((r) => (r.purchaseOrderNumber ?? '').includes(q) || r.supplierName.includes(q));
  }, [data, query]);

  if (loading && !data) return <p className="dash-loading">جارٍ تحميل الاستلامات…</p>;
  if (error || !data) {
    return (
      <div className="alert alert--error" role="alert">
        {error ?? 'تعذّر تحميل الاستلامات.'}
      </div>
    );
  }

  const linkedCount = data.receipts.filter((r) => r.purchaseOrderNumber).length;

  return (
    <div className="dash">
      <div className="page-head">
        <h1>استلام بضاعة</h1>
        <p>استلامات {branchName} — كل استلام بيفتح دفعة جديدة في المخزون، ولو مربوط بطلب شراء بيحدّث حالته.</p>
      </div>

      <div className="stat-grid">
        {showMoney && (
          <StatCard icon={Package} label="قيمة الاستلامات" value={formatEGP(data.totalValue ?? 0)} sub={`${data.receiptsCount} استلام`} />
        )}
        <StatCard icon={Check} label="استلامات مربوطة بطلب" value={linkedCount} sub="والباقي استلام مباشر" tone="ok" />
        <StatCard icon={Package} label="عدد الاستلامات" value={data.receiptsCount} sub={branchName} />
      </div>

      {canCreate && (
        <div className="page-actions">
          <Link to="/receiving/new" className="btn btn--primary">
            <Plus size={20} aria-hidden /> استلام بضاعة
          </Link>
        </div>
      )}

      <div className="inv-toolbar">
        <TextField
          id="receipt-search"
          label="ابحث برقم طلب الشراء أو المورّد"
          icon={Search}
          placeholder="مثال: PO-1040 أو الدلتا"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {visible.length === 0 ? (
        <p className="card__empty">مفيش استلامات مطابقة للبحث.</p>
      ) : (
        <div className="inv-grid">
          {visible.map((r) => {
            const expanded = expandedId === r.id;
            return (
              <DashboardCard
                key={r.id}
                title={r.purchaseOrderNumber ? `استلام ${r.purchaseOrderNumber}` : 'استلام مباشر'}
                action={<span className="pill pill--ok">مستلم</span>}
              >
                <p className="inv-card__meta">
                  {r.supplierName}
                  {activeBranchId === BRANCH_ALL && ` · ${r.branchName}`}
                </p>
                <p className="inv-card__meta">
                  {r.itemsCount} أصناف
                  {showMoney && r.totalValue !== undefined && (
                    <>
                      {' · '}القيمة <strong>{formatEGP(r.totalValue)}</strong>
                    </>
                  )}
                </p>
                <p className="inv-card__meta">
                  استلمها {r.receivedBy} · {timeAgo(r.createdAt)}
                </p>
                {expanded && (
                  <div>
                    {r.items.map((it) => (
                      <p key={`${it.ingredientId}-${it.batchId ?? it.expiryDate ?? ''}`} className="inv-card__meta">
                        {it.ingredientName} — {formatQty(it.qty, units[it.ingredientId] ?? it.baseUnit)}
                        {it.expiryDate && ` · تنتهي ${it.expiryDate}`}
                        {showMoney && it.unitCost !== undefined && (
                          <>
                            {' · '}{formatEGP(it.unitCost)} / {units[it.ingredientId] ?? it.baseUnit}
                          </>
                        )}
                      </p>
                    ))}
                    {r.notes && <p className="inv-card__meta">ملاحظات: {r.notes}</p>}
                  </div>
                )}
                <div className="card-actions">
                  <Button variant="outline" onClick={() => setExpandedId(expanded ? null : r.id)}>
                    {expanded ? 'اخفي التفاصيل' : 'شوف التفاصيل'}
                  </Button>
                  {r.purchaseOrderId && (
                    <Link to={`/purchases?po=${r.purchaseOrderId}`} className="btn btn--outline">
                      طلب الشراء
                    </Link>
                  )}
                </div>
              </DashboardCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
