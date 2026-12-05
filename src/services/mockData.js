/**
 * Mock data for the frontend-only phase. DELETE this file (and the mock
 * branches in authService) when the Laravel API is connected.
 * Passwords are fake demo values — never put real credentials in code.
 */
import { ROLES } from '../utils/roles.js';

export const MOCK_BRANCHES = [
  { id: 'br-tanta', name: 'فرع طنطا' },
  { id: 'br-mahalla', name: 'فرع المحلة الكبرى' },
];

export const MOCK_PASSWORD = 'Waffer@123';

export const MOCK_USERS = [
  { id: 'u-1', fullName: 'أحمد المالك', email: 'owner@waffer.test', password: MOCK_PASSWORD, role: ROLES.OWNER, branchId: null },
  { id: 'u-2', fullName: 'منى مدير النظام', email: 'admin@waffer.test', password: MOCK_PASSWORD, role: ROLES.ADMIN, branchId: null },
  { id: 'u-3', fullName: 'خالد مدير الفرع', email: 'manager@waffer.test', password: MOCK_PASSWORD, role: ROLES.BRANCH_MANAGER, branchId: 'br-tanta' },
  { id: 'u-4', fullName: 'سارة أمين المخزن', email: 'keeper@waffer.test', password: MOCK_PASSWORD, role: ROLES.STORE_KEEPER, branchId: 'br-tanta' },
  { id: 'u-5', fullName: 'يوسف المطبخ', email: 'kitchen@waffer.test', password: MOCK_PASSWORD, role: ROLES.KITCHEN_STAFF, branchId: 'br-tanta' },
];

/**
 * Demo invitations (mock only). A real backend emails a signed link with a
 * one-time token; here the tokens are fixed so the flow can be tried locally:
 *   /accept-invite?token=invite-owner-demo
 *   /accept-invite?token=invite-admin-demo
 * Invites expire 7 days after they are first seeded into localStorage.
 */
export const MOCK_INVITES = [
  {
    token: 'invite-owner-demo',
    email: 'owner2@waffer.test',
    fullName: 'أحمد المالك الجديد',
    role: ROLES.OWNER,
    branchId: null,
  },
  {
    token: 'invite-admin-demo',
    email: 'admin2@waffer.test',
    fullName: 'منى مدير النظام الجديد',
    role: ROLES.ADMIN,
    branchId: null,
  },
];
