import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { createUser, getBranches, getUser, getUsers, updateUser } from '../../services/adminService.js';
import { ROLE_META, ROLES } from '../../utils/roles.js';
import { countOwners, isLastOwner } from '../../utils/admin.js';
import TextField from '../../components/common/TextField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import Button from '../../components/common/Button.jsx';
import Alert from '../../components/common/Alert.jsx';

/**
 * User form: create a user or edit one (owner/admin only).
 * - Only the owner can assign the owner role — the option is hidden for
 *   an admin actor, and the server 403s/422s it anyway.
 * - Branch is required for branch roles (manager/keeper/kitchen) and
 *   never set for owner/admin.
 * - Editing your own account: the role field is locked (no self-demote).
 * - The last owner cannot be demoted: the role field is locked with a note.
 */
export function AdminUserForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState(ROLES.STORE_KEEPER);
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);

  const isSelf = isEdit && String(id) === String(user?.id);
  const targetIsLastOwner = useMemo(
    () => (isEdit ? isLastOwner(allUsers, id) : false),
    [isEdit, allUsers, id],
  );
  const roleLocked = isSelf || targetIsLastOwner;
  const roleLockedReason = isSelf
    ? 'مينفعش تغيّر دورك انت.'
    : 'ده آخر مالك في النظام — مينفعش يتغيّر دوره. ضيف مالك تاني الأول.';
  const roleNeedsBranch = ROLE_META[role]?.requiresBranch ?? false;

  // Only the owner may assign the owner role.
  const roleOptions = Object.values(ROLES)
    .filter((r) => r !== ROLES.OWNER || user?.role === ROLES.OWNER)
    .map((r) => ({ value: r, label: ROLE_META[r].labelAr }));

  useEffect(() => {
    let cancelled = false;
    getBranches()
      .then((list) => !cancelled && setBranches(list))
      .catch(() => !cancelled && setBranches([]));
    getUsers({ page: 1 })
      .then(({ users }) => !cancelled && setAllUsers(users))
      .catch(() => !cancelled && setAllUsers([]));
    if (!isEdit) return undefined;
    setLoading(true);
    getUser(id)
      .then((u) => {
        if (cancelled) return;
        setFullName(u.fullName);
        setEmail(u.email);
        setRole(u.role);
        setBranchId(u.branchId ?? '');
      })
      .catch(() => !cancelled && setLoadError('تعذّر تحميل المستخدم. جرّب تاني.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const validate = () => {
    const next = {};
    if (!fullName.trim()) next.fullName = 'اكتب اسم المستخدم.';
    if (!email.trim()) next.email = 'اكتب البريد الإلكتروني.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'اكتب بريد إلكتروني صحيح.';
    if (!isEdit && !password) next.password = 'اكتب كلمة سر للمستخدم الجديد.';
    if (password && password !== confirmPassword) next.confirmPassword = 'كلمتا السر مش متطابقتين.';
    if (!role) next.role = 'اختار دور للمستخدم.';
    if (roleNeedsBranch && !branchId) next.branchId = 'الدور ده محتاج فرع.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        branchId: roleNeedsBranch ? branchId : null,
      };
      if (password) {
        payload.password = password;
        payload.confirmPassword = confirmPassword;
      }
      if (isEdit) {
        // The role is locked for self / last owner — don't send it.
        if (roleLocked) delete payload.role;
        await updateUser(id, payload, user);
      } else {
        await createUser(payload, user);
      }
      navigate('/admin/users');
    } catch (err) {
      setErrors(err?.fields ?? {});
      setSubmitError(err?.message ?? 'تعذّر حفظ المستخدم. حاول تاني.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page-head">
        <h1>{isEdit ? 'تعديل مستخدم' : 'مستخدم جديد'}</h1>
        <p>بنحمّل البيانات…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <div className="page-head">
          <h1>تعديل مستخدم</h1>
        </div>
        <Alert variant="error">{loadError}</Alert>
        <Link className="btn btn--secondary" to="/admin/users">
          ارجع للمستخدمين
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>{isEdit ? 'تعديل مستخدم' : 'مستخدم جديد'}</h1>
        <p>
          {isEdit
            ? 'عدّل بيانات الحساب. سيب كلمة السر فاضية لو مش عايز تغيّرها.'
            : 'حساب جديد ببريد وكلمة سر ودور. البريد لازم يكون فريد — حتى لو حساب محذوف كان بيستخدمه.'}
        </p>
      </div>

      {submitError && <Alert variant="error">{submitError}</Alert>}
      {countOwners(allUsers) <= 1 && (
        <Alert variant="warning">
          فيه مالك واحد بس في النظام. ضيف مالك تاني قبل ما تغيّر دور المالك الحالي أو تحذفه.
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="form-grid">
        <TextField
          id="fullName"
          label="الاسم الكامل"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.fullName}
          placeholder="مثال: سارة أمين المخزن"
        />
        <TextField
          id="email"
          label="البريد الإلكتروني"
          type="email"
          ltr
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          placeholder="name@waffer.test"
        />
        <TextField
          id="password"
          label={isEdit ? 'كلمة سر جديدة (اختياري)' : 'كلمة السر'}
          type="password"
          ltr
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          hint={isEdit ? 'سيبها فاضية لو مش عايز تغيّر كلمة السر الحالية.' : undefined}
        />
        <TextField
          id="confirmPassword"
          label="تأكيد كلمة السر"
          type="password"
          ltr
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
        />
        <SelectField
          id="role"
          label="الدور"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          options={roleOptions}
          error={errors.role}
          hint={roleLocked ? roleLockedReason : user?.role !== ROLES.OWNER ? 'دور المالك بيعينه المالك بس — مش ظاهر هنا لأنك مدير نظام.' : undefined}
          disabled={roleLocked}
        />
        {roleNeedsBranch && (
          <SelectField
            id="branchId"
            label="الفرع"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            options={branches.map((b) => ({ value: b.id, label: b.name }))}
            error={errors.branchId}
            placeholder="اختار الفرع"
          />
        )}
        <div className="form-actions">
          <Button type="submit" loading={busy}>
            {isEdit ? 'حفظ التعديلات' : 'إنشاء المستخدم'}
          </Button>
          <Link className="btn btn--secondary" to="/admin/users">
            إلغاء
          </Link>
        </div>
      </form>
    </div>
  );
}
