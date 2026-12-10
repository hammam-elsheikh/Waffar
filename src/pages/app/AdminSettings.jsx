import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth.js';
import { getSettings, updateSettings } from '../../services/adminService.js';
import { ACTIONS, MODULES, can } from '../../utils/permissions.js';
import { SETTING_KEYS, SETTING_META } from '../../utils/admin.js';
import TextField from '../../components/common/TextField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/**
 * Admin settings (owner/admin write; the page also renders read-only when
 * the role only has VIEW — the backend currently 403s every non owner/admin
 * role on the whole /admin prefix, so the route only admits owner/admin).
 * Each setting shows its current value and whether it is a stored value or
 * the code default, plus a short explanation of what it changes.
 */
export function AdminSettingsPage() {
  const { user } = useAuth();
  const canWrite = can(user?.role, MODULES.SETTINGS, ACTIONS.UPDATE);
  const [settings, setSettings] = useState([]);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getSettings()
      .then((list) => {
        if (cancelled) return;
        setSettings(list);
        setValues(Object.fromEntries(list.map((s) => [s.key, String(s.value)])));
      })
      .catch(() => !cancelled && setError('تعذّر تحميل الإعدادات. جرّب تاني.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const validate = () => {
    const next = {};
    SETTING_KEYS.forEach((key) => {
      const raw = values[key];
      const meta = SETTING_META[key];
      const num = Number(raw);
      if (raw === undefined || raw === '' || Number.isNaN(num)) {
        next[key] = 'اكتب رقم صحيح.';
      } else if (num < 0) {
        next[key] = 'القيمة مينفعش تكون سالبة.';
      } else if (meta.max !== undefined && num > meta.max) {
        next[key] = key === 'variance_tolerance'
          ? 'نسبة التسامح لازم تكون بين صفر و 1.'
          : 'القيمة كبيرة أوي.';
      }
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canWrite || !validate()) return;
    setBusy(true);
    setSubmitError(null);
    setSaved(false);
    try {
      const payload = {};
      SETTING_KEYS.forEach((key) => {
        const setting = settings.find((s) => s.key === key);
        payload[key] = setting?.type === 'int' ? parseInt(values[key], 10) : Number(values[key]);
      });
      const updated = await updateSettings(payload);
      setSettings(updated);
      setValues(Object.fromEntries(updated.map((s) => [s.key, String(s.value)])));
      setSaved(true);
    } catch (err) {
      setErrors(err?.fields ?? {});
      setSubmitError(err?.message ?? 'تعذّر حفظ الإعدادات. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page-head">
        <h1>الإعدادات</h1>
        <p>بنحمّل الإعدادات…</p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>الإعدادات</h1>
        <p>حدود وقواعد النظام. القيم اللي متغيّرتش بتاخد القيمة الافتراضية من الكود، واللي بتتغيّر هنا بتتطبق على طول.</p>
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {saved && <Alert variant="success">الإعدادات اتحفظت وبتتطبق من دلوقتي.</Alert>}
      {submitError && <Alert variant="error">{submitError}</Alert>}
      {!canWrite && (
        <Alert variant="info">دورك بيسمح بالمشاهدة بس — التعديل للمالك ومدير النظام.</Alert>
      )}

      <form onSubmit={handleSubmit} className="form-grid">
        {SETTING_KEYS.map((key) => {
          const setting = settings.find((s) => s.key === key);
          const meta = SETTING_META[key];
          if (!setting) return null;
          return (
            <TextField
              key={key}
              id={`setting-${key}`}
              label={`${setting.label} (${meta.unit})`}
              type="number"
              ltr
              step={meta.step}
              min={meta.min}
              max={meta.max}
              value={values[key] ?? ''}
              onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
              error={errors[key]}
              hint={`${meta.explanation} ${setting.source === 'stored' ? '— دي قيمة محفوظة.' : '— دي القيمة الافتراضية.'}`}
              disabled={!canWrite}
            />
          );
        })}
        {canWrite && (
          <div className="form-actions">
            <Button type="submit" loading={busy}>
              حفظ الإعدادات
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
