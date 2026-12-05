import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, MapPin, User } from 'lucide-react';
import AuthHeader from '../../components/auth/AuthHeader.jsx';
import RoleSelector from '../../components/auth/RoleSelector.jsx';
import Alert from '../../components/common/Alert.jsx';
import Button from '../../components/common/Button.jsx';
import Checkbox from '../../components/common/Checkbox.jsx';
import PasswordField from '../../components/common/PasswordField.jsx';
import SelectField from '../../components/common/SelectField.jsx';
import TextField from '../../components/common/TextField.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useBranches } from '../../hooks/useBranches.js';
import { useForm } from '../../hooks/useForm.js';
import { isPublicRegistrationRole, roleRequiresBranch } from '../../utils/roles.js';
import { MESSAGES, NAME_MIN_LENGTH, isValidEmail, validatePassword } from '../../utils/validators.js';

// Keys follow the on-screen order so the first invalid field gets focus.
function validateRegister(values) {
  const errors = {};
  if (values.fullName.trim().length < NAME_MIN_LENGTH) {
    errors.fullName = values.fullName.trim() ? MESSAGES.nameShort : MESSAGES.required;
  }
  if (!values.email.trim()) errors.email = MESSAGES.required;
  else if (!isValidEmail(values.email)) errors.email = MESSAGES.email;

  if (!isPublicRegistrationRole(values.role)) errors.role = MESSAGES.role;
  else if (roleRequiresBranch(values.role) && !values.branchId) errors.branchId = MESSAGES.branch;

  const passwordError = validatePassword(values.password);
  if (passwordError) errors.password = passwordError;

  if (!values.confirmPassword) errors.confirmPassword = MESSAGES.required;
  else if (values.confirmPassword !== values.password) errors.confirmPassword = MESSAGES.passwordMismatch;

  if (!values.acceptTerms) errors.acceptTerms = MESSAGES.terms;
  return errors;
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { branches, isLoading: branchesLoading, error: branchesError, retry } = useBranches();
  const [formError, setFormError] = useState('');

  const form = useForm({
    initialValues: {
      fullName: '',
      email: '',
      role: '',
      branchId: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
    validate: validateRegister,
  });
  const { values, errors, isSubmitting, handleChange, handleBlur } = form;
  const needsBranch = roleRequiresBranch(values.role);

  const onSubmit = form.handleSubmit(async (data) => {
    setFormError('');
    try {
      await register({
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        role: data.role,
        branchId: needsBranch ? data.branchId : null,
      });
      navigate('/login', { state: { registered: true, email: data.email.trim() } });
    } catch (err) {
      if (err?.fields && Object.keys(err.fields).length > 0) form.setServerErrors(err.fields);
      else setFormError(err?.message || 'حصلت مشكلة غير متوقعة. حاول تاني.');
    }
  });

  return (
    <>
      <AuthHeader title="إنشاء حساب جديد" subtitle="ابدأ تتابع مخزن فرعك وتقلّل الهدر." />

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {formError && <Alert variant="error">{formError}</Alert>}

        <TextField
          id="fullName"
          name="fullName"
          label="الاسم بالكامل"
          icon={User}
          autoComplete="name"
          placeholder="مثال: محمد أحمد"
          value={values.fullName}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.fullName}
          disabled={isSubmitting}
        />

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

        <RoleSelector value={values.role} onChange={handleChange} onBlur={handleBlur} error={errors.role} />

        {needsBranch && (
          <div className="reveal">
            <SelectField
              id="branchId"
              name="branchId"
              label="الفرع"
              icon={MapPin}
              placeholder={branchesLoading ? 'جارٍ تحميل الفروع…' : 'اختار الفرع'}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
              value={values.branchId}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errors.branchId}
              disabled={isSubmitting || branchesLoading}
            />
            {branchesError && (
              <p className="field__hint">
                {branchesError}{' '}
                <button type="button" className="link-btn" onClick={retry}>
                  إعادة المحاولة
                </button>
              </p>
            )}
          </div>
        )}

        <Alert variant="warning">
          الدور اللي بتختاره طلب بس، والإدارة هي اللي بتأكّده. حسابات المالك ومدير النظام بتتعمل بدعوة ومش من هنا.
        </Alert>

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

        <Checkbox
          id="acceptTerms"
          name="acceptTerms"
          checked={values.acceptTerms}
          onChange={handleChange}
          onBlur={handleBlur}
          error={errors.acceptTerms}
          disabled={isSubmitting}
        >
          أوافق على{' '}
          {/* UI only: the terms page is not part of this phase. */}
          <a href="#terms" className="link" onClick={(e) => e.preventDefault()}>
            الشروط والأحكام
          </a>
        </Checkbox>

        <Button type="submit" block loading={isSubmitting}>
          {isSubmitting ? 'جارٍ إنشاء الحساب…' : 'إنشاء الحساب'}
        </Button>
      </form>

      <p className="auth-switch">
        عندك حساب؟ <Link to="/login">سجّل دخولك</Link>
      </p>
    </>
  );
}
