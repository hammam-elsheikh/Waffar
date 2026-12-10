/**
 * Navigation — single source of truth for sidebar / bottom nav / quick actions.
 * Items are filtered by the permission matrix (`utils/permissions.js`); the
 * backend still enforces access. Icons are Lucide components.
 * Routes that land in a later phase render the ComingSoon page for now.
 */
import { BarChart3, Boxes, Building2, ClipboardList, History, Home, LayoutDashboard, Package, ReceiptText, Settings, ShoppingCart, Trash2, Users, UtensilsCrossed } from 'lucide-react';
import { ACTIONS, MODULES, can } from './permissions.js';
import { getHomePath } from './roles.js';

export const NAV_ITEMS = Object.freeze([
  { id: 'home', label: 'الرئيسية', icon: Home, to: (role) => getHomePath(role), module: null },
  { id: 'inventory', label: 'المخزون', icon: Boxes, to: () => '/inventory', module: MODULES.INVENTORY },
  { id: 'purchases', label: 'المشتريات', icon: ShoppingCart, to: () => '/purchases', module: MODULES.PURCHASE_ORDERS },
  { id: 'menu', label: 'المنيو', icon: UtensilsCrossed, to: () => '/menu', module: MODULES.MENU_ITEMS },
  { id: 'sales', label: 'المبيعات', icon: ReceiptText, to: () => '/sales', module: MODULES.SALES },
  { id: 'reports', label: 'التقارير', icon: BarChart3, to: () => '/reports', module: MODULES.REPORTS },
  { id: 'waste', label: 'الهدر والتقارير', icon: Trash2, to: () => '/waste', module: MODULES.WASTE_LOG },
  { id: 'counts', label: 'الجرد', icon: ClipboardList, to: () => '/stock-counts', module: MODULES.STOCK_COUNT },
  { id: 'users', label: 'المستخدمين', icon: Users, to: () => '/admin/users', module: MODULES.USERS },
  { id: 'branches', label: 'الفروع', icon: Building2, to: () => '/admin/branches', module: MODULES.BRANCHES },
  { id: 'audit-log', label: 'سجل التدقيق', icon: History, to: () => '/admin/audit-log', module: MODULES.AUDIT_LOG },
  { id: 'settings', label: 'الإعدادات', icon: Settings, to: () => '/admin/settings', module: MODULES.SETTINGS },
]);

/** Sidebar items the role may see (dashboard icon for the home entry). */
export function getNavItems(role) {
  return NAV_ITEMS.filter((item) => !item.module || can(role, item.module, ACTIONS.VIEW)).map((item) => ({
    ...item,
    icon: item.id === 'home' ? LayoutDashboard : item.icon,
    to: item.to(role),
  }));
}

/** Mobile bottom nav: home, inventory, purchases + "more" opens the menu sheet. */
export function getBottomNavItems(role) {
  return getNavItems(role).filter((item) => ['home', 'inventory', 'purchases'].includes(item.id));
}

/** Quick actions in the "+" sheet, filtered by what the role may create. */
export const QUICK_ACTIONS = Object.freeze([
  { id: 'receive', label: 'استلام بضاعة', hint: 'سجّل اللي وصل من المورد', icon: Package, to: '/receiving', module: MODULES.RECEIVING },
  { id: 'sale', label: 'تسجيل بيع', hint: 'سجّل مبيعات طبق', icon: ReceiptText, to: '/sales/new', module: MODULES.SALES },
  { id: 'waste', label: 'تسجيل هدر', hint: 'خامة اتلفت أو انتهت', icon: Trash2, to: '/waste/new', module: MODULES.WASTE_LOG },
  { id: 'count', label: 'بدء جرد', hint: 'عدّ المخزن وقارنه', icon: ClipboardList, to: '/stock-count/new', module: MODULES.STOCK_COUNT },
]);

export function getQuickActions(role) {
  return QUICK_ACTIONS.filter((action) => can(role, action.module, ACTIONS.CREATE));
}
