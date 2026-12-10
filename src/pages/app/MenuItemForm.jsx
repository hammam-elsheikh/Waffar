import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { createMenuItem, createRecipe, getMenuItem, getRecipes, updateMenuItem } from '../../services/menuService.js';
import { getIngredients } from '../../services/catalogService.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/**
 * Menu item form: create a dish or edit one (owner/manager only).
 * The recipe rows are the dish's ingredients; saving a changed recipe
 * creates a new version — the old version stays readable on the Menu page.
 */
export function MenuItemForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [recipeRows, setRecipeRows] = useState([]);
  const [recipeDirty, setRecipeDirty] = useState(false);
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getIngredients()
      .then((list) => !cancelled && setIngredients(list))
      .catch(() => !cancelled && setIngredients([]));
    if (!isEdit) return undefined;
    setLoading(true);
    Promise.all([getMenuItem(id, user?.role), getRecipes(id, user?.role)])
      .then(([item, { recipes }]) => {
        if (cancelled) return;
        setName(item.name);
        setCategory(item.category);
        setPrice(item.price !== undefined ? String(item.price) : '');
        const active = recipes.find((r) => r.isActive);
        setRecipeRows((active?.items ?? []).map((line) => ({
          ingredientId: line.ingredientId,
          qty: String(line.qty),
        })));
      })
      .catch(() => !cancelled && setLoadError('تعذّر تحميل الطبق. جرّب تاني.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const usedIngredientIds = useMemo(
    () => new Set(recipeRows.map((row) => row.ingredientId).filter(Boolean)),
    [recipeRows],
  );

  const ingredientOptions = ingredients.map((m) => ({
    value: m.id,
    label: `${m.name} (${m.baseUnit})`,
  }));

  const updateRow = (index, patch) => {
    setRecipeRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setRecipeDirty(true);
  };

  const addRow = () => {
    setRecipeRows((rows) => [...rows, { ingredientId: '', qty: '' }]);
    setRecipeDirty(true);
  };

  const removeRow = (index) => {
    setRecipeRows((rows) => rows.filter((_, i) => i !== index));
    setRecipeDirty(true);
  };

  const validate = () => {
    const next = {};
    if (!name.trim()) next.name = 'اكتب اسم الطبق.';
    if (!category.trim()) next.category = 'اكتب الفئة (مثال: برجر).';
    if (price === '' || Number.isNaN(Number(price)) || Number(price) < 0) {
      next.price = 'اكتب سعر صحيح (0 أو أكتر).';
    }
    const seen = new Set();
    recipeRows.forEach((row, i) => {
      if (!row.ingredientId) next[`recipe-${i}`] = 'اختار الخامة.';
      else if (seen.has(row.ingredientId)) next[`recipe-${i}`] = 'الخامة دي مكررة في الوصفة.';
      else seen.add(row.ingredientId);
      if (row.qty === '' || Number.isNaN(Number(row.qty)) || Number(row.qty) <= 0) {
        next[`recipe-${i}`] = next[`recipe-${i}`] ?? 'الكمية لازم تكون رقم أكبر من صفر.';
      }
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const payload = { name: name.trim(), category: category.trim(), price: Number(price) };
      const saved = isEdit
        ? await updateMenuItem(id, payload, user?.role)
        : await createMenuItem(payload, user?.role);
      const rows = recipeRows
        .filter((row) => row.ingredientId)
        .map((row) => ({ ingredientId: row.ingredientId, qty: Number(row.qty) }));
      if (rows.length > 0 && (!isEdit || recipeDirty)) {
        await createRecipe(saved.id, rows, user?.role);
      }
      navigate('/menu');
    } catch (err) {
      setErrors(err?.fields ?? {});
      setSubmitError(err?.message ?? 'تعذّر حفظ الطبق. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page-head">
        <h1>{isEdit ? 'تعديل طبق' : 'طبق جديد'}</h1>
        <p>بنحمّل البيانات…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page-head">
        <h1>{isEdit ? 'تعديل طبق' : 'طبق جديد'}</h1>
        <Alert tone="error">{loadError}</Alert>
        <Link className="btn btn--secondary" to="/menu">ارجع للمنيو</Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>{isEdit ? 'تعديل طبق' : 'طبق جديد'}</h1>
        <p>{isEdit ? 'عدّل بيانات الطبق أو اعمل نسخة جديدة من الوصفة.' : 'ضيف طبق جديد للمنيو مع وصفته.'}</p>
      </div>

      {submitError && <Alert tone="error">{submitError}</Alert>}

      <form onSubmit={handleSubmit} className="form-grid">
        <TextField
          id="menu-item-name"
          label="اسم الطبق"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="مثال: تشيكن برجر"
          error={errors.name}
        />
        <TextField
          id="menu-item-category"
          label="الفئة"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="مثال: برجر"
          error={errors.category}
          hint="برجر، ساندوتشات، مكرونة، سلطات، إضافات…"
        />
        <TextField
          id="menu-item-price"
          label="السعر (ج)"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.5"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="120"
          error={errors.price}
        />

        <fieldset className="recipe-fieldset">
          <legend>الوصفة {isEdit ? '(نسخة جديدة لو غيّرتها)' : '(اختياري)'}</legend>
          <p className="field__hint">
            كل صف خامة + الكمية اللي بتدخل في الطبق الواحد. حفظ وصفة جديدة بيلغي النسخة
            القديمة وبيخلي الجديدة هي النشطة — والقديمة بتفضل متسجّلة.
          </p>
          {recipeRows.map((row, i) => (
            <div key={i} className="recipe-row">
              <SelectField
                id={`recipe-ingredient-${i}`}
                label={`الخامة ${i + 1}`}
                options={ingredientOptions.filter(
                  (o) => o.value === row.ingredientId || !usedIngredientIds.has(o.value),
                )}
                value={row.ingredientId}
                onChange={(e) => updateRow(i, { ingredientId: e.target.value })}
                placeholder="اختار الخامة"
                error={errors[`recipe-${i}`]}
              />
              <TextField
                id={`recipe-qty-${i}`}
                label="الكمية"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={row.qty}
                onChange={(e) => updateRow(i, { qty: e.target.value })}
                placeholder="0.2"
              />
              <Button variant="danger" onClick={() => removeRow(i)} aria-label={`احذف الصف ${i + 1}`}>
                <Trash2 size={16} aria-hidden />
              </Button>
            </div>
          ))}
          <Button variant="secondary" onClick={addRow}>
            <Plus size={16} aria-hidden /> ضيف خامة
          </Button>
        </fieldset>

        <div className="form-actions">
          <Button type="submit" loading={busy}>احفظ الطبق</Button>
          <Link className="btn btn--secondary" to="/menu">إلغاء</Link>
        </div>
      </form>
    </div>
  );
}
