import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Plus, Send, ShoppingCart, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { createPurchaseOrder, getPurchaseOrder, sendPurchaseOrder, updatePurchaseOrder } from '../../services/purchaseOrderService.js';
import { getIngredients, getSuppliers } from '../../services/catalogService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { MOCK_BRANCHES } from '../../services/mockData.js';
import { formatEGP } from '../../utils/dashboard.js';
import Button from '../../components/common/Button.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import TextField from '../../components/common/TextField.jsx';

let rowKey = 0;
const newRow = () => ({ key: `row-${rowKey++}`, ingredientId: '', qty: '', unitCost: '' });

/**
 * Create a purchase order (/purchases/new) or edit a draft
 * (/purchases/:id/edit). The manager picks a supplier and the items with
 * quantities and unit costs; a new order is saved as a draft and can be
 * sent to the supplier right away. Prices come from the material's
 * default cost and stay editable per line. Only drafts can be edited —
 * the server enforces it, and the form refuses a sent order too.
 */
export function PurchaseOrderForm() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const { id } = useParams();
  const editing = Boolean(id);
  const [suppliers, setSuppliers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [orderToEdit, setOrderToEdit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [supplierId, setSupplierId] = useState('');
  const [branchId, setBranchId] = useState(activeBranchId === BRANCH_ALL ? '' : activeBranchId);
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState([newRow()]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [created, setCreated] = useState(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      getSuppliers(),
      getIngredients(),
      editing ? getPurchaseOrder(id, user?.role) : Promise.resolve(null),
    ])
      .then(([supplierList, materialList, order]) => {
        if (cancelled) return;
        setSuppliers(supplierList);
        setMaterials(materialList);
        if (order) {
          setOrderToEdit(order);
          setSupplierId(order.supplierId);
          setBranchId(order.branchId);
          setExpectedDate(order.expectedDate ?? '');
          setNotes(order.notes ?? '');
          setRows(
            order.items.map((it) => ({
              key: `row-${rowKey++}`,
              ingredientId: it.ingredientId,
              qty: String(it.qty),
              unitCost: it.unitCost !== undefined ? String(it.unitCost) : '',
            })),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('تعذّر تحميل المورّدين والخامات. جرّب تاني.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // The order id decides the load; the branch never changes mid-form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const chosenIds = new Set(rows.map((r) => r.ingredientId).filter(Boolean));

  const setRow = (key, patch) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const setRowMaterial = (key, ingredientId) => {
    const material = materials.find((m) => m.id === ingredientId);
    setRows((prev) =>
      prev.map((r) =>
        r.key === key
          ? { ...r, ingredientId, unitCost: material?.unitCost !== undefined ? String(material.unitCost) : r.unitCost }
          : r,
      ),
    );
  };

  const removeRow = (key) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const orderTotal = rows.reduce((sum, r) => {
    const qty = Number(r.qty);
    const cost = Number(r.unitCost);
    return Number.isFinite(qty) && Number.isFinite(cost) ? sum + qty * cost : sum;
  }, 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!supplierId) nextErrors.supplierId = 'اختار المورّد.';
    if (!branchId) nextErrors.branchId = 'اختار الفرع.';
    const items = [];
    rows.forEach((r, i) => {
      const qtyNum = Number(r.qty);
      const costNum = Number(r.unitCost);
      if (!r.ingredientId) nextErrors[`material-${i}`] = 'اختار الخامة.';
      if (r.qty === '' || !Number.isFinite(qtyNum) || qtyNum <= 0) {
        nextErrors[`qty-${i}`] = 'اكتب كمية أكبر من صفر.';
      }
      if (r.unitCost === '' || !Number.isFinite(costNum) || costNum < 0) {
        nextErrors[`cost-${i}`] = 'اكتب سعر الوحدة.';
      }
      if (r.ingredientId && Number.isFinite(qtyNum) && qtyNum > 0 && Number.isFinite(costNum) && costNum >= 0) {
        items.push({ ingredientId: r.ingredientId, qty: qtyNum, unitCost: costNum });
      }
    });
    if (items.length === 0 && Object.keys(nextErrors).length === 0) {
      nextErrors.form = 'طلب الشراء لازم يكون فيه صنف واحد على الأقل.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = {
        branchId,
        supplierId,
        expectedDate: expectedDate || null,
        notes: notes.trim() || null,
        items,
      };
      // Edit replaces the whole order (the server resets received
      // quantities); a new order is always saved as a draft.
      const order = editing
        ? await updatePurchaseOrder(id, payload, user?.role)
        : await createPurchaseOrder(payload, user?.role);
      setCreated(order);
    } catch (err) {
      setSubmitError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSend = async () => {
    if (!created) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await sendPurchaseOrder(created.id, user?.role);
      setSent(true);
    } catch (err) {
      setSubmitError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p className="dash-loading">جارٍ تحميل نموذج طلب الشراء…</p>;
  if (loadError) {
    return (
      <div className="alert alert--error" role="alert">
        {loadError}
      </div>
    );
  }

  // Only drafts can be edited — a sent order is locked.
  if (editing && orderToEdit && orderToEdit.status !== 'draft') {
    return (
      <div className="dash">
        <div className="page-head">
          <h1>تعديل طلب شراء</h1>
          <p>طلب {orderToEdit.number} مش مسودة — مينفعش يتعدّل بعد ما اتبعت للمورّد.</p>
        </div>
        <Link to="/purchases" className="btn btn--primary">
          ارجع لطلبات الشراء
        </Link>
      </div>
    );
  }

  return (
    <div className="dash">
      <div className="page-head">
        <h1>{editing ? `تعديل طلب ${orderToEdit?.number ?? ''}` : 'طلب شراء جديد'}</h1>
        <p>
          {editing
            ? 'عدّل المورّد أو الأصناف — التعديل بيستبدل أصناف الطلب كلها.'
            : `فرع ${branchName} — الطلب بيتحفظ مسودة، وبعدها بتبعته للمورّد من هنا أو من قايمة المشتريات.`}
        </p>
      </div>

      {created ? (
        <div className="form-result">
          <span className="pill pill--warning">مسودة</span>
          <h2>
            طلب {created.number} {editing ? 'اتعدّل' : 'اتعمل'}
          </h2>
          <p>
            {created.supplierName} · {created.itemsCount} أصناف
            {created.totalValue !== undefined && (
              <>
                {' · '}القيمة <strong>{formatEGP(created.totalValue)}</strong>
              </>
            )}
            {sent
              ? ' واتبعت للمورّد — تقدر تستلم منه لما البضاعة توصل.'
              : ' ولسه مسودة — مفيش حاجة اتبعتت للمورّد.'}
          </p>
          {submitError && (
            <div className="alert alert--error" role="alert">
              {submitError}
            </div>
          )}
          <div className="form-actions">
            {!sent && (
              <Button loading={submitting} onClick={handleSend}>
                <Send size={18} aria-hidden /> ابعت للمورّد
              </Button>
            )}
            <Link to="/purchases" className="btn btn--primary">
              شوف طلبات الشراء
            </Link>
          </div>
        </div>
      ) : (
        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <SelectField
            id="po-supplier"
            label="المورّد"
            placeholder="اختار المورّد"
            options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            error={errors.supplierId}
          />
          {editing ? (
            <TextField id="po-branch" label="الفرع" value={orderToEdit?.branchName ?? ''} disabled />
          ) : activeBranchId === BRANCH_ALL ? (
            <SelectField
              id="po-branch"
              label="الفرع"
              placeholder="اختار الفرع"
              options={MOCK_BRANCHES.map((b) => ({ value: b.id, label: b.name }))}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              error={errors.branchId}
            />
          ) : (
            <TextField id="po-branch" label="الفرع" value={branchName} disabled />
          )}
          <TextField
            id="po-expected-date"
            label="تاريخ الوصول المتوقع (اختياري)"
            type="date"
            value={expectedDate}
            onChange={(e) => setExpectedDate(e.target.value)}
          />
          <div className="field">
            <label className="field__label" htmlFor="po-notes">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="po-notes"
              className="field__input field__textarea"
              rows={2}
              placeholder="مثال: التوصيل قبل الظهر"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {rows.map((row, i) => {
            const material = materials.find((m) => m.id === row.ingredientId);
            const options = materials
              .filter((m) => !chosenIds.has(m.id) || m.id === row.ingredientId)
              .map((m) => ({
                value: m.id,
                label: `${m.name} — ${m.baseUnit}${m.unitCost !== undefined ? ` · آخر سعر ${m.unitCost} ج` : ''}`,
              }));
            return (
              <div key={row.key} className="item-row">
                <SelectField
                  id={`po-material-${i}`}
                  label={`الصنف ${i + 1}`}
                  placeholder="اختار الخامة"
                  options={options}
                  value={row.ingredientId}
                  onChange={(e) => setRowMaterial(row.key, e.target.value)}
                  error={errors[`material-${i}`]}
                />
                <TextField
                  id={`po-qty-${i}`}
                  label={`الكمية${material ? ` (${material.baseUnit})` : ''}`}
                  type="number"
                  inputMode="decimal"
                  min="0.001"
                  step="0.001"
                  placeholder="0"
                  value={row.qty}
                  onChange={(e) => setRow(row.key, { qty: e.target.value })}
                  error={errors[`qty-${i}`]}
                />
                <TextField
                  id={`po-cost-${i}`}
                  label="سعر الوحدة (ج)"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={row.unitCost}
                  onChange={(e) => setRow(row.key, { unitCost: e.target.value })}
                  error={errors[`cost-${i}`]}
                />
                {rows.length > 1 && (
                  <button
                    type="button"
                    className="count-row__remove"
                    aria-label="احذف الصنف"
                    onClick={() => removeRow(row.key)}
                  >
                    <X size={20} aria-hidden />
                  </button>
                )}
              </div>
            );
          })}

          <div>
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= materials.length}
              onClick={() => setRows((prev) => [...prev, newRow()])}
            >
              <Plus size={18} aria-hidden /> ضيف صنف
            </Button>
          </div>

          <p className="field__hint">
            <Check size={16} aria-hidden /> إجمالي الطلب: <strong>{formatEGP(orderTotal)}</strong>
          </p>

          {errors.form && (
            <div className="alert alert--error" role="alert">
              {errors.form}
            </div>
          )}
          {submitError && (
            <div className="alert alert--error" role="alert">
              {submitError}
            </div>
          )}

          <div className="form-actions">
            <Button type="submit" loading={submitting}>
              <ShoppingCart size={20} aria-hidden /> {editing ? 'احفظ التعديلات' : 'احفظ الطلب كمسودة'}
            </Button>
            <Link to="/purchases" className="btn btn--outline">
              إلغاء
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
