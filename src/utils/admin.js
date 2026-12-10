/**
 * Admin helpers — pure rules for the admin pages (Phase 5).
 * Business rules live here; the service only moves data.
 */
import { ROLES } from './roles.js';

/** Setting keys, in the order the settings page shows them. */
export const SETTING_KEYS = Object.freeze([
  'waste_auto_approve_limit',
  'variance_tolerance',
  'session_lifetime_minutes',
  'low_stock_threshold',
]);

/**
 * Per-setting UI metadata: what it changes, the input kind, and the
 * server-side bounds (mirrors UpdateSettingsRequest — the server re-checks).
 */
export const SETTING_META = Object.freeze({
  waste_auto_approve_limit: {
    explanation: 'أي هدر إجماليه أقل من أو يساوي الرقم ده بيعتمد لوحده أول ما يتسجّل وبيخصم من المخزون على طول. الأكبر من كده بيستنى مراجعة المالك أو مدير الفرع.',
    inputType: 'number',
    step: 1,
    min: 0,
    unit: 'جنيه',
  },
  variance_tolerance: {
    explanation: 'الفرق بين العدّ الفعلي والمتوقع في الجرد بيتعلم «خارج الحد» لما يتعدى النسبة دي. 0.03 معناها 3%.',
    inputType: 'number',
    step: 0.01,
    min: 0,
    max: 1,
    unit: 'نسبة (0.03 = 3%)',
  },
  session_lifetime_minutes: {
    explanation: 'مدة الجلسة قبل ما المستخدم يحتاج يسجّل دخول تاني. بتتطبق على الجلسات الجديدة بس.',
    inputType: 'number',
    step: 1,
    min: 0,
    max: 10080,
    unit: 'دقيقة',
  },
  low_stock_threshold: {
    explanation: 'القيمة الافتراضية اللي بتتقترح كحد أدنى لما تتضاف خامة جديدة. الخامات الموجودة ليها حد خاص بيها.',
    inputType: 'number',
    step: 0.5,
    min: 0,
    unit: 'كمية',
  },
});

/** Arabic labels for the audit actions the system writes. */
const AUDIT_ACTION_LABELS = Object.freeze({
  'auth.login': 'تسجيل دخول',
  'auth.logout': 'تسجيل خروج',
  'auth.register': 'تسجيل حساب جديد',
  'auth.password.changed': 'تغيير كلمة السر',
  'auth.profile.updated': 'تحديث الملف الشخصي',
  'auth.password_reset.requested': 'طلب إعادة تعيين كلمة السر',
  'auth.password_reset.completed': 'إعادة تعيين كلمة السر',
  'auth.invite.accepted': 'قبول دعوة',
  'admin.user.created': 'إنشاء مستخدم',
  'admin.user.updated': 'تعديل مستخدم',
  'admin.user.deleted': 'حذف مستخدم',
  'admin.branch.created': 'إنشاء فرع',
  'admin.branch.updated': 'تعديل فرع',
  'admin.branch.deleted': 'حذف فرع',
  'admin.settings.updated': 'تعديل الإعدادات',
  'inventory.purchase_order.created': 'إنشاء طلب شراء',
  'inventory.purchase_order.sent': 'إرسال طلب شراء',
  'inventory.purchase_order.updated': 'تعديل طلب شراء',
  'inventory.purchase_order.deleted': 'حذف طلب شراء',
  'inventory.receipt.created': 'استلام بضاعة',
  'inventory.ingredient.created': 'إضافة خامة',
  'inventory.ingredient.updated': 'تعديل خامة',
  'inventory.ingredient.deleted': 'حذف خامة',
  'inventory.supplier.created': 'إضافة مورّد',
  'inventory.supplier.updated': 'تعديل مورّد',
  'inventory.supplier.deleted': 'حذف مورّد',
  'waste.logged': 'تسجيل هدر',
  'waste.approved': 'اعتماد هدر',
  'waste.rejected': 'رفض هدر',
  'count.created': 'إنشاء جرد',
  'count.submitted': 'إرسال جرد للاعتماد',
  'count.approved': 'اعتماد جرد',
  'count.deleted': 'حذف جرد',
});

/** Human label for an audit action; unknown actions show as-is. */
export function auditActionLabel(action) {
  if (AUDIT_ACTION_LABELS[action]) return AUDIT_ACTION_LABELS[action];
  if (action.startsWith('inventory.')) return 'تعديل مخزون';
  if (action.startsWith('sales.')) return 'مبيعات';
  if (action.startsWith('menu.')) return 'منيو';
  if (action.startsWith('auth.')) return 'دخول / حساب';
  return action;
}

/** Minimal Arabic → latin transliteration so an Arabic branch name can suggest an id. */
const ARABIC_TO_LATIN = Object.freeze({
  ا: 'a', أ: 'a', إ: 'i', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'g', ح: 'h',
  خ: 'kh', د: 'd', ذ: 'th', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd',
  ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm',
  ن: 'n', ه: 'h', و: 'w', ي: 'y', ى: 'a', ة: 'a', ء: 'a', ئ: 'y', ؤ: 'w',
});

/** `br-<slug>`: lowercase latin letters, digits and dashes only. */
export function slugifyBranchId(text) {
  const transliterated = String(text ?? '')
    .split('')
    .map((ch) => ARABIC_TO_LATIN[ch] ?? ch)
    .join('');
  return `br-${transliterated
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 45)}`;
}

export function isValidBranchId(id) {
  return /^br-[a-z0-9-]+$/.test(String(id ?? ''));
}

/** How many owners are in the list (the last one can never go). */
export function countOwners(users) {
  return users.filter((u) => u.role === ROLES.OWNER).length;
}

export function isLastOwner(users, userId) {
  const user = users.find((u) => String(u.id) === String(userId));
  return Boolean(user) && user.role === ROLES.OWNER && countOwners(users) <= 1;
}
