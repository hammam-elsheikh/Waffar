import { formatEGP } from '../../utils/dashboard.js';

export function BranchComparison({ rows }) {
  if (!rows || rows.length === 0) return <p className="card__empty">مفيش فروع للعرض.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>الفرع</th>
            <th>قيمة المخزون</th>
            <th>هدر الشهر</th>
            <th>سجلات الهدر</th>
            <th>تحت الحد الأدنى</th>
            <th>قرب انتهاء (٧ أيام)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.branchId}>
              <td>
                <strong>{row.branchName}</strong>
              </td>
              <td>{formatEGP(row.inventoryValue)}</td>
              <td>{formatEGP(row.wasteCost)}</td>
              <td>{row.wasteRecords}</td>
              <td>{row.lowStock}</td>
              <td>{row.expiring}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
