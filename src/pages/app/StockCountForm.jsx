import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardList, Plus, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getInventory } from '../../services/inventoryService.js';
import { createCount, submitCount } from '../../services/countService.js';
import Button from '../../components/common/Button.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import TextField from '../../components/common/TextField.jsx';

let rowKey = 0;
const newRow = () => ({ key: `row-${rowKey++}`, ingredientId: '', countedQty: '' });

/**
 * Create a stock count (/stock-count/new). The keeper picks materials and
 * writes the counted quantity for each; on save the count is a draft, and
 * it can be submitted for manager approval right away. Variance is in kg
 * only — no money anywhere on this page.
 */
export function StockCountForm() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [rows, setRows] = useState([newRow()]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [created, setCreated] = useState(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getInventory(activeBranchId, user?.role)
      .then((inv) => {
        if (!cancelled) setMaterials(inv.materials);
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

  const chosenIds = new Set(rows.map((r) => r.ingredientId).filter(Boolean));

  const setRow = (key, patch) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const removeRow = (key) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const items = [];
    rows.forEach((r, i) => {
      const qtyNum = Number(r.countedQty);
      if (!r.ingredientId) nextErrors[`material-${i}`] = 'اختار الخامة.';
      if (r.countedQty === '' || !Number.isFinite(qtyNum) || qtyNum < 0) {
        nextErrors[`qty-${i}`] = 'اكتب كمية صفر أو أكتر.';
      } else if (r.ingredientId) {
        items.push({ ingredientId: r.ingredientId, countedQty: qtyNum });
      }
    });
    if (items.length === 0 && Object.keys(nextErrors).length === 0) {
      nextErrors.form = 'الجرد لازم يكون فيه صنف واحد على الأقل.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const count = await createCount({ branchId: activeBranchId, items });
      setCreated(count);
    } catch (err) {
      setSubmitError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendForApproval = async () => {
    if (!created) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitCount(created.id);
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err?.message ?? 'حصلت مشكلة. جرّب تاني.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p className="dash-loading">جارٍ تحميل نموذج الجرد…</p>;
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
        <h1>بدء جرد</h1>
        <p>فرع {branchName} — عدّ كل صنف واكتب الكمية الفعلية اللي لقيتها في المخزن.</p>
      </div>

      {created ? (
        <div className="form-result">
          <span className="pill pill--warning">مسودة</span>
          <h2>جرد {created.number} اتعمل</h2>
          <p>
            {created.itemsCount} أصناف · الفرق الكلي {created.totalDiff} كجم.
            {submitted
              ? ' اتبعت ومستني اعتماد المدير — المخزون مش هيتغيّر غير بعد الاعتماد.'
              : ' الجرد لسه مسودة — مفيش حاجة اتغيّرت في المخزون.'}
          </p>
          {submitError && (
            <div className="alert alert--error" role="alert">
              {submitError}
            </div>
          )}
          <div className="form-actions">
            {!submitted && (
              <Button loading={submitting} onClick={handleSendForApproval}>
                <Check size={18} aria-hidden /> ابعت للاعتماد
              </Button>
            )}
            <Link to="/stock-counts" className="btn btn--primary">
              شوف كل الجرود
            </Link>
          </div>
        </div>
      ) : (
        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          {rows.map((row, i) => {
            const material = materials.find((m) => m.id === row.ingredientId);
            const options = materials
              .filter((m) => !chosenIds.has(m.id) || m.id === row.ingredientId)
              .map((m) => ({
                value: m.id,
                label: `${m.name} — النظري ${m.stock} ${m.baseUnit}`,
              }));
            return (
              <div key={row.key} className="count-row">
                <SelectField
                  id={`count-material-${i}`}
                  label={`الصنف ${i + 1}`}
                  placeholder="اختار الخامة"
                  options={options}
                  value={row.ingredientId}
                  onChange={(e) => setRow(row.key, { ingredientId: e.target.value })}
                  error={errors[`material-${i}`]}
                />
                <TextField
                  id={`count-qty-${i}`}
                  label={`الكمية المعدودة${material ? ` (${material.baseUnit})` : ''}`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  placeholder="0"
                  value={row.countedQty}
                  onChange={(e) => setRow(row.key, { countedQty: e.target.value })}
                  error={errors[`qty-${i}`]}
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
              <ClipboardList size={20} aria-hidden /> احفظ الجرد كمسودة
            </Button>
            <Link to="/stock-counts" className="btn btn--outline">
              إلغاء
            </Link>
          </div>
          <p className="field__hint">المسودة مبتغيّرش المخزون — التغيير بيحصل بس بعد ما المدير يعتمد الجرد.</p>
        </form>
      )}
    </div>
  );
}
