/**
 * Roles — single source of truth for the frontend.
 *
 * IMPORTANT: this file drives UI only (labels, which roles appear in the
 * registration form, whether a branch is needed). It is NOT security.
 * The backend must re-check role, branch and permissions on every request
 * and answer 403 when they do not match.
 */

export const ROLES = Object.freeze({
  OWNER: 'owner',
  BRANCH_MANAGER: 'branch_manager',
  STORE_KEEPER: 'store_keeper',
  KITCHEN_STAFF: 'kitchen_staff',
  ADMIN: 'admin',
});

export const SCOPE = Object.freeze({ ALL_BRANCHES: 'all_branches', OWN_BRANCH: 'own_branch' });
export const CREATION = Object.freeze({ PUBLIC: 'public', INVITATION: 'invitation', ADMIN_ONLY: 'admin_only' });

export const ROLE_META = Object.freeze({
  [ROLES.OWNER]: {
    labelAr: 'المالك',
    labelEn: 'Owner',
    description: 'يتابع كل الفروع والتقارير ونتائج الذكاء الاصطناعي.',
    scope: SCOPE.ALL_BRANCHES,
    requiresBranch: false,
    creation: CREATION.INVITATION,
  },
  [ROLES.BRANCH_MANAGER]: {
    labelAr: 'مدير الفرع',
    labelEn: 'Branch Manager',
    description: 'يدير فرعه: طلبات الشراء، مراجعة الهدر، اعتماد الجرد.',
    scope: SCOPE.OWN_BRANCH,
    requiresBranch: true,
    creation: CREATION.PUBLIC,
  },
  [ROLES.STORE_KEEPER]: {
    labelAr: 'أمين المخزن',
    labelEn: 'Store Keeper',
    description: 'استلام البضاعة والمخزون والجرد وانتهاء الصلاحية.',
    scope: SCOPE.OWN_BRANCH,
    requiresBranch: true,
    creation: CREATION.PUBLIC,
  },
  [ROLES.KITCHEN_STAFF]: {
    labelAr: 'موظف المطبخ',
    labelEn: 'Kitchen Staff',
    description: 'تسجيل الهدر ومشاهدة الوصفات من غير أي أسعار.',
    scope: SCOPE.OWN_BRANCH,
    requiresBranch: true,
    creation: CREATION.PUBLIC,
  },
  [ROLES.ADMIN]: {
    labelAr: 'مدير النظام',
    labelEn: 'Admin',
    description: 'إدارة المستخدمين والفروع وإعدادات النظام.',
    scope: SCOPE.ALL_BRANCHES,
    requiresBranch: false,
    creation: CREATION.ADMIN_ONLY,
  },
});

/** Roles that may appear in the PUBLIC registration form. Owner/Admin never do. */
export const PUBLIC_REGISTRATION_ROLES = Object.freeze(
  Object.values(ROLES).filter((role) => ROLE_META[role].creation === CREATION.PUBLIC),
);

export const isPublicRegistrationRole = (role) => PUBLIC_REGISTRATION_ROLES.includes(role);
export const roleRequiresBranch = (role) => Boolean(ROLE_META[role]?.requiresBranch);
export const getRoleLabel = (role) => ROLE_META[role]?.labelAr ?? role;

/**
 * Where a signed-in user lands — one dashboard per role.
 * Admin has no dedicated dashboard yet (Phase 5); the owner dashboard shows
 * all branches, so it is the closest home for now.
 */
export const getHomePath = (role) => {
  switch (role) {
    case ROLES.OWNER:
    case ROLES.ADMIN:
      return '/dashboard/owner';
    case ROLES.BRANCH_MANAGER:
      return '/dashboard/manager';
    case ROLES.STORE_KEEPER:
      return '/dashboard/keeper';
    case ROLES.KITCHEN_STAFF:
      return '/dashboard/kitchen';
    default:
      return '/dashboard/manager';
  }
};
