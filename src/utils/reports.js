/**
 * Report helpers — the report catalogue, CSV export from a report object,
 * and how a cell value renders (numbers, yes/no pills, missing values).
 * The API and the mock service return the same report shape
 * (`{title, columns, rows, totals}`), so one renderer serves both.
 */

export const REPORT_TYPES = Object.freeze([
  { id: 'inventory', label: 'تقرير المخزون', needsPeriod: false, needsDays: false },
  { id: 'waste', label: 'تقرير الهدر', needsPeriod: true, needsDays: false },
  { id: 'expiry', label: 'تقرير الصلاحية', needsPeriod: false, needsDays: true },
  { id: 'variance', label: 'تقرير الفروقات (الجرد)', needsPeriod: true, needsDays: false },
  { id: 'dish-cost', label: 'تقرير تكلفة الأطباق', needsPeriod: false, needsDays: false },
  { id: 'suppliers', label: 'تقرير الموردين', needsPeriod: true, needsDays: false },
  { id: 'branches', label: 'تقرير الفروع', needsPeriod: true, needsDays: false },
]);

export const REPORT_TYPE_IDS = REPORT_TYPES.map((t) => t.id);

/** Columns whose values are yes/no and render as pills. */
const YES_NO_COLUMNS = new Set(['belowPar', 'expiringSoon', 'exceedsTolerance', 'hasRecipe']);

/** Tone of the pill for a yes/no cell: null means no pill, plain text. */
export function reportCellTone(key, value) {
  if (!YES_NO_COLUMNS.has(key)) return null;
  if (key === 'exceedsTolerance') return value === 'نعم' ? 'error' : 'ok';
  if (key === 'belowPar') return value === 'نعم' ? 'warning' : 'ok';
  if (key === 'expiringSoon') return value === 'نعم' ? 'warning' : 'ok';
  if (key === 'hasRecipe') return value === 'نعم' ? 'ok' : 'warning';
  return null;
}

/** Display text for one cell value. */
export function formatReportCell(key, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') return value.toLocaleString('ar-EG');
  return String(value);
}

/** A totals object rendered as "label: value" pairs for the footer line. */
export function formatTotals(report) {
  const labels = {
    materialsCount: 'أصناف',
    batchesCount: 'دفعات',
    belowParCount: 'تحت الحد',
    expiringSoonCount: 'قرب ينتهي',
    totalValue: 'القيمة الإجمالية',
    recordsCount: 'سجلات',
    flaggedCount: 'خارج الحد',
    itemsCount: 'أطباق',
    avgMarginPct: 'متوسط هامش الربح %',
    orderedValue: 'قيمة الطلبات',
    receivedValue: 'قيمة المستلم',
    salesRevenue: 'إيراد المبيعات',
    salesMargin: 'هامش الربح',
    wasteValue: 'قيمة الهدر',
  };
  return Object.entries(report.totals ?? {})
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([key, value]) => {
      const text = typeof value === 'number' ? value.toLocaleString('ar-EG') : String(value);
      const money = ['totalValue', 'orderedValue', 'receivedValue', 'salesRevenue', 'salesMargin', 'wasteValue'].includes(key);
      return `${labels[key] ?? key}: ${text}${money ? ' ج' : ''}`;
    });
}

/** CSV text (UTF-8 BOM) for a report object — same layout the API exports. */
export function reportToCsv(report) {
  const escape = (value) => {
    if (value === null || value === undefined) return '';
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const keys = Object.keys(report.columns);
  const header = keys.map((key) => escape(report.columns[key])).join(',');
  const lines = report.rows.map((row) => keys.map((key) => escape(row[key])).join(','));
  return '\uFEFF' + [header, ...lines].join('\r\n');
}
