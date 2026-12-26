import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import AuthHeader from '../../components/auth/AuthHeader.jsx';
import Alert from '../../components/common/Alert.jsx';
import Button from '../../components/common/Button.jsx';
import Checkbox from '../../components/common/Checkbox.jsx';
import PasswordField from '../../components/common/PasswordField.jsx';
import TextField from '../../components/common/TextField.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useForm } from '../../hooks/useForm.js';
import { SESSION_EXPIRED_FLAG } from '../../context/AuthContext.jsx';
import { MOCK_PASSWORD } from '../../services/mockData.js';
import { getHomePath } from '../../utils/roles.js';
import { MESSAGES, isValidEmail } from '../../utils/validators.js';

function validateLogin(values) {
  const errors = {};
  if (!values.email.trim()) errors.email = MESSAGES.required;
  else if (!isValidEmail(values.email)) errors.email = MESSAGES.email;
  if (!values.password) errors.password = MESSAGES.required;
  return errors;
}

// Seeded demo accounts (same password in the backend seeder and the mock
// data) so portfolio visitors can try every role without registering.
const DEMO_ACCOUNTS = [
  ['owner@waffer.test', 'المالك'],
  ['manager@waffer.test', 'مدير الفرع'],
  ['keeper@waffer.test', 'أمين المخزن'],
  ['kitchen@waffer.test', 'موظف المطبخ'],
  ['admin@waffer.test', 'مدير النظام'],
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState(() => {
    // Shown once after an automatic logout when the session expired.
    try {
      if (sessionStorage.getItem(SESSION_EXPIRED_FLAG)) {
        sessionStorage.removeItem(SESSION_EXPIRED_FLAG);
        return 'انتهت جلستك، سجّل دخولك تاني.';
      }
    } catch {
      /* ignore */
    }
    return '';
  });

  const justRegistered = Boolean(location.state?.registered);

  const form = useForm({
    initialValues: { email: location.state?.email ?? '', password: '', remember: false },
    validate: validateLogin,
  });
  const { values, errors, isSubmitting, handleChange, handleBlur } = form;

  const [demoLoadingEmail, setDemoLoadingEmail] = useState('');

  const performLogin = async (credentials) => {
    setFormError('');
    setNotice('');
    const user = await login(credentials);
    const from = location.state?.from?.pathname;
    navigate(from && from !== '/login' ? from : getHomePath(user.role), { replace: true });
  };

  const onSubmit = form.handleSubmit(async ({ email, password, remember }) => {
    try {
      await performLogin({ email, password, remember });
    } catch (err) {
      setFormError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  const onDemoLogin = async (email) => {
    setDemoLoadingEmail(email);
    try {
      await performLogin({ email, password: MOCK_PASSWORD, remember: false });
    } catch (err) {
      setFormError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
      setDemoLoadingEmail('');
    }
  };

  return (
    <>
      <AuthHeader title="أهلاً بيك تاني" subtitle="سجّل دخولك وكمّل شغلك على المخزن." />

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {justRegistered && !formError && !notice && <Alert variant="success">تم إنشاء الحساب. سجّل دخولك للمتابعة.</Alert>}
        {notice && <Alert variant="info">{notice}</Alert>}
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

        <PasswordField
          id="password"
          name="password"
          label="كلمة المرور"
          autoComplete="current-password"
          placeholder="••••••••"
          value={values.password}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.password}
          disabled={isSubmitting}
        />

        <div className="auth-row">
          <Checkbox id="remember" name="remember" checked={values.remember} onChange={handleChange} disabled={isSubmitting}>
            فاكرني على الجهاز ده
          </Checkbox>
          <Link className="link" to="/forgot-password">
            نسيت كلمة المرور؟
          </Link>
        </div>

        <Button type="submit" block loading={isSubmitting}>
          {isSubmitting ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
        </Button>
      </form>

      <p className="auth-switch">
        لسه معندكش حساب؟ <Link to="/register">إنشاء حساب</Link>
      </p>

      <section className="demo-login" aria-label="حسابات تجريبية">
        <p className="demo-login__title">أو جرّب بحساب تجريبي — دخول بضغطة واحدة</p>
        <div className="demo-login__grid">
          {DEMO_ACCOUNTS.map(([email, label]) => (
            <button
              key={email}
              type="button"
              className="demo-login__btn"
              onClick={() => onDemoLogin(email)}
              disabled={isSubmitting || Boolean(demoLoadingEmail)}
            >
              {demoLoadingEmail === email ? 'جارٍ الدخول…' : label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
