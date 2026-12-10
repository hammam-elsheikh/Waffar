import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileUp, Plus, ReceiptText, Search, TrendingUp, Wallet } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { getSales } from '../../services/salesService.js';
import { getMenuItems } from '../../services/menuService.js';
import { formatEGP } from '../../utils/dashboard.js';
import { ACTIONS, can, MODULES } from '../../utils/permissions.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

/**
 * Sales page (owner/manager only): sales list with date range + dish
 * filters, revenue/cost/margin stat cards, and links to manual entry and
 * the CSV import. Sales do NOT deduct stock — the variance report
 * compares theoretical consumption against actual stock.
 */
export function SalesPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [range, setRange] = useState(defaultRange);
  const [dishFilter, setDishFilter] = useState('');
  const [menuItems, setMenuItems] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const canCreate = can(user?.role, MODULES.SALES, ACTIONS.CREATE);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sales, menu] = await Promise.all([
        getSales(
          { branchId: activeBranchId, menuItemId: dishFilter || undefined, from: range.from, to: range.to },
          user?.role,
        ),
        getMenuItems(user?.role),
      ]);
      setData(sales);
      setMenuItems(menu.items);
    } catch {
      setError('تعذّر تحميل المبيعات. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBranchId, dishFilter, range.from, range.to]);

  const margin = useMemo(() => {
    if (data?.totalRevenue === null || data?.totalRevenue === undefined) return null;
    return data.totalRevenue - (data.totalCost ?? 0);
  }, [data]);

  const dishOptions = menuItems.map((m) => ({ value: m.id, label: m.name }));

  if (loading) {
    return (
      <div className="page-head">
        <h1>المبيعات</h1>
        <p>بنحمّل المبيعات…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-head">
        <h1>المبيعات</h1>
        <Alert tone="error">{error}</Alert>
        <Button onClick={load}>حاول تاني</Button>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>المبيعات</h1>
        <p>{branchName} — مبيعات الأطباق. المبيعات بتتسجّل بسعر وتكلفة وقت البيع، ومش بتخصم من المخزن.</p>
        {canCreate && (
          <div className="page-actions">
            <Link className="btn btn--primary" to="/sales/new">
              <Plus size={18} aria-hidden /> تسجيل بيع
            </Link>
            <Link className="btn btn--secondary" to="/sales/import">
              <FileUp size={18} aria-hidden /> استيراد CSV
            </Link>
          </div>
        )}
      </div>

      <div className="stat-grid">
        <StatCard
          icon={TrendingUp}
          label="إيراد الفترة"
          value={data?.totalRevenue === null ? '—' : formatEGP(data?.totalRevenue ?? 0)}
        />
        <StatCard
          icon={ReceiptText}
          label="أطباق اتباعت"
          value={(data?.totalQty ?? 0).toLocaleString('ar-EG')}
          sub={`${data?.recordsCount ?? 0} عملية بيع`}
        />
        <StatCard
          icon={Wallet}
          label="تكلفة المبيعات"
          value={data?.totalCost === null ? '—' : formatEGP(data?.totalCost ?? 0)}
        />
        <StatCard
          icon={TrendingUp}
          label="هامش الربح"
          value={margin === null ? '—' : formatEGP(margin)}
          tone={margin !== null && margin < 0 ? 'error' : 'default'}
        />
      </div>

      <div className="inv-toolbar">
        <TextField
          id="sales-from"
          label="من تاريخ"
          type="date"
          value={range.from}
          onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
        />
        <TextField
          id="sales-to"
          label="إلى تاريخ"
          type="date"
          value={range.to}
          onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
        />
        <SelectField
          id="sales-dish"
          label="الطبق"
          options={dishOptions}
          value={dishFilter}
          onChange={(e) => setDishFilter(e.target.value)}
          placeholder="كل الأطباق"
        />
      </div>

      {!data || data.sales.length === 0 ? (
        <div className="card__empty">
          مفيش مبيعات في الفترة دي.
          {canCreate && (
            <>
              {' '}
              <Link to="/sales/new">سجّل أول بيع</Link> أو <Link to="/sales/import">استورد ملف CSV</Link>.
            </>
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>التاريخ</th>
                <th>الطبق</th>
                <th>الفرع</th>
                <th>الكمية</th>
                <th>سعر الوحدة</th>
                <th>الإيراد</th>
                <th>التكلفة</th>
                <th>الوصفة</th>
              </tr>
            </thead>
            <tbody>
              {data.sales.map((sale) => (
                <tr key={sale.id}>
                  <td>{new Date(`${sale.soldOn}T12:00:00`).toLocaleDateString('ar-EG')}</td>
                  <td>{sale.menuItemName}</td>
                  <td>{sale.branchName}</td>
                  <td>{sale.qty.toLocaleString('ar-EG')}</td>
                  <td>{sale.unitPrice !== undefined ? formatEGP(sale.unitPrice) : '—'}</td>
                  <td>{sale.totalPrice !== undefined ? formatEGP(sale.totalPrice) : '—'}</td>
                  <td>{sale.totalCost !== undefined ? formatEGP(sale.totalCost) : '—'}</td>
                  <td>{sale.recipeVersion ? `v${sale.recipeVersion}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
