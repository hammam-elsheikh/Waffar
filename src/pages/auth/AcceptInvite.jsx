import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthHeader from '../../components/auth/AuthHeader.jsx';
import Alert from '../../components/common/Alert.jsx';
import Button from '../../components/common/Button.jsx';
import PasswordField from '../../components/common/PasswordField.jsx';
import { useForm } from '../../hooks/useForm.js';
import authService from '../../services/authService.js';
import { getRoleLabel } from '../../utils/roles.js';
import { MESSAGES, validatePassword } from '../../utils/validators.js';

function validateInvite(values) {
  const errors = {};
  const passwordError = validatePassword(values.password);
  if (passwordError) errors.password = passwordError;
  if (!values.confirmPassword) errors.confirmPassword = MESSAGES.required;
  else if (values.confirmPassword !== values.password) errors.confirmPassword = MESSAGES.passwordMismatch;
  return errors;
}

export default function AcceptInvite() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState('checking'); // checking | ready | invalid | done
  const [inviteError, setInviteError] = useState('');
  const [invite, setInvite] = useState(null);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setInviteError('رابط الدعوة ده ناقص. اطلب دعوة جديدة من إدارة النظام.');
      setStatus('invalid');
      return undefined;
    }
    authService
      .getInvite(token)
      .then((data) => {
        if (cancelled) return;
        setInvite(data);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setInviteError(err?.message || 'رابط الدعوة ده مش صحيح. اطلب دعوة جديدة من إدارة النظام.');
        setStatus('invalid');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const form = useForm({
    initialValues: { password: '', confirmPassword: '' },
    validate: validateInvite,
  });
  const { values, errors, isSubmitting, handleChange, handleBlur } = form;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setFormError('');
    try {
      await authService.acceptInvite({ token, password });
      setStatus('done');
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length > 0) form.setServerErrors(err.fields);
      else setFormError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  if (status === 'checking') {
    return (
      <>
        <AuthHeader title="تفعيل الدعوة" subtitle="جارٍ التحقق من رابط الدعوة…" />
        <p className="field__hint">ثواني ونتأكد إن الدعوة لسه صالحة.</p>
      </>
    );
  }

  if (status === 'invalid') {
    return (
      <>
        <AuthHeader title="الدعوة دي مش شغّالة" subtitle="الدعوة بتستخدم مرة واحدة وصلاحيتها ٧ أيام." />
        <Alert variant="error">{inviteError}</Alert>
        <p className="auth-switch">
          <Link to="/login">الرجوع لتسجيل الدخول</Link>
        </p>
      </>
    );
  }

  if (status === 'done') {
    return (
      <>
        <AuthHeader title="تم تفعيل حسابك" subtitle="دلوقتي تقدر تسجّل دخولك وتبدأ شغلك." />
        <Alert variant="success">حسابك اتفعّل بنجاح.</Alert>
        <p className="auth-switch">
          <Link to="/login">سجّل دخولك</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <AuthHeader title="أهلاً بيك في وَفِّر" subtitle="كمّل تفعيل حسابك بتعيين كلمة مرور." />

      <dl className="invite-card">
        <div>
          <dt>الاسم</dt>
          <dd>{invite.fullName}</dd>
        </div>
        <div>
          <dt>البريد الإلكتروني</dt>
          <dd dir="ltr">{invite.email}</dd>
        </div>
        <div>
          <dt>الدور</dt>
          <dd>{getRoleLabel(invite.role)}</dd>
        </div>
        <div>
          <dt>الفرع</dt>
          <dd>{invite.branchName ?? 'كل الفروع'}</dd>
        </div>
      </dl>

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && <Alert variant="error">{formError}</Alert>}

        <div className="auth-grid-2">
          <PasswordField
            id="password"
            name="password"
            label="كلمة المرور"
            autoComplete="new-password"
            placeholder="٨ حروف على الأقل"
            hint="٨ حروف على الأقل، فيها حروف وأرقام."
            value={values.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.password}
            disabled={isSubmitting}
          />
          <PasswordField
            id="confirmPassword"
            name="confirmPassword"
            label="تأكيد كلمة المرور"
            autoComplete="new-password"
            placeholder="اكتبها تاني"
            value={values.confirmPassword}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.confirmPassword}
            disabled={isSubmitting}
          />
        </div>

        <Button type="submit" block loading={isSubmitting}>
          {isSubmitting ? 'جارٍ تفعيل الحساب…' : 'فعّل حسابي'}
        </Button>
      </form>
    </>
  );
}
