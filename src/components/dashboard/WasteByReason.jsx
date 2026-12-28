import { formatEGP } from '../../utils/dashboard.js';

// Biggest reason first: red for the worst offender, easing to green for
// the smallest — the colour itself says where the money is going.
const BAR_COLORS = ['#C8402F', '#E8A13D', '#C6F432', '#0F7A55'];

function barColor(index, count) {
  if (count <= 1) return BAR_COLORS[0];
  return BAR_COLORS[Math.round((index / (count - 1)) * (BAR_COLORS.length - 1))];
}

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
              style={{ width: `${row.pct}%`, backgroundColor: barColor(i, data.length) }}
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
