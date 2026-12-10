import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { createBranch, getBranch, updateBranch } from '../../services/adminService.js';
import { isValidBranchId, slugifyBranchId } from '../../utils/admin.js';
import TextField from '../../components/common/TextField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/**
 * Branch form: create a branch or rename one (owner/admin only).
 * The id is `br-<slug>` (latin letters, digits, dashes) and immutable —
 * in edit mode it is shown read-only; only the name can change.
 */
export function AdminBranchForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [branchId, setBranchId] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    setLoading(true);
    getBranch(id)
      .then((b) => {
        if (cancelled) return;
        setBranchId(b.id);
        setName(b.name);
      })
      .catch(() => !cancelled && setLoadError('تعذّر تحميل الفرع. جرّب تاني.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  const validate = () => {
    const next = {};
    if (!isEdit) {
      if (!branchId.trim()) next.branchId = 'اكتب معرّف الفرع (مثال: br-cairo).';
      else if (!isValidBranchId(branchId.trim())) {
        next.branchId = 'المعرّف لازم يبدأ بـ br- ويحتوي حروف وأرقام وشرطات بس.';
      }
    }
    if (!name.trim()) next.name = 'اكتب اسم الفرع.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      if (isEdit) {
        await updateBranch(id, { name: name.trim() }, user);
      } else {
        await createBranch({ id: branchId.trim(), name: name.trim() }, user);
      }
      navigate('/admin/branches');
    } catch (err) {
      setErrors(err?.fields ?? {});
      setSubmitError(err?.message ?? 'تعذّر حفظ الفرع. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  /** Suggest a `br-<slug>` id from the Arabic name's latin transliteration. */
  const suggestId = () => {
    const suggested = slugifyBranchId(name);
    if (suggested !== 'br-') setBranchId(suggested);
  };

  if (loading) {
    return (
      <div className="page-head">
        <h1>{isEdit ? 'تعديل فرع' : 'فرع جديد'}</h1>
        <p>بنحمّل البيانات…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <div className="page-head">
          <h1>تعديل فرع</h1>
        </div>
        <Alert variant="error">{loadError}</Alert>
        <Link className="btn btn--secondary" to="/admin/branches">
          ارجع للفروع
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>{isEdit ? 'تعديل فرع' : 'فرع جديد'}</h1>
        <p>
          {isEdit
            ? 'المعرّف ثابت مينفعش يتغيّر — اللي ممكن يتغيّر هو اسم الفرع بس.'
            : 'المعرّف بيبقى br- وبعده حروف إنجليزي صغيرة وأرقام وشرطات، وبيفضل ثابت على طول.'}
        </p>
      </div>

      {submitError && <Alert variant="error">{submitError}</Alert>}

      <form onSubmit={handleSubmit} className="form-grid">
        {isEdit ? (
          <TextField id="branchId" label="معرّف الفرع" value={branchId} disabled ltr hint="المعرّف ثابت مينفعش يتغيّر." />
        ) : (
          <TextField
            id="branchId"
            label="معرّف الفرع"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            error={errors.branchId}
            ltr
            placeholder="br-cairo"
            hint="حروف إنجليزي صغيرة وأرقام وشرطات بس."
            endAdornment={
              <button type="button" className="btn btn--secondary" onClick={suggestId}>
                اقتراح من الاسم
              </button>
            }
          />
        )}
        <TextField
          id="name"
          label="اسم الفرع"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          placeholder="مثال: فرع القاهرة"
        />
        <div className="form-actions">
          <Button type="submit" loading={busy}>
            {isEdit ? 'حفظ التعديلات' : 'إنشاء الفرع'}
          </Button>
          <Link className="btn btn--secondary" to="/admin/branches">
            إلغاء
          </Link>
        </div>
      </form>
    </div>
  );
}
