/**
 * Permission matrix (mirrors section 3.2 of the project spec).
 *
 * UI-only helper: use it to decide what to SHOW (menu items, buttons).
 * It is not authorization — the backend enforces access and returns 403.
 */
import { ROLES, ROLE_META, SCOPE } from './roles.js';

export const ACCESS = Object.freeze({
  NONE: 'none',
  VIEW: 'view', // read only
  RECORD: 'record', // view + create, no edit/delete
  APPROVE: 'approve', // view + approve/reject
  EDIT: 'edit', // view + create + update, no delete
  FULL: 'full', // view + create + update + logical delete + approve
});

export const ACTIONS = Object.freeze({
  VIEW: 'view',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  APPROVE: 'approve',
});

const ACTIONS_BY_ACCESS = {
  [ACCESS.NONE]: [],
  [ACCESS.VIEW]: [ACTIONS.VIEW],
  [ACCESS.RECORD]: [ACTIONS.VIEW, ACTIONS.CREATE],
  [ACCESS.APPROVE]: [ACTIONS.VIEW, ACTIONS.APPROVE],
  [ACCESS.EDIT]: [ACTIONS.VIEW, ACTIONS.CREATE, ACTIONS.UPDATE],
  [ACCESS.FULL]: [ACTIONS.VIEW, ACTIONS.CREATE, ACTIONS.UPDATE, ACTIONS.DELETE, ACTIONS.APPROVE],
};

export const MODULES = Object.freeze({
  BRANCHES: 'branches',
  USERS: 'users',
  MATERIALS: 'materials',
  SUPPLIERS: 'suppliers',
  PURCHASE_ORDERS: 'purchase_orders',
  RECEIVING: 'receiving',
  INVENTORY: 'inventory',
  STOCK_MOVEMENTS: 'stock_movements',
  STOCK_COUNT: 'stock_count',
  RECIPES: 'recipes',
  MENU_ITEMS: 'menu_items',
  SALES: 'sales',
  WASTE_LOG: 'waste_log',
  WASTE_REVIEW: 'waste_review',
  REPORTS: 'reports',
  AI_INSIGHTS: 'ai_insights',
  SETTINGS: 'settings',
  AUDIT_LOG: 'audit_log',
});

const { NONE, VIEW, RECORD, APPROVE, EDIT, FULL } = ACCESS;

// Column order: owner, branch manager, store keeper, kitchen staff, admin.
const row = (owner, manager, keeper, kitchen, admin) => ({
  [ROLES.OWNER]: owner,
  [ROLES.BRANCH_MANAGER]: manager,
  [ROLES.STORE_KEEPER]: keeper,
  [ROLES.KITCHEN_STAFF]: kitchen,
  [ROLES.ADMIN]: admin,
});

export const PERMISSIONS = Object.freeze({
  [MODULES.BRANCHES]: row(FULL, VIEW, NONE, NONE, FULL),
  [MODULES.USERS]: row(FULL, VIEW, NONE, NONE, FULL),
  [MODULES.MATERIALS]: row(FULL, FULL, EDIT, VIEW, FULL),
  [MODULES.SUPPLIERS]: row(FULL, FULL, VIEW, NONE, FULL),
  [MODULES.PURCHASE_ORDERS]: row(VIEW, FULL, VIEW, NONE, VIEW),
  [MODULES.RECEIVING]: row(VIEW, FULL, FULL, NONE, NONE),
  [MODULES.INVENTORY]: row(VIEW, FULL, FULL, VIEW, VIEW),
  [MODULES.STOCK_MOVEMENTS]: row(VIEW, VIEW, VIEW, NONE, VIEW),
  [MODULES.STOCK_COUNT]: row(VIEW, APPROVE, RECORD, NONE, NONE),
  [MODULES.RECIPES]: row(FULL, FULL, NONE, VIEW, NONE),
  [MODULES.MENU_ITEMS]: row(FULL, FULL, NONE, VIEW, NONE),
  [MODULES.SALES]: row(VIEW, FULL, NONE, NONE, NONE),
  [MODULES.WASTE_LOG]: row(VIEW, FULL, RECORD, RECORD, NONE),
  [MODULES.WASTE_REVIEW]: row(FULL, FULL, NONE, NONE, NONE),
  // Reports: owner = all branches, manager = own branch, store keeper =
  // inventory + expiry reports only. Per-report rules come with the Reports module.
  [MODULES.REPORTS]: row(VIEW, VIEW, VIEW, NONE, NONE),
  [MODULES.AI_INSIGHTS]: row(FULL, FULL, NONE, NONE, NONE),
  [MODULES.SETTINGS]: row(FULL, VIEW, NONE, NONE, FULL),
  [MODULES.AUDIT_LOG]: row(VIEW, VIEW, NONE, NONE, FULL),
});

export function getAccess(role, module) {
  return PERMISSIONS[module]?.[role] ?? NONE;
}

/** can(role, MODULES.WASTE_LOG, ACTIONS.CREATE) */
export function can(role, module, action = ACTIONS.VIEW) {
  return ACTIONS_BY_ACCESS[getAccess(role, module)].includes(action);
}

/** Kitchen staff never see prices, costs or other financial data. */
export const canSeeFinancials = (role) => role !== ROLES.KITCHEN_STAFF;

/** Owner and Admin are not locked to a single branch. */
export const canAccessAllBranches = (role) => ROLE_META[role]?.scope === SCOPE.ALL_BRANCHES;
