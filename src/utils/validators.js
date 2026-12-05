export const PASSWORD_MIN_LENGTH = 8;
export const NAME_MIN_LENGTH = 3;

export const MESSAGES = Object.freeze({
  required: 'الحقل ده مطلوب',
  email: 'اكتب بريد إلكتروني صحيح، زي name@example.com',
  nameShort: 'اكتب اسمك بالكامل (٣ حروف على الأقل)',
  passwordShort: 'كلمة المرور لازم تكون ٨ حروف على الأقل',
  passwordWeak: 'كلمة المرور لازم فيها حروف وأرقام',
  passwordMismatch: 'كلمتا المرور مش متطابقتين',
  role: 'اختار دورك في الفرع',
  branch: 'اختار الفرع اللي بتشتغل فيه',
  terms: 'لازم توافق على الشروط والأحكام عشان تكمّل',
});

export const isValidEmail = (value = '') => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

/** Returns an error message, or null when the password is acceptable. */
export function validatePassword(password = '') {
  if (!password) return MESSAGES.required;
  if (password.length < PASSWORD_MIN_LENGTH) return MESSAGES.passwordShort;
  const hasLetter = /[A-Za-z\u0600-\u06FF]/.test(password);
  const hasDigit = /\d/.test(password);
  return hasLetter && hasDigit ? null : MESSAGES.passwordWeak;
}
