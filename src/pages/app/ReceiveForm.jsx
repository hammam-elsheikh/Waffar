import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Package, Plus, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getPurchaseOrders } from '../../services/purchaseOrderService.js';
import { createReceipt } from '../../services/receiptService.js';
import { getIngredients, getSuppliers } from '../../services/catalogService.js';
import { formatEGP } from '../../utils/dashboard.js';
import Button from '../../components/common/Button.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import TextField from '../../components/common/TextField.jsx';

let rowKey = 0;
const newRow = (patch = {}) => ({ key: `row-${rowKey++}`, ingredientId: '', qty: '', unitCost: '', expiryDate: '', ...patch });

const STANDALONE = 'standalone';

/**
 * Receive goods (/receiving/new). Either against an open purchase order —
 * the supplier and the remaining quantities come from the order — or a
 * direct receipt with a supplier and free items. Every item opens a new
 * batch, so an expiry date is asked per item; a linked order moves to
 * partially_received / received when the receipt is saved.
 */
export function ReceiveForm() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [searchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [poChoice, setPoChoice] = useState(STANDALONE);
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState([newRow()]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      getPurchaseOrders({ branchId: activeBranchId }, user?.role),
      getSuppliers(),
      getIngredients(),
    ])
      .then(([orderData, supplierList, materialList]) => {
        if (!cancelled) {
          // Only open orders can receive: sent or partially received.
          const open = orderData.orders.filter((o) => ['sent', 'partially_received'].includes(o.status));
          setOrders(open);
          setSuppliers(supplierList);
          setMaterials(materialList);
          const linked = searchParams.get('po');
          if (linked) {
            const match = open.find((o) => String(o.id) === linked);
            if (match) {
              setPoChoice(String(match.id));
              setSupplierId(match.supplierId);
              setRows(rowsFromOrder(match));
            }
          }
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('تعذّر تحميل طلبات الشراء. جرّب تاني.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Only the branch and the linked ?po= decide the initial load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranchId]);

  const selectedOrder = poChoice === STANDALONE ? null : orders.find((o) => String(o.id) === poChoice);
  const chosenIds = new Set(rows.map((r) => r.ingredientId).filter(Boolean));

  function rowsFromOrder(order) {
    return order.items
      .filter((it) => it.qty - it.receivedQty > 0)
      .map((it) =>
        newRow({
          ingredientId: it.ingredientId,
          qty: String(it.qty - it.receivedQty),
          unitCost: it.unitCost !== undefined ? String(it.unitCost) : '',
        }),
      );
  }

  const handlePoChoice = (value) => {
    setPoChoice(value);
    if (value === STANDALONE) {
      setSupplierId('');
      setRows([newRow()]);
      return;
    }
    const order = orders.find((o) => String(o.id) === value);
    if (order) {
      setSupplierId(order.supplierId);
      setRows(rowsFromOrder(order));
    }
  };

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

  /** Receive-as-is: refill every remaining quantity of the linked order. */
  const fillRemaining = () => {
    if (selectedOrder) setRows(rowsFromOrder(selectedOrder));
  };

  const receiptTotal = rows.reduce((sum, r) => {
    const qty = Number(r.qty);
    const cost = Number(r.unitCost);
    return Number.isFinite(qty) && Number.isFinite(cost) ? sum + qty * cost : sum;
  }, 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!supplierId) nextErrors.supplierId = 'اختار المورّد.';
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
        items.push({
          ingredientId: r.ingredientId,
          qty: qtyNum,
          unitCost: costNum,
          expiryDate: r.expiryDate || null,
        });
      }
    });
    if (items.length === 0 && Object.keys(nextErrors).length === 0) {
      nextErrors.form = 'الاستلام لازم يكون فيه صنف واحد على الأقل.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const receipt = await createReceipt(
        {
          purchaseOrderId: selectedOrder ? selectedOrder.id : null,
          purchaseOrderNumber: selectedOrder ? selectedOrder.number : null,
          supplierId,
          branchId: activeBranchId,
          notes: notes.trim() || null,
          items,
          receivedBy: user?.fullName,
        },
        user?.role,
      );
      setCreated(receipt);
    } catch (err) {
      setSubmitError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p className="dash-loading">جارٍ تحميل نموذج الاستلام…</p>;
  if (loadError) {
    return (
      <div className="alert alert--error" role="alert">
        {loadError}
      </div>
    );
  }

  return (
    <div className="dash">
      <div className="page-head">
        <h1>استلام بضاعة</h1>
        <p>فرع {branchName} — الاستلام بيفتح دفعة جديدة لكل صنف في المخزون.</p>
      </div>

      {created ? (
        <div className="form-result">
          <span className="pill pill--ok">مستلم</span>
          <h2>
            الاستلام اتسجّل
            {created.purchaseOrderNumber ? ` — ${created.purchaseOrderNumber}` : ''}
          </h2>
          <p>
            {created.itemsCount} أصناف · استلمها {created.receivedBy}
            {created.totalValue !== undefined && (
              <>
                {' · '}القيمة <strong>{formatEGP(created.totalValue)}</strong>
              </>
            )}
            {created.purchaseOrderNumber
              ? ' وحالة طلب الشراء اتحدّثت.'
              : ' والكميات دخلت المخزون على طول.'}
          </p>
          <div className="form-actions">
            <Link to="/receiving" className="btn btn--primary">
              شوف كل الاستلامات
            </Link>
            <Link to="/inventory" className="btn btn--outline">
              شوف المخزون
            </Link>
          </div>
        </div>
      ) : (
        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <SelectField
            id="receipt-po"
            label="طلب الشراء"
            placeholder="اختار طلب شراء"
            options={[
              { value: STANDALONE, label: 'استلام مباشر — من غير طلب شراء' },
              ...orders.map((o) => ({
                value: String(o.id),
                label: `${o.number} — ${o.supplierName}`,
              })),
            ]}
            value={poChoice}
            onChange={(e) => handlePoChoice(e.target.value)}
          />
          {selectedOrder ? (
            <TextField id="receipt-supplier" label="المورّد" value={selectedOrder.supplierName} disabled />
          ) : (
            <SelectField
              id="receipt-supplier"
              label="المورّد"
              placeholder="اختار المورّد"
              options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              error={errors.supplierId}
            />
          )}
          <div className="field">
            <label className="field__label" htmlFor="receipt-notes">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="receipt-notes"
              className="field__input field__textarea"
              rows={2}
              placeholder="مثال: وصلت البضاعة سليمة"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {rows.map((row, i) => {
            const material = materials.find((m) => m.id === row.ingredientId);
            const remaining = selectedOrder
              ? selectedOrder.items.find((it) => it.ingredientId === row.ingredientId)
              : null;
            const options = materials
              .filter((m) => !chosenIds.has(m.id) || m.id === row.ingredientId)
              .map((m) => ({
                value: m.id,
                label: `${m.name} — ${m.baseUnit}${m.unitCost !== undefined ? ` · آخر سعر ${m.unitCost} ج` : ''}`,
              }));
            return (
              <div key={row.key} className="item-row item-row--with-expiry">
                <SelectField
                  id={`receipt-material-${i}`}
                  label={`الصنف ${i + 1}`}
                  placeholder="اختار الخامة"
                  options={options}
                  value={row.ingredientId}
                  onChange={(e) => setRowMaterial(row.key, e.target.value)}
                  error={errors[`material-${i}`]}
                  disabled={Boolean(selectedOrder)}
                />
                <TextField
                  id={`receipt-qty-${i}`}
                  label={`الكمية${material ? ` (${material.baseUnit})` : ''}`}
                  type="number"
                  inputMode="decimal"
                  min="0.001"
                  step="0.001"
                  placeholder="0"
                  value={row.qty}
                  onChange={(e) => setRow(row.key, { qty: e.target.value })}
                  error={errors[`qty-${i}`]}
                  hint={remaining ? `المتبقي من الطلب: ${remaining.qty - remaining.receivedQty} ${material?.baseUnit ?? ''}` : undefined}
                />
                <TextField
                  id={`receipt-cost-${i}`}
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
                <TextField
                  id={`receipt-expiry-${i}`}
                  label="تاريخ الانتهاء (اختياري)"
                  type="date"
                  value={row.expiryDate}
                  onChange={(e) => setRow(row.key, { expiryDate: e.target.value })}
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

          {selectedOrder && (
            <div>
              <Button type="button" variant="outline" onClick={fillRemaining}>
                <Package size={18} aria-hidden /> استلم كل المتبقي
              </Button>
            </div>
          )}
          {!selectedOrder && (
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
          )}

          <p className="field__hint">
            <Check size={16} aria-hidden /> إجمالي الاستلام: <strong>{formatEGP(receiptTotal)}</strong>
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
              <Package size={20} aria-hidden /> سجّل الاستلام
            </Button>
            <Link to="/receiving" className="btn btn--outline">
              إلغاء
            </Link>
          </div>
          <p className="field__hint">الاستلام بيفتح دفعة جديدة لكل صنف — تاريخ الانتهاء بيحدّد ترتيب الصرف (FEFO).</p>
        </form>
      )}
    </div>
  );
}
