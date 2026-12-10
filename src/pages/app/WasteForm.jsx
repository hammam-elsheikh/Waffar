import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getInventory } from '../../services/inventoryService.js';
import { getMenuItems } from '../../services/menuService.js';
import { getWasteReasons, logWaste } from '../../services/wasteService.js';
import { formatEGP, WASTE_AUTO_APPROVE_LIMIT, WASTE_STATUS_META } from '../../utils/dashboard.js';
import { canSeeFinancials } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';

/**
 * Log-waste form (/waste/new). The request never carries a price: the
 * server (or the mock) derives the unit cost from FEFO, so the form only
 * asks for the material or the dish, the reason, the quantity and notes.
 * A dish is priced from its ACTIVE recipe and deducted per recipe line.
 */
export function WasteForm() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [materials, setMaterials] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [reasons, setReasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [wasteType, setWasteType] = useState('material');
  const [materialId, setMaterialId] = useState('');
  const [dishId, setDishId] = useState('');
  const [reasonId, setReasonId] = useState('');
  const [qty, setQty] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [result, setResult] = useState(null);

  const showMoney = canSeeFinancials(user?.role);
  const selectedMaterial = materials.find((m) => m.id === materialId);
  const isDish = wasteType === 'dish';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      // Only stocked materials can be wasted (FEFO deduction needs stock).
      getInventory(activeBranchId, user?.role).then((inv) => inv.materials.filter((m) => m.stock > 0)),
      getWasteReasons(),
      // Only dishes with an active recipe can be wasted (the server
      // prices them from the recipe). Names only — never money.
      getMenuItems(user?.role, activeBranchId).then(({ items, costs }) =>
        items.filter((d) => costs[d.id]?.hasRecipe),
      ),
    ])
      .then(([stocked, reasonList, dishesWithRecipe]) => {
        if (!cancelled) {
          setMaterials(stocked);
          setReasons(reasonList);
          setDishes(dishesWithRecipe);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('تعذّر تحميل الخامات. جرّب تاني.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId, user?.role]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (isDish) {
      if (!dishId) nextErrors.dishId = 'اختار الطبق.';
    } else if (!materialId) {
      nextErrors.materialId = 'اختار الخامة.';
    }
    if (!reasonId) nextErrors.reasonId = 'اختار سبب الهدر.';
    const qtyNum = Number(qty);
    if (!qty || !Number.isFinite(qtyNum) || qtyNum <= 0) {
      nextErrors.qty = 'اكتب كمية أكبر من صفر.';
    } else if (isDish && !Number.isInteger(qtyNum)) {
      nextErrors.qty = 'عدد الأطباق لازم يكون رقم صحيح.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const record = await logWaste(
        {
          branchId: activeBranchId,
          type: wasteType,
          ingredientId: isDish ? undefined : materialId,
          menuItemId: isDish ? dishId : undefined,
          reasonId,
          qty: qtyNum,
          notes: notes.trim() || null,
          recordedBy: user?.fullName,
        },
        user?.role,
      );
      setResult(record);
    } catch (err) {
      setSubmitError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setMaterialId('');
    setDishId('');
    setReasonId('');
    setQty('');
    setNotes('');
    setErrors({});
    setResult(null);
  };

  if (loading) return <p className="dash-loading">جارٍ تحميل نموذج الهدر…</p>;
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
        <h1>تسجيل هدر</h1>
        <p>
          فرع {branchName} — هدر لحد {WASTE_AUTO_APPROVE_LIMIT} ج بيعتمد لوحده وبيتخصم من المخزون على طول؛ أكتر من كده بيستنى مراجعة
          المدير.
        </p>
      </div>

      {result ? (
        <div className="form-result">
          <span className={`pill pill--${WASTE_STATUS_META[result.status]?.tone ?? 'warning'}`}>{result.statusLabel}</span>
          <h2>
            {result.isDish ? (
              result.displayName
            ) : (
              <>
                {result.ingredientName} — {Number(result.qty).toLocaleString('ar-EG')} {result.baseUnit}
              </>
            )}
          </h2>
          <p>
            {result.status === 'approved'
              ? 'اتعتمد واتخصم من المخزون.'
              : 'اتسجّل ومستني مراجعة المدير — الكمية مش هتتخصم غير بعد الاعتماد.'}
            {showMoney && result.grossValue !== undefined && (
              <>
                {' '}القيمة <strong>{formatEGP(result.grossValue)}</strong>.
              </>
            )}
          </p>
          {result.isDish && result.lines?.length > 0 && (
            <p className="inv-card__meta">
              {result.lines.map((l) => `${l.ingredientName} ${Number(l.qty).toLocaleString('ar-EG')} ${l.baseUnit}`).join(' · ')}
            </p>
          )}
          <div className="form-actions">
            <Button variant="outline" onClick={resetForm}>
              سجّل هدر تاني
            </Button>
            <Link to="/waste" className="btn btn--primary">
              شوف سجل الهدر
            </Link>
          </div>
        </div>
      ) : (
        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <span className="field__label">نوع الهدر</span>
            <div className="inv-filters" role="group" aria-label="نوع الهدر">
              <button
                type="button"
                className={`filter-chip ${wasteType === 'material' ? 'filter-chip--active' : ''}`}
                aria-pressed={wasteType === 'material'}
                onClick={() => setWasteType('material')}
              >
                خامة
              </button>
              <button
                type="button"
                className={`filter-chip ${wasteType === 'dish' ? 'filter-chip--active' : ''}`}
                aria-pressed={wasteType === 'dish'}
                onClick={() => setWasteType('dish')}
              >
                طبق
              </button>
            </div>
          </div>
          {isDish ? (
            <SelectField
              id="waste-dish"
              label="الطبق"
              placeholder="اختار الطبق"
              options={dishes.map((d) => ({ value: d.id, label: `${d.name} — ${d.category}` }))}
              value={dishId}
              onChange={(e) => setDishId(e.target.value)}
              error={errors.dishId}
            />
          ) : (
            <SelectField
              id="waste-material"
              label="الخامة"
              placeholder="اختار الخامة"
              options={materials.map((m) => ({
                value: m.id,
                label: `${m.name} — المتاح ${m.stock} ${m.baseUnit}`,
              }))}
              value={materialId}
              onChange={(e) => setMaterialId(e.target.value)}
              error={errors.materialId}
            />
          )}
          <SelectField
            id="waste-reason"
            label="سبب الهدر"
            placeholder="اختار السبب"
            options={reasons.map((r) => ({ value: r.id, label: r.label }))}
            value={reasonId}
            onChange={(e) => setReasonId(e.target.value)}
            error={errors.reasonId}
          />
          <TextField
            id="waste-qty"
            label={isDish ? 'عدد الأطباق' : `الكمية${selectedMaterial ? ` (${selectedMaterial.baseUnit})` : ''}`}
            type="number"
            inputMode="decimal"
            min={isDish ? '1' : '0.001'}
            step={isDish ? '1' : '0.001'}
            placeholder="مثال: 5"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            error={errors.qty}
          />
          <div className="field">
            <label className="field__label" htmlFor="waste-notes">
              ملاحظات (اختياري)
            </label>
            <textarea
              id="waste-notes"
              className="field__input field__textarea"
              rows={3}
              placeholder="مثال: الدفعة اتسابت برّه التلاجة"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {submitError && (
            <div className="alert alert--error" role="alert">
              {submitError}
            </div>
          )}

          <div className="form-actions">
            <Button type="submit" loading={submitting}>
              <Trash2 size={20} aria-hidden /> سجّل الهدر
            </Button>
            <Link to="/waste" className="btn btn--outline">
              إلغاء
            </Link>
          </div>
          <p className="field__hint">
            <Check size={16} aria-hidden /> التكلفة بتتحسب من المخزون نفسه (FEFO) — مش محتاج تكتب سعر.
          </p>
        </form>
      )}
    </div>
  );
}
