import { formatEGP } from '../../utils/dashboard.js';

const BAR_COLORS = ['#0F7A55', '#C6F432', '#E8A13D', '#C8402F', '#8FA49B'];

export function WasteByReason({ data, total }) {
  if (!data || data.length === 0) {
    return <p className="card__empty">مفيش هدر مسجّل الشهر ده — حاجة كويسة.</p>;
  }
  return (
    <div className="reason-list">
      {data.map((row, i) => (
        <div key={row.reason} className="reason-row">
          <div className="reason-row__top">
            <span>{row.label}</span>
            <span>
              <strong>{formatEGP(row.cost)}</strong> · {row.pct}%
            </span>
          </div>
          <div className="reason-bar__track">
            <div
              className="reason-bar__fill"
              style={{ width: `${row.pct}%`, backgroundColor: BAR_COLORS[i % BAR_COLORS.length] }}
            />
          </div>
        </div>
      ))}
      <p className="reason-list__total">
        الإجمالي: <strong>{formatEGP(total)}</strong>
      </p>
    </div>
  );
}
