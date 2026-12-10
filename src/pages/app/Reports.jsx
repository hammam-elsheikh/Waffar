import { useEffect, useState } from 'react';
import { Download, FileText, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { downloadReport, getReport } from '../../services/reportService.js';
import { formatReportCell, formatTotals, REPORT_TYPES, reportCellTone } from '../../utils/reports.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

const DAYS_OPTIONS = [
  { value: '7', label: '7 أيام' },
  { value: '14', label: '14 يوم' },
  { value: '30', label: '30 يوم' },
  { value: '90', label: '90 يوم' },
];

/**
 * Reports page (owner/manager/keeper — kitchen gets no reports): pick one
 * of the 7 reports, see its table, and download CSV or PDF. The table is
 * rendered generically from the report's own columns; "خارج الحد" rows in
 * the variance report are highlighted.
 */
export function ReportsPage() {
  const { user } = useAuth();
  const { activeBranchId, branchName } = useBranch();
  const [type, setType] = useState('inventory');
  const [range, setRange] = useState(defaultRange);
  const [days, setDays] = useState('14');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exportBusy, setExportBusy] = useState(null);
  const [exportError, setExportError] = useState(null);

  const activeType = REPORT_TYPES.find((t) => t.id === type) ?? REPORT_TYPES[0];

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getReport(
        type,
        { branchId: activeBranchId, from: range.from, to: range.to, days: Number(days) },
        user?.role,
      );
      setReport(data);
    } catch {
      setError('تعذّر تحميل التقرير. جرّب تاني.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, activeBranchId, range.from, range.to, days]);

  const handleExport = async (format) => {
    setExportBusy(format);
    setExportError(null);
    try {
      await downloadReport(
        type,
        format,
        { branchId: activeBranchId, from: range.from, to: range.to, days: Number(days) },
        user?.role,
      );
    } catch (err) {
      setExportError(err?.message ?? 'تعذّر تنزيل التقرير. حاول تاني.');
    } finally {
      setExportBusy(null);
    }
  };

  const columns = report ? Object.keys(report.columns) : [];

  return (
    <div>
      <div className="page-head">
        <h1>التقارير</h1>
        <p>{branchName} — اختار التقرير وشوف الجدول، أو نزّله CSV أو PDF.</p>
        <div className="page-actions">
          <Button
            variant="secondary"
            loading={exportBusy === 'csv'}
            onClick={() => handleExport('csv')}
          >
            <FileSpreadsheet size={18} aria-hidden /> نزّل CSV
          </Button>
          <Button
            variant="secondary"
            loading={exportBusy === 'pdf'}
            onClick={() => handleExport('pdf')}
          >
            <FileText size={18} aria-hidden /> نزّل PDF
          </Button>
        </div>
      </div>

      {exportError && <Alert tone="error">{exportError}</Alert>}

      <div className="inv-filters" role="group" aria-label="اختار التقرير">
        {REPORT_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`filter-chip ${type === t.id ? 'filter-chip--active' : ''}`}
            onClick={() => setType(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="inv-toolbar">
        {activeType.needsPeriod && (
          <>
            <TextField
              id="report-from"
              label="من تاريخ"
              type="date"
              value={range.from}
              onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
            />
            <TextField
              id="report-to"
              label="إلى تاريخ"
              type="date"
              value={range.to}
              onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
            />
          </>
        )}
        {activeType.needsDays && (
          <SelectField
            id="report-days"
            label="خلال كام يوم"
            options={DAYS_OPTIONS}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        )}
      </div>

      {loading ? (
        <div className="card__empty">بنحمّل التقرير…</div>
      ) : error ? (
        <div>
          <Alert tone="error">{error}</Alert>
          <Button onClick={load}>حاول تاني</Button>
        </div>
      ) : !report || report.rows.length === 0 ? (
        <div className="card__empty">التقرير ده فاضي في الفترة دي.</div>
      ) : (
        <div>
          <h2 className="report-title">
            {report.title}
            <Download size={18} aria-hidden />
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map((key) => (
                    <th key={key}>{report.columns[key]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row, i) => {
                  const flagged = row.exceedsTolerance === 'نعم';
                  return (
                    <tr key={i} className={flagged ? 'row--flagged' : undefined}>
                      {columns.map((key) => {
                        const tone = reportCellTone(key, row[key]);
                        return (
                          <td key={key}>
                            {tone ? (
                              <span className={`pill pill--${tone}`}>{formatReportCell(key, row[key])}</span>
                            ) : (
                              formatReportCell(key, row[key])
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {formatTotals(report).length > 0 && (
            <p className="report-totals">{formatTotals(report).join(' • ')}</p>
          )}
        </div>
      )}
    </div>
  );
}
