import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { useBranches } from '../../hooks/useBranches.js';
import { createSale } from '../../services/salesService.js';
import { getDishCost, getMenuItems } from '../../services/menuService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { formatEGP } from '../../utils/dashboard.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/** Manual sale entry (manager only). Price and cost are snapshotted by the server. */
export function SaleForm() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const { branches } = useBranches();
  const [menuItems, setMenuItems] = useState([]);
  const [branchId, setBranchId] = useState(
    activeBranchId === BRANCH_ALL ? 'br-tanta' : activeBranchId,
  );
  const [menuItemId, setMenuItemId] = useState('');
  const [qty, setQty] = useState('');
  const [soldOn, setSoldOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [dishCost, setDishCost] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    getMenuItems(user?.role)
      .then((menu) => setMenuItems(menu.items))
      .catch(() => setMenuItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!menuItemId) {
      setDishCost(null);
      return;
    }
    let cancelled = false;
    getDishCost(menuItemId, branchId, user?.role)
      .then((cost) => !cancelled && setDishCost(cost))
      .catch(() => !cancelled && setDishCost(null));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuItemId, branchId]);

  const selectedItem = useMemo(
    () => menuItems.find((m) => m.id === menuItemId),
    [menuItems, menuItemId],
  );

  const expected = useMemo(() => {
    const quantity = Number(qty);
    if (!selectedItem || !Number.isFinite(quantity) || quantity <= 0) return null;
    return {
      revenue: quantity * selectedItem.price,
      cost: dishCost?.totalCost !== null && dishCost?.totalCost !== undefined
        ? Math.round(quantity * dishCost.totalCost * 100) / 100
        : null,
    };
  }, [selectedItem, qty, dishCost]);

  const branchOptions = branches.map((b) => ({ value: b.id, label: b.name }));

  const validate = () => {
    const next = {};
    if (!branchId) next.branchId = 'اختار الفرع.';
    if (!menuItemId) next.menuItemId = 'اختار الطبق.';
    if (qty === '' || Number.isNaN(Number(qty)) || Number(qty) <= 0) {
      next.qty = 'الكمية لازم تكون رقم أكبر من صفر.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(soldOn)) next.soldOn = 'اختار التاريخ.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const sale = await createSale(
        { branchId, menuItemId, qty: Number(qty), soldOn },
        user?.role,
      );
      setSaved(sale);
    } catch (err) {
      setErrors(err?.fields ?? {});
      setSubmitError(err?.message ?? 'تعذّر تسجيل البيع. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  const resetForm = () => {
    setSaved(null);
    setMenuItemId('');
    setQty('');
    setDishCost(null);
  };

  return (
    <div>
      <div className="page-head">
        <h1>تسجيل بيع</h1>
        <p>
          {branchName} — السعر والتكلفة بيتحسبوا من السيرفر وقت التسجيل (سعر الطبق
          وتكلفة وصفته النشطة). البيع مش بيخصم من المخزن.
        </p>
      </div>

      {submitError && <Alert tone="error">{submitError}</Alert>}

      {saved ? (
        <div className="sale-result">
          <p className="sale-result__title">
            <Check size={20} aria-hidden /> البيع اتسجّل
          </p>
          <dl className="sale-result__details">
            <div>
              <dt>الطبق</dt>
              <dd>{saved.menuItemName}</dd>
            </div>
            <div>
              <dt>الكمية</dt>
              <dd>{saved.qty.toLocaleString('ar-EG')}</dd>
            </div>
            <div>
              <dt>التاريخ</dt>
              <dd>{new Date(`${saved.soldOn}T12:00:00`).toLocaleDateString('ar-EG')}</dd>
            </div>
            <div>
              <dt>الإيراد</dt>
              <dd>{formatEGP(saved.totalPrice)}</dd>
            </div>
            <div>
              <dt>التكلفة</dt>
              <dd>{formatEGP(saved.totalCost)}</dd>
            </div>
            <div>
              <dt>الوصفة</dt>
              <dd>{saved.recipeVersion ? `v${saved.recipeVersion}` : '—'}</dd>
            </div>
          </dl>
          <div className="form-actions">
            <Button onClick={resetForm}>سجّل بيع تاني</Button>
            <Link className="btn btn--secondary" to="/sales">ارجع للمبيعات</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="form-grid">
          <SelectField
            id="sale-branch"
            label="الفرع"
            options={branchOptions}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            placeholder="اختار الفرع"
            error={errors.branchId}
          />
          <SelectField
            id="sale-dish"
            label="الطبق"
            options={menuItems.map((m) => ({ value: m.id, label: `${m.name} — ${formatEGP(m.price)}` }))}
            value={menuItemId}
            onChange={(e) => setMenuItemId(e.target.value)}
            placeholder="اختار الطبق"
            error={errors.menuItemId}
          />
          <TextField
            id="sale-qty"
            label="الكمية (طبق)"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="10"
            error={errors.qty}
          />
          <TextField
            id="sale-date"
            label="تاريخ البيع"
            type="date"
            value={soldOn}
            onChange={(e) => setSoldOn(e.target.value)}
            error={errors.soldOn}
          />

          {expected && (
            <div className="sale-preview">
              <p>
                الإيراد المتوقع: <strong>{formatEGP(expected.revenue)}</strong>
              </p>
              <p>
                التكلفة المتوقعة:{' '}
                <strong>{expected.cost === null ? '—' : formatEGP(expected.cost)}</strong>
                {dishCost && !dishCost.hasRecipe && ' (الطبق مالوش وصفة — التكلفة صفر)'}
              </p>
            </div>
          )}

          <div className="form-actions">
            <Button type="submit" loading={busy}>سجّل البيع</Button>
            <Link className="btn btn--secondary" to="/sales">إلغاء</Link>
          </div>
        </form>
      )}
    </div>
  );
}
