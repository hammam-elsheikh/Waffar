import { useState } from 'react';
import { Link } from 'react-router-dom';
import { User } from 'lucide-react';
import Alert from '../../components/common/Alert.jsx';
import Button from '../../components/common/Button.jsx';
import PasswordField from '../../components/common/PasswordField.jsx';
import TextField from '../../components/common/TextField.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useForm } from '../../hooks/useForm.js';
import { getHomePath, getRoleLabel } from '../../utils/roles.js';
import { MESSAGES, NAME_MIN_LENGTH, validatePassword } from '../../utils/validators.js';

function validateName(values) {
  const errors = {};
  if (values.fullName.trim().length < NAME_MIN_LENGTH) {
    errors.fullName = values.fullName.trim() ? MESSAGES.nameShort : MESSAGES.required;
  }
  return errors;
}

function validatePasswordChange(values) {
  const errors = {};
  if (!values.currentPassword) errors.currentPassword = MESSAGES.required;
  const passwordError = validatePassword(values.password);
  if (passwordError) errors.password = passwordError;
  if (!values.confirmPassword) errors.confirmPassword = MESSAGES.required;
  else if (values.confirmPassword !== values.password) errors.confirmPassword = MESSAGES.passwordMismatch;
  return errors;
}

export default function Profile() {
  const { user, updateProfile, changePassword } = useAuth();
  const [nameNotice, setNameNotice] = useState('');
  const [nameError, setNameError] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const nameForm = useForm({ initialValues: { fullName: user.fullName }, validate: validateName });
  const passwordForm = useForm({
    initialValues: { currentPassword: '', password: '', confirmPassword: '' },
    validate: validatePasswordChange,
  });

  const onNameSubmit = nameForm.handleSubmit(async ({ fullName }) => {
    setNameError('');
    setNameNotice('');
    try {
      await updateProfile({ fullName });
      setNameNotice('تم حفظ الاسم الجديد.');
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length > 0) nameForm.setServerErrors(err.fields);
      else setNameError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  const onPasswordSubmit = passwordForm.handleSubmit(async ({ currentPassword, password }) => {
    setPasswordError('');
    setPasswordNotice('');
    try {
      await changePassword({ currentPassword, password });
      passwordForm.setValue('currentPassword', '');
      passwordForm.setValue('password', '');
      passwordForm.setValue('confirmPassword', '');
      setPasswordNotice('تم تغيير كلمة المرور بنجاح.');
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length > 0) passwordForm.setServerErrors(err.fields);
      else setPasswordError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  return (
    <main className="session-page">
      <section className="session-card session-card--wide">
        <h1>ملفي الشخصي</h1>

        <dl>
          <div>
            <dt>البريد الإلكتروني</dt>
            <dd dir="ltr">{user.email}</dd>
          </div>
          <div>
            <dt>الدور</dt>
            <dd>{getRoleLabel(user.role)}</dd>
          </div>
          <div>
            <dt>الفرع</dt>
            <dd>{user.branchName ?? 'كل الفروع'}</dd>
          </div>
        </dl>

        <form className="auth-form" onSubmit={onNameSubmit} noValidate>
          {nameNotice && <Alert variant="success">{nameNotice}</Alert>}
          {nameError && <Alert variant="error">{nameError}</Alert>}
          <TextField
            id="fullName"
            name="fullName"
            label="الاسم بالكامل"
            icon={User}
            autoComplete="name"
            value={nameForm.values.fullName}
            onChange={nameForm.handleChange}
            onBlur={nameForm.handleBlur}
            error={nameForm.errors.fullName}
            disabled={nameForm.isSubmitting}
          />
          <Button type="submit" variant="outline" block loading={nameForm.isSubmitting}>
            {nameForm.isSubmitting ? 'جارٍ الحفظ…' : 'حفظ الاسم'}
          </Button>
        </form>

        <hr className="profile-divider" />

        <form className="auth-form" onSubmit={onPasswordSubmit} noValidate>
          <h2>تغيير كلمة المرور</h2>
          {passwordNotice && <Alert variant="success">{passwordNotice}</Alert>}
          {passwordError && <Alert variant="error">{passwordError}</Alert>}
          <PasswordField
            id="currentPassword"
            name="currentPassword"
            label="كلمة المرور الحالية"
            autoComplete="current-password"
            placeholder="••••••••"
            value={passwordForm.values.currentPassword}
            onChange={passwordForm.handleChange}
            onBlur={passwordForm.handleBlur}
            error={passwordForm.errors.currentPassword}
            disabled={passwordForm.isSubmitting}
          />
          <div className="auth-grid-2">
            <PasswordField
              id="password"
              name="password"
              label="كلمة المرور الجديدة"
              autoComplete="new-password"
              placeholder="٨ حروف على الأقل"
              hint="٨ حروف على الأقل، فيها حروف وأرقام."
              value={passwordForm.values.password}
              onChange={passwordForm.handleChange}
              onBlur={passwordForm.handleBlur}
              error={passwordForm.errors.password}
              disabled={passwordForm.isSubmitting}
            />
            <PasswordField
              id="confirmPassword"
              name="confirmPassword"
              label="تأكيد كلمة المرور"
              autoComplete="new-password"
              placeholder="اكتبها تاني"
              value={passwordForm.values.confirmPassword}
              onChange={passwordForm.handleChange}
              onBlur={passwordForm.handleBlur}
              error={passwordForm.errors.confirmPassword}
              disabled={passwordForm.isSubmitting}
            />
          </div>
          <Button type="submit" variant="outline" block loading={passwordForm.isSubmitting}>
            {passwordForm.isSubmitting ? 'جارٍ التغيير…' : 'تغيير كلمة المرور'}
          </Button>
        </form>

        <p className="auth-switch">
          <Link to={user ? getHomePath(user.role) : '/login'}>الرجوع للوحة الرئيسية</Link>
        </p>
      </section>
    </main>
  );
}
