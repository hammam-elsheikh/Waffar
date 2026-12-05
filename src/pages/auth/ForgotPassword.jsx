import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import AuthHeader from '../../components/auth/AuthHeader.jsx';
import Alert from '../../components/common/Alert.jsx';
import Button from '../../components/common/Button.jsx';
import TextField from '../../components/common/TextField.jsx';
import { useForm } from '../../hooks/useForm.js';
import authService from '../../services/authService.js';
import { MESSAGES, isValidEmail } from '../../utils/validators.js';

function validateForgot(values) {
  const errors = {};
  if (!values.email.trim()) errors.email = MESSAGES.required;
  else if (!isValidEmail(values.email)) errors.email = MESSAGES.email;
  return errors;
}

export default function ForgotPassword() {
  const [formError, setFormError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [devResetLink, setDevResetLink] = useState('');

  const form = useForm({ initialValues: { email: '' }, validate: validateForgot });
  const { values, errors, isSubmitting, handleChange, handleBlur } = form;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setFormError('');
    try {
      // Always "succeeds": the service never reveals whether the email exists.
      const { resetToken } = await authService.requestPasswordReset(email);
      setSentTo(email.trim());
      // Mock only: there is no email backend yet, so in DEV we show the link
      // the email would have carried. The real API never returns a token.
      if (import.meta.env.DEV && resetToken) {
        setDevResetLink(`/reset-password?token=${resetToken}`);
      }
    } catch (err) {
      setFormError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  if (sentTo) {
    return (
      <>
        <AuthHeader title="اتأكد من بريدك" subtitle="لو البريد ده مسجّل عندنا، هيوصلك رابط استرجاع كلمة المرور." />
        <Alert variant="success">
          بعتنا رابط الاسترجاع إلى <span dir="ltr">{sentTo}</span>. الرابط صالح لمدة ساعة واحدة بس.
        </Alert>
        {devResetLink && (
          <details className="dev-hint">
            <summary>رابط تجريبي (للتطوير فقط — من غير بريد فعلي)</summary>
            <p>
              <Link className="link" to={devResetLink}>
                افتح رابط الاسترجاع
              </Link>
            </p>
          </details>
        )}
        <p className="auth-switch">
          <Link to="/login">الرجوع لتسجيل الدخول</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <AuthHeader title="نسيت كلمة المرور؟" subtitle="اكتب بريدك وهنبعت لك رابط تعيّن بيه كلمة مرور جديدة." />

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && <Alert variant="error">{formError}</Alert>}

        <TextField
          id="email"
          name="email"
          label="البريد الإلكتروني"
          type="email"
          icon={Mail}
          ltr
          autoComplete="email"
          inputMode="email"
          placeholder="name@restaurant.com"
          value={values.email}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.email}
          disabled={isSubmitting}
        />

        <Button type="submit" block loading={isSubmitting}>
          {isSubmitting ? 'جارٍ الإرسال…' : 'ابعت رابط الاسترجاع'}
        </Button>
      </form>

      <p className="auth-switch">
        افتكرت كلمة المرور؟ <Link to="/login">سجّل دخولك</Link>
      </p>
    </>
  );
}
