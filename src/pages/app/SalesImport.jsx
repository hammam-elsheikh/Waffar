import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CircleAlert, Download, FileUp, Upload } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranch } from '../../context/BranchContext.jsx';
import { useBranches } from '../../hooks/useBranches.js';
import { commitImport, previewImport } from '../../services/salesService.js';
import { BRANCH_ALL } from '../../services/mockDashboardData.js';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

const CSV_TEMPLATE = [
  'menu_item_id,qty,sold_on',
  'd-chicken-burger,38,2026-12-09',
  'd-fries,28,2026-12-09',
].join('\n');

/**
 * CSV import (manager only): pick a file → preview the valid / invalid /
 * duplicate split → commit. A duplicate is the same branch + dish + date
 * + qty as an existing sale (or repeated inside the file) — it is skipped,
 * never stored twice.
 */
export function SalesImportPage() {
  const { user } = useAuth();
  const { activeBranchId } = useBranch();
  const { branches } = useBranches();
  const [branchId, setBranchId] = useState(
    activeBranchId === BRANCH_ALL ? 'br-tanta' : activeBranchId,
  );
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const branchOptions = branches.map((b) => ({ value: b.id, label: b.name }));

  const handleFile = (file) => {
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    setResult(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result ?? ''));
    reader.onerror = () => setError('مقدرناش نقرا الملف. جرّب ملف تاني.');
    reader.readAsText(file);
  };

  const downloadTemplate = () => {
    const blob = new Blob(['\uFEFF' + CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sales-template.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handlePreview = async () => {
    if (!csvText.trim()) {
      setError('اختار ملف CSV الأول.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await previewImport({ branchId, csv: csvText }, user?.role);
      setPreview(data);
      setResult(null);
    } catch (err) {
      setError(err?.message ?? 'تعذّرت معاينة الملف. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await commitImport({ branchId, csv: csvText }, user?.role);
      setResult(data);
      setPreview(null);
    } catch (err) {
      setError(err?.message ?? 'تعذّر استيراد الملف. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>استيراد مبيعات (CSV)</h1>
        <p>
          ارفع ملف CSV فيه الأعمدة <code>menu_item_id,qty,sold_on</code>. هنعاين الصفوف
          الأول — الصح هيتستورد، والمكرر والغلط هيتخطّوا ويتقال لك ليه.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="form-grid">
        <SelectField
          id="import-branch"
          label="الفرع"
          options={branchOptions}
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          placeholder="اختار الفرع"
          hint="الاستيراد بيستهدف فرع واحد بس."
        />
        <div className="field">
          <span className="field__label">ملف CSV</span>
          <div className="import-file">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload size={16} aria-hidden /> اختار الملف
            </Button>
            <span>{fileName || 'مفيش ملف مختار'}</span>
            <Button variant="secondary" onClick={downloadTemplate}>
              <Download size={16} aria-hidden /> نموذج CSV
            </Button>
          </div>
        </div>
      </div>

      <div className="form-actions">
        <Button loading={busy} disabled={!csvText.trim()} onClick={handlePreview}>
          <FileUp size={16} aria-hidden /> عاين الملف
        </Button>
        <Link className="btn btn--secondary" to="/sales">إلغاء</Link>
      </div>

      {preview && (
        <section className="import-preview">
          <h2>المعاينة</h2>
          <div className="stat-grid">
            <StatCard icon={Check} label="صفوف صحيحة" value={preview.validCount.toLocaleString('ar-EG')} />
            <StatCard
              icon={AlertTriangle}
              label="صفوف مكررة"
              value={preview.duplicatesCount.toLocaleString('ar-EG')}
              tone="warning"
            />
            <StatCard
              icon={CircleAlert}
              label="صفوف غلط"
              value={preview.invalidCount.toLocaleString('ar-EG')}
              tone="error"
            />
          </div>

          {preview.valid.length > 0 && (
            <>
              <h3>الصفوف الصحيحة</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr><th>السطر</th><th>الطبق</th><th>الكمية</th><th>التاريخ</th></tr>
                  </thead>
                  <tbody>
                    {preview.valid.map((row, i) => (
                      <tr key={i}>
                        <td>{row.line}</td>
                        <td>{row.menuItemId}</td>
                        <td>{row.qty.toLocaleString('ar-EG')}</td>
                        <td>{row.soldOn}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {preview.duplicates.length > 0 && (
            <>
              <h3>الصفوف المكررة (هتتخطّى)</h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr><th>السطر</th><th>الطبق</th><th>الكمية</th><th>التاريخ</th></tr>
                  </thead>
                  <tbody>
                    {preview.duplicates.map((row, i) => (
                      <tr key={i}>
                        <td>{row.line}</td>
                        <td>{row.menuItemId}</td>
                        <td>{row.qty.toLocaleString('ar-EG')}</td>
                        <td>{row.soldOn}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {preview.invalid.length > 0 && (
            <>
              <h3>الصفوف الغلط</h3>
              <ul className="import-errors">
                {preview.invalid.map((row, i) => (
                  <li key={i}>
                    السطر {row.line}: {(row.errors ?? []).join(' ')}
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="form-actions">
            <Button loading={busy} disabled={preview.validCount === 0} onClick={handleCommit}>
              <Check size={16} aria-hidden /> استورد {preview.validCount.toLocaleString('ar-EG')} صف
            </Button>
          </div>
        </section>
      )}

      {result && (
        <section className="sale-result">
          <p className="sale-result__title">
            <Check size={20} aria-hidden /> الاستيراد خلص
          </p>
          <dl className="sale-result__details">
            <div><dt>اتستورد</dt><dd>{result.imported.toLocaleString('ar-EG')} صف</dd></div>
            <div><dt>اتخطّى (مكرر)</dt><dd>{result.skippedDuplicates.toLocaleString('ar-EG')} صف</dd></div>
            <div><dt>اتخطّى (غلط)</dt><dd>{result.invalid.toLocaleString('ar-EG')} صف</dd></div>
          </dl>
          <div className="form-actions">
            <Link className="btn btn--primary" to="/sales">شوف المبيعات</Link>
            <Button
              variant="secondary"
              onClick={() => {
                setResult(null);
                setPreview(null);
                setCsvText('');
                setFileName('');
              }}
            >
              استورد ملف تاني
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
