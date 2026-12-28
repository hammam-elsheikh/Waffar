import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Package, Pencil, Plus, Search, Send, ShoppingCart, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { deletePurchaseOrder, getPurchaseOrders, sendPurchaseOrder } from '../../services/purchaseOrderService.js';
import { createSupplier, deleteSupplier, getIngredients, getSuppliers, updateSupplier } from '../../services/catalogService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { formatEGP, PO_STATUS_META, timeAgo } from '../../utils/dashboard.js';
import { ACTIONS, can, canSeeFinancials, MODULES } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import Button from '../../components/common/Button.jsx';
import { DashboardCard } from '../../components/dashboard/DashboardCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

const STATUS_FILTERS = Object.freeze({
  ALL: 'all',
  DRAFT: 'draft',
  SENT: 'sent',
  PARTIALLY_RECEIVED: 'partially_received',
  RECEIVED: 'received',
  CANCELLED: 'cancelled',
});

const STATUS_LABELS = {
  [STATUS_FILTERS.ALL]: 'الكل',
  ...Object.fromEntries(Object.entries(PO_STATUS_META).map(([k, v]) => [k, v.label])),
};

function formatQty(qty, unit) {
  return `${Number(qty).toLocaleString('ar-EG')}${unit ? ` ${unit}` : ''}`;
}

function receivedProgress(order) {
  const total = order.items.reduce((sum, it) => sum + it.qty, 0);
  const received = order.items.reduce((sum, it) => sum + it.receivedQty, 0);
  return { total, received };
}

export function PurchasesPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [searchParams] = useSearchParams();
  // A receipt links here with ?po=<id> — open that order's detail on load.
  const linkedPoId = searchParams.get('po');
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [units, setUnits] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(STATUS_FILTERS.ALL);
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [supplierForm, setSupplierForm] = useState(null);
  const [supplierErrors, setSupplierErrors] = useState({});
  const [supplierBusy, setSupplierBusy] = useState(false);
  const [confirmSupplierDeleteId, setConfirmSupplierDeleteId] = useState(null);

  const showMoney = canSeeFinancials(user?.role);
  const canCreate = can(user?.role, MODULES.PURCHASE_ORDERS, ACTIONS.CREATE);
  const canSend = can(user?.role, MODULES.PURCHASE_ORDERS, ACTIONS.UPDATE);
  const canDeleteOrder = can(user?.role, MODULES.PURCHASE_ORDERS, ACTIONS.DELETE);
  const canReceive = can(user?.role, MODULES.RECEIVING, ACTIONS.CREATE);
  const canAddSupplier = can(user?.role, MODULES.SUPPLIERS, ACTIONS.CREATE);
  const canEditSupplier = can(user?.role, MODULES.SUPPLIERS, ACTIONS.UPDATE);
  const canDeleteSupplier = can(user?.role, MODULES.SUPPLIERS, ACTIONS.DELETE);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      // One unfiltered call serves both the list and the stat cards; the
      // status filter applies client-side (see `visible` below).
      const [orders, materials, supplierList] = await Promise.all([
        getPurchaseOrders({ branchId: activeBranchId }, user?.role),
        getIngredients(),
        getSuppliers(),
      ]);
      setData(orders);
      setSummary(orders);
      setUnits(Object.fromEntries(materials.map((m) => [m.id, m.baseUnit])));
      setSuppliers(supplierList);
      if (linkedPoId) {
        const match = orders.orders.find((o) => String(o.id) === linkedPoId);
        if (match) setExpandedId(match.id);
      }
    } catch {
      setError('تعذّر تحميل طلبات الشراء. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    load().catch(() => {
      if (!cancelled) setError('تعذّر تحميل طلبات الشراء. جرّب تاني.');
    });
    return () => {
      cancelled = true;
    };
    // Reload when the branch changes; the status filter is client-side now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranchId]);

  // Status and search filter client-side as the user types (the API has no search).
  const visible = useMemo(() => {
    if (!data) return [];
    const q = query.trim();
    return data.orders.filter((o) => {
      if (statusFilter !== STATUS_FILTERS.ALL && o.status !== statusFilter) return false;
      if (q && !o.number.includes(q) && !o.supplierName.includes(q)) return false;
      return true;
    });
  }, [data, query, statusFilter]);

  const handleSend = async (order) => {
    setBusyId(order.id);
    setActionError(null);
    try {
      await sendPurchaseOrder(order.id, user?.role);
      await load();
    } catch (err) {
      setActionError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrder = async (order) => {
    setBusyId(order.id);
    setActionError(null);
    try {
      await deletePurchaseOrder(order.id, user?.role);
      setConfirmDeleteId(null);
      await load();
    } catch (err) {
      setActionError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setBusyId(null);
    }
  };

  const openSupplierForm = (supplier = null) => {
    setSupplierErrors({});
    setSupplierForm(
      supplier
        ? { id: supplier.id, name: supplier.name, phone: supplier.phone ?? '', email: supplier.email ?? '' }
        : { id: null, name: '', phone: '', email: '' },
    );
  };

  const handleSupplierSave = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!supplierForm.name.trim() || supplierForm.name.trim().length < 2) {
      nextErrors.name = 'اكتب اسم المورّد (حرفين على الأقل).';
    }
    if (supplierForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supplierForm.email.trim())) {
      nextErrors.email = 'اكتب بريد إلكتروني صحيح.';
    }
    setSupplierErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSupplierBusy(true);
    setActionError(null);
    try {
      const payload = {
        name: supplierForm.name.trim(),
        phone: supplierForm.phone.trim(),
        email: supplierForm.email.trim(),
      };
      if (supplierForm.id) await updateSupplier(supplierForm.id, payload);
      else await createSupplier(payload);
      setSupplierForm(null);
      setSuppliers(await getSuppliers());
    } catch (err) {
      setActionError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSupplierBusy(false);
    }
  };

  const handleSupplierDelete = async (supplier) => {
    setSupplierBusy(true);
    setActionError(null);
    try {
      await deleteSupplier(supplier.id);
      setConfirmSupplierDeleteId(null);
      setSuppliers(await getSuppliers());
    } catch (err) {
      setActionError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSupplierBusy(false);
    }
  };

  if (loading && !data) return <p className="dash-loading">جارٍ تحميل طلبات الشراء…</p>;
  if (error || !data || !summary) {
    return (
      <div className="alert alert--error" role="alert">
        {error ?? 'تعذّر تحميل طلبات الشراء.'}
      </div>
    );
  }

  const openCount = summary.orders.filter((o) =>
    ['draft', 'sent', 'partially_received'].includes(o.status),
  ).length;

  return (
    <div className="dash">
      <div className="page-head">
        <h1>المشتريات</h1>
        <p>طلبات الشراء في {branchName} — المسودة بتتبعت للمورّد، وبعدها الاستلام بيحدّث حالة الطلب.</p>
      </div>

      <div className="stat-grid">
        {showMoney && (
          <StatCard icon={ShoppingCart} label="قيمة الطلبات" value={formatEGP(summary.totalValue ?? 0)} sub={`${summary.ordersCount} طلب`} />
        )}
        <StatCard icon={Package} label="طلبات مفتوحة" value={openCount} sub="مسودة أو مرسلة أو استلام جزئي" tone="warning" />
        <StatCard icon={Check} label="مستلمة بالكامل" value={summary.orders.filter((o) => o.status === 'received').length} sub={branchName} tone="ok" />
      </div>

      {canCreate && (
        <div className="page-actions">
          <Link to="/purchases/new" className="btn btn--primary">
            <Plus size={20} aria-hidden /> طلب شراء جديد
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
          id="po-search"
          label="ابحث برقم الطلب أو المورّد"
          icon={Search}
          placeholder="مثال: PO-1040 أو النيل"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="inv-filters" role="group" aria-label="تصفية الطلبات">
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
        <p className="card__empty">مفيش طلبات شراء مطابقة للبحث أو التصفية.</p>
      ) : (
        <div className="inv-grid">
          {visible.map((o) => {
            const { total, received } = receivedProgress(o);
            const expanded = expandedId === o.id;
            return (
              <DashboardCard
                key={o.id}
                title={o.number}
                action={<span className={`pill pill--${PO_STATUS_META[o.status]?.tone ?? 'warning'}`}>{o.statusLabel}</span>}
              >
                <p className="inv-card__meta">
                  {o.supplierName}
                  {activeBranchId === BRANCH_ALL && ` · ${o.branchName}`}
                </p>
                <p className="inv-card__meta">
                  {o.itemsCount} أصناف · المستلم {formatQty(received)} من {formatQty(total)}
                  {showMoney && o.totalValue !== undefined && (
                    <>
                      {' · '}القيمة <strong>{formatEGP(o.totalValue)}</strong>
                    </>
                  )}
                </p>
                <p className="inv-card__meta">
                  {o.expectedDate ? `الوصول المتوقع ${o.expectedDate}` : 'من غير تاريخ وصول متوقع'}
                  {o.createdAt && ` · ${timeAgo(o.createdAt)}`}
                </p>
                {expanded && (
                  <div>
                    {o.items.map((it) => (
                      <p key={it.ingredientId} className="inv-card__meta">
                        {it.ingredientName} — {formatQty(it.qty, units[it.ingredientId] ?? it.baseUnit)} · المستلم {formatQty(it.receivedQty, units[it.ingredientId] ?? it.baseUnit)}
                        {showMoney && it.unitCost !== undefined && (
                          <>
                            {' · '}{formatEGP(it.unitCost)} / {units[it.ingredientId] ?? it.baseUnit} · الإجمالي <strong>{formatEGP(it.qty * it.unitCost)}</strong>
                          </>
                        )}
                      </p>
                    ))}
                    {o.notes && <p className="inv-card__meta">ملاحظات: {o.notes}</p>}
                  </div>
                )}
                <div className="card-actions">
                  <Button variant="outline" onClick={() => setExpandedId(expanded ? null : o.id)}>
                    {expanded ? 'اخفي التفاصيل' : 'شوف التفاصيل'}
                  </Button>
                  {canSend && o.status === 'draft' && (
                    <Button variant="primary" loading={busyId === o.id} onClick={() => handleSend(o)}>
                      <Send size={18} aria-hidden /> ابعت للمورّد
                    </Button>
                  )}
                  {canSend && o.status === 'draft' && (
                    <Link to={`/purchases/${o.id}/edit`} className="btn btn--outline">
                      <Pencil size={18} aria-hidden /> عدّل
                    </Link>
                  )}
                  {canDeleteOrder && o.status === 'draft' &&
                    (confirmDeleteId === o.id ? (
                      <>
                        <Button variant="outline" loading={busyId === o.id} onClick={() => handleDeleteOrder(o)}>
                          متأكد؟ احذف
                        </Button>
                        <Button variant="outline" disabled={busyId === o.id} onClick={() => setConfirmDeleteId(null)}>
                          إلغاء
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        className="btn--icon-only"
                        aria-label="احذف الطلب"
                        title="احذف"
                        onClick={() => setConfirmDeleteId(o.id)}
                      >
                        <Trash2 size={18} aria-hidden />
                      </Button>
                    ))}
                  {canReceive && ['sent', 'partially_received'].includes(o.status) && (
                    <Link to={`/receiving/new?po=${o.id}`} className="btn btn--primary">
                      <Package size={18} aria-hidden /> استلم
                    </Link>
                  )}
                </div>
              </DashboardCard>
            );
          })}
        </div>
      )}

      <section aria-label="المورّدين">
        <div className="page-head">
          <h2>المورّدين</h2>
          <p>{suppliers.length} مورّدين — المورّد اللي عنده طلبات شراء أو استلامات مينفعش يتحذف.</p>
        </div>

        {canAddSupplier && !supplierForm && (
          <div className="page-actions">
            <Button variant="primary" onClick={() => openSupplierForm()}>
              <Plus size={20} aria-hidden /> مورّد جديد
            </Button>
          </div>
        )}

        {supplierForm && (
          <form className="form-grid" onSubmit={handleSupplierSave} noValidate>
            <TextField
              id="supplier-name"
              label="اسم المورّد"
              placeholder="مثال: شركة النيل للتوريدات"
              value={supplierForm.name}
              onChange={(e) => setSupplierForm((prev) => ({ ...prev, name: e.target.value }))}
              error={supplierErrors.name}
            />
            <TextField
              id="supplier-phone"
              label="التليفون (اختياري)"
              placeholder="01xxxxxxxxx"
              value={supplierForm.phone}
              onChange={(e) => setSupplierForm((prev) => ({ ...prev, phone: e.target.value }))}
            />
            <TextField
              id="supplier-email"
              label="البريد الإلكتروني (اختياري)"
              placeholder="sales@example.com"
              value={supplierForm.email}
              onChange={(e) => setSupplierForm((prev) => ({ ...prev, email: e.target.value }))}
              error={supplierErrors.email}
            />
            <div className="form-actions">
              <Button type="submit" loading={supplierBusy}>
                <Check size={18} aria-hidden /> {supplierForm.id ? 'احفظ التعديلات' : 'أضف المورّد'}
              </Button>
              <Button type="button" variant="outline" disabled={supplierBusy} onClick={() => setSupplierForm(null)}>
                إلغاء
              </Button>
            </div>
          </form>
        )}

        {suppliers.length === 0 ? (
          <p className="card__empty">مفيش مورّدين لسه.</p>
        ) : (
          <div className="inv-grid">
            {suppliers.map((s) => (
              <DashboardCard key={s.id} title={s.name}>
                <p className="inv-card__meta">{s.phone || 'من غير تليفون'}</p>
                <p className="inv-card__meta">{s.email || 'من غير بريد إلكتروني'}</p>
                {(canEditSupplier || canDeleteSupplier) && (
                  <div className="card-actions">
                    {canEditSupplier && (
                      <Button variant="outline" onClick={() => openSupplierForm(s)}>
                        <Pencil size={18} aria-hidden /> عدّل
                      </Button>
                    )}
                    {canDeleteSupplier &&
                      (confirmSupplierDeleteId === s.id ? (
                        <>
                          <Button variant="outline" loading={supplierBusy} onClick={() => handleSupplierDelete(s)}>
                            متأكد؟ احذف
                          </Button>
                          <Button variant="outline" disabled={supplierBusy} onClick={() => setConfirmSupplierDeleteId(null)}>
                            إلغاء
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          className="btn--icon-only"
                          aria-label="احذف المورّد"
                          title="احذف"
                          onClick={() => setConfirmSupplierDeleteId(s.id)}
                        >
                          <Trash2 size={18} aria-hidden />
                        </Button>
                      ))}
                  </div>
                )}
              </DashboardCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
