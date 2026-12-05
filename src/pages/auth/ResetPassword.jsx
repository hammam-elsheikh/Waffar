import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthHeader from '../../components/auth/AuthHeader.jsx';
import Alert from '../../components/common/Alert.jsx';
import Button from '../../components/common/Button.jsx';
import PasswordField from '../../components/common/PasswordField.jsx';
import { useForm } from '../../hooks/useForm.js';
import authService from '../../services/authService.js';
import { MESSAGES, validatePassword } from '../../utils/validators.js';

function validateReset(values) {
  const errors = {};
  const passwordError = validatePassword(values.password);
  if (passwordError) errors.password = passwordError;
  if (!values.confirmPassword) errors.confirmPassword = MESSAGES.required;
  else if (values.confirmPassword !== values.password) errors.confirmPassword = MESSAGES.passwordMismatch;
  return errors;
}

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [status, setStatus] = useState('checking'); // checking | ready | invalid | done
  const [tokenError, setTokenError] = useState('');
  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setTokenError('الرابط ده ناقص. اطلب رابط استرجاع جديد من صفحة نسيت كلمة المرور.');
      setStatus('invalid');
      return undefined;
    }
    authService
      .verifyResetToken(token)
      .then(({ email: ownerEmail }) => {
        if (cancelled) return;
        setEmail(ownerEmail);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setTokenError(err?.message || 'الرابط ده مش صحيح. اطلب رابط جديد.');
        setStatus('invalid');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const form = useForm({
    initialValues: { password: '', confirmPassword: '' },
    validate: validateReset,
  });
  const { values, errors, isSubmitting, handleChange, handleBlur } = form;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setFormError('');
    try {
      await authService.resetPassword({ token, password });
      setStatus('done');
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length > 0) form.setServerErrors(err.fields);
      else setFormError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  if (status === 'checking') {
    return (
      <>
        <AuthHeader title="تعيين كلمة مرور جديدة" subtitle="جارٍ التحقق من الرابط…" />
        <p className="field__hint">ثواني ونتأكد إن الرابط لسه صالح.</p>
      </>
    );
  }

  if (status === 'invalid') {
    return (
      <>
        <AuthHeader title="الرابط ده مش شغّال" subtitle="رابط الاسترجاع صالح لمدة ساعة واحدة وبيستخدم مرة واحدة بس." />
        <Alert variant="error">{tokenError}</Alert>
        <p className="auth-switch">
          <Link to="/forgot-password">اطلب رابط استرجاع جديد</Link>
        </p>
      </>
    );
  }

  if (status === 'done') {
    return (
      <>
        <AuthHeader title="تم تغيير كلمة المرور" subtitle="دلوقتي تقدر تسجّل دخولك بكلمة المرور الجديدة." />
        <Alert variant="success">كلمة المرور اتغيّرت بنجاح.</Alert>
        <p className="auth-switch">
          <Link to="/login">سجّل دخولك</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <AuthHeader title="تعيين كلمة مرور جديدة" subtitle={email ? `للبريد ${email}` : 'اختار كلمة مرور قوية جديدة.'} />

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && <Alert variant="error">{formError}</Alert>}

        <div className="auth-grid-2">
          <PasswordField
            id="password"
            name="password"
            label="كلمة المرور الجديدة"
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
          {isSubmitting ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور الجديدة'}
        </Button>
      </form>

      <p className="auth-switch">
        <Link to="/login">الرجوع لتسجيل الدخول</Link>
      </p>
    </>
  );
}
