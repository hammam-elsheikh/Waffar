/**
 * Admin — users, branches, settings, audit log (Phase 5).
 * Same adapter/fallback pattern as the other services: real API when
 * `VITE_API_URL` is set, mock data otherwise. The mock enforces the same
 * safety rules the server does (owner-only owner role, no self-delete,
 * last-owner protection, used-branch delete refusal, reserved emails).
 *
 * `actor` ({ id, role, ... }) is the signed-in user from `useAuth()`. The
 * API ignores it — the server derives the actor from the session — but the
 * mock needs it to enforce the self/last-owner rules.
 */
import { API_URL, apiRequest } from './api/client.js';
import { MOCK_BRANCHES, MOCK_USERS } from './mockData.js';
import { MOCK_AUDIT_LOG, MOCK_BATCHES, MOCK_PURCHASE_ORDERS, MOCK_SETTINGS } from './mockDashboardData.js';
import { ROLES, ROLE_META } from '../utils/roles.js';
import { countOwners, isLastOwner } from '../utils/admin.js';

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));

const USERS_KEY = 'waffer.mock.adminUsers';
const DELETED_EMAILS_KEY = 'waffer.mock.adminDeletedEmails';
const BRANCHES_KEY = 'waffer.mock.adminBranches';
const SETTINGS_KEY = 'waffer.mock.adminSettings';
const AUDIT_KEY = 'waffer.mock.adminAuditLog';
const PAGE_SIZE = 15;

const OPEN_PO_STATUSES = ['draft', 'sent', 'partially_received'];

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore: the data just will not persist */
  }
}

function publicUser(u) {
  const { password: _password, ...rest } = u;
  return { ...rest };
}

function branchNameFor(branchId, branches) {
  return branches.find((b) => b.id === branchId)?.name ?? null;
}

// ---------------------------------------------------------------------------
// Mock stores (seeded from the frozen mock data on first use)
// ---------------------------------------------------------------------------

function getMockUsers() {
  let users = readJson(USERS_KEY, null);
  if (!users) {
    users = MOCK_USERS.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      branchId: u.branchId ?? null,
      branchName: branchNameFor(u.branchId, MOCK_BRANCHES),
      createdAt: null,
    }));
    writeJson(USERS_KEY, users);
  }
  return users;
}

function getMockDeletedEmails() {
  return readJson(DELETED_EMAILS_KEY, []);
}

function getMockBranches() {
  let branches = readJson(BRANCHES_KEY, null);
  if (!branches) {
    branches = MOCK_BRANCHES.map((b) => ({ ...b }));
    writeJson(BRANCHES_KEY, branches);
  }
  return branches;
}

function getMockSettings() {
  const stored = readJson(SETTINGS_KEY, {});
  return MOCK_SETTINGS.map((s) => ({
    ...s,
    value: stored[s.key] !== undefined ? stored[s.key] : s.value,
    source: stored[s.key] !== undefined ? 'stored' : 'default',
  }));
}

function getMockAuditLog() {
  let logs = readJson(AUDIT_KEY, null);
  if (!logs) {
    logs = MOCK_AUDIT_LOG.map((l) => ({ ...l }));
    writeJson(AUDIT_KEY, logs);
  }
  return logs;
}

function appendMockAudit(actor, action, subjectType, subjectId, metadata = null) {
  const logs = getMockAuditLog();
  const nextId = logs.reduce((max, l) => Math.max(max, Number(l.id) || 0), 0) + 1;
  logs.unshift({
    id: nextId,
    userId: actor?.id ?? null,
    userName: actor?.fullName ?? null,
    userEmail: actor?.email ?? null,
    userBranchId: actor?.branchId ?? null,
    action,
    subjectType,
    subjectId,
    metadata,
    ipAddress: null,
    userAgent: null,
    createdAt: new Date().toISOString(),
  });
  writeJson(AUDIT_KEY, logs);
}

function paginate(items, page) {
  const total = items.length;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), lastPage);
  const start = (currentPage - 1) * PAGE_SIZE;
  return {
    items: items.slice(start, start + PAGE_SIZE),
    pagination: { currentPage, lastPage, perPage: PAGE_SIZE, total },
  };
}

// ---------------------------------------------------------------------------
// Mapping (snake_case API -> camelCase pages)
// ---------------------------------------------------------------------------

function mapUser(u) {
  return {
    id: u.id,
    fullName: u.full_name ?? u.fullName,
    email: u.email,
    role: u.role,
    roleLabel: u.role_label ?? u.roleLabel ?? null,
    branchId: u.branch_id ?? u.branchId ?? null,
    branchName: u.branch_name ?? u.branchName ?? null,
    createdAt: u.created_at ?? u.createdAt ?? null,
    updatedAt: u.updated_at ?? u.updatedAt ?? null,
  };
}

function mapBranch(b) {
  return { id: b.id, name: b.name };
}

function mapSetting(s) {
  return { key: s.key, value: s.value, type: s.type, label: s.label, source: s.source };
}

function mapAuditLog(l) {
  return {
    id: l.id,
    userId: l.user_id ?? l.userId,
    userName: l.user_name ?? l.userName,
    userEmail: l.user_email ?? l.userEmail,
    userBranchId: l.user_branch_id ?? l.userBranchId ?? null,
    action: l.action,
    subjectType: l.subject_type ?? l.subjectType ?? null,
    subjectId: l.subject_id ?? l.subjectId ?? null,
    metadata: l.metadata ?? null,
    ipAddress: l.ip_address ?? l.ipAddress ?? null,
    userAgent: l.user_agent ?? l.userAgent ?? null,
    createdAt: l.created_at ?? l.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

async function getUsersApi({ page = 1, role, branchId } = {}) {
  const params = new URLSearchParams({ page: String(page) });
  if (role) params.set('role', role);
  if (branchId) params.set('branch_id', branchId);
  const data = await apiRequest({ method: 'get', url: `/api/admin/users?${params}` });
  return {
    users: (data.users ?? []).map(mapUser),
    count: data.users_count ?? data.users?.length ?? 0,
    pagination: data.pagination,
  };
}

async function getUsersMock({ page = 1, role, branchId } = {}) {
  await delay();
  let users = getMockUsers().map(publicUser);
  if (role) users = users.filter((u) => u.role === role);
  if (branchId) users = users.filter((u) => u.branchId === branchId);
  const { items, pagination } = paginate(users, page);
  return { users: items, count: users.length, pagination };
}

/** [{ id, fullName, email, role, roleLabel, branchId, branchName, ... }] + pagination */
export async function getUsers(filters) {
  return API_URL ? getUsersApi(filters) : getUsersMock(filters);
}

async function getUserApi(id) {
  const data = await apiRequest({ method: 'get', url: `/api/admin/users/${id}` });
  return mapUser(data.user);
}

async function getUserMock(id) {
  await delay();
  const user = getMockUsers().find((u) => String(u.id) === String(id));
  if (!user) throw new Error('المستخدم ده مش موجود.');
  return publicUser(user);
}

export async function getUser(id) {
  return API_URL ? getUserApi(id) : getUserMock(id);
}

async function createUserApi({ fullName, email, password, confirmPassword, role, branchId }) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/admin/users',
      data: {
        full_name: fullName,
        email,
        password,
        password_confirmation: confirmPassword,
        role,
        branch_id: branchId || null,
      },
    },
    { needsCsrf: true },
  );
  return mapUser(data.user);
}

async function createUserMock({ fullName, email, password, role, branchId }, actor) {
  await delay();
  if (role === ROLES.OWNER && actor?.role !== ROLES.OWNER) {
    throw new Error('دور المالك بيعينه المالك بس.');
  }
  const users = getMockUsers();
  const emailTaken =
    users.some((u) => u.email.toLowerCase() === email.toLowerCase()) ||
    getMockDeletedEmails().some((e) => e.toLowerCase() === email.toLowerCase());
  if (emailTaken) throw new Error('البريد ده مسجّل قبل كده.');
  if (ROLE_META[role]?.requiresBranch && !branchId) throw new Error('الدور ده محتاج فرع.');
  if (!password) throw new Error('اكتب كلمة سر للمستخدم الجديد.');
  const branches = getMockBranches();
  const user = {
    id: `u-mock-${Date.now().toString(36)}`,
    fullName,
    email,
    role,
    branchId: ROLE_META[role]?.requiresBranch ? branchId : null,
    branchName: branchNameFor(branchId, branches),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeJson(USERS_KEY, users);
  appendMockAudit(actor, 'admin.user.created', 'user', user.id, { role });
  return publicUser(user);
}

export async function createUser(input, actor) {
  return API_URL ? createUserApi(input) : createUserMock(input, actor);
}

async function updateUserApi(id, { fullName, email, password, confirmPassword, role, branchId }) {
  const payload = {};
  if (fullName !== undefined) payload.full_name = fullName;
  if (email !== undefined) payload.email = email;
  if (password) {
    payload.password = password;
    payload.password_confirmation = confirmPassword;
  }
  if (role !== undefined) payload.role = role;
  if (branchId !== undefined) payload.branch_id = branchId || null;
  const data = await apiRequest(
    { method: 'put', url: `/api/admin/users/${id}`, data: payload },
    { needsCsrf: true },
  );
  return mapUser(data.user);
}

async function updateUserMock(id, { fullName, email, password, role, branchId }, actor) {
  await delay();
  const users = getMockUsers();
  const user = users.find((u) => String(u.id) === String(id));
  if (!user) throw new Error('المستخدم ده مش موجود.');
  if (role !== undefined && role !== user.role) {
    if (role === ROLES.OWNER && actor?.role !== ROLES.OWNER) {
      throw new Error('دور المالك بيعينه المالك بس.');
    }
    if (String(actor?.id) === String(user.id)) throw new Error('مينفعش تغيّر دورك انت.');
    if (user.role === ROLES.OWNER && role !== ROLES.OWNER && countOwners(users) <= 1) {
      throw new Error('ده آخر مالك في النظام — مينفعش يتغيّر دوره.');
    }
  }
  if (email !== undefined && email.toLowerCase() !== user.email.toLowerCase()) {
    const taken =
      users.some((u) => u.id !== user.id && u.email.toLowerCase() === email.toLowerCase()) ||
      getMockDeletedEmails().some((e) => e.toLowerCase() === email.toLowerCase());
    if (taken) throw new Error('البريد ده مسجّل قبل كده.');
  }
  if (fullName !== undefined) user.fullName = fullName;
  if (email !== undefined) user.email = email;
  if (role !== undefined) {
    user.role = role;
    user.branchId = ROLE_META[role]?.requiresBranch ? branchId || user.branchId : null;
  } else if (branchId !== undefined) {
    user.branchId = ROLE_META[user.role]?.requiresBranch ? branchId : null;
  }
  if (user.branchId) user.branchName = branchNameFor(user.branchId, getMockBranches());
  else user.branchName = null;
  // The mock never stores passwords; a new one is just accepted.
  const changed = [];
  if (fullName !== undefined) changed.push('fullName');
  if (email !== undefined) changed.push('email');
  if (role !== undefined) changed.push('role');
  if (branchId !== undefined) changed.push('branchId');
  if (password) changed.push('password');
  writeJson(USERS_KEY, users);
  appendMockAudit(actor, 'admin.user.updated', 'user', user.id, { changed });
  return publicUser(user);
}

export async function updateUser(id, input, actor) {
  return API_URL ? updateUserApi(id, input) : updateUserMock(id, input, actor);
}

async function deleteUserApi(id) {
  await apiRequest({ method: 'delete', url: `/api/admin/users/${id}` }, { needsCsrf: true });
}

async function deleteUserMock(id, actor) {
  await delay();
  if (String(actor?.id) === String(id)) throw new Error('مينفعش تحذف حسابك انت.');
  const users = getMockUsers();
  const user = users.find((u) => String(u.id) === String(id));
  if (!user) throw new Error('المستخدم ده مش موجود.');
  if (isLastOwner(users, id)) throw new Error('ده آخر مالك في النظام — مينفعش يتمسح.');
  writeJson(
    USERS_KEY,
    users.filter((u) => String(u.id) !== String(id)),
  );
  writeJson(DELETED_EMAILS_KEY, [...getMockDeletedEmails(), user.email]);
  appendMockAudit(actor, 'admin.user.deleted', 'user', user.id);
}

export async function deleteUser(id, actor) {
  return API_URL ? deleteUserApi(id) : deleteUserMock(id, actor);
}

// ---------------------------------------------------------------------------
// Branches
// ---------------------------------------------------------------------------

async function getBranchesApi() {
  const data = await apiRequest({ method: 'get', url: '/api/admin/branches' });
  return (data.branches ?? []).map(mapBranch);
}

async function getBranchesMock() {
  await delay();
  return getMockBranches().map((b) => ({ ...b }));
}

/** [{ id, name }] */
export async function getBranches() {
  return API_URL ? getBranchesApi() : getBranchesMock();
}

async function getBranchApi(id) {
  const data = await apiRequest({ method: 'get', url: `/api/admin/branches/${id}` });
  return mapBranch(data.branch);
}

async function getBranchMock(id) {
  await delay();
  const branch = getMockBranches().find((b) => String(b.id) === String(id));
  if (!branch) throw new Error('الفرع ده مش موجود.');
  return { ...branch };
}

export async function getBranch(id) {
  return API_URL ? getBranchApi(id) : getBranchMock(id);
}

async function createBranchApi({ id, name }) {
  const data = await apiRequest(
    { method: 'post', url: '/api/admin/branches', data: { id, name } },
    { needsCsrf: true },
  );
  return mapBranch(data.branch);
}

async function createBranchMock({ id, name }, actor) {
  await delay();
  if (!/^br-[a-z0-9-]+$/.test(id)) {
    throw new Error('المعرّف لازم يبدأ بـ br- ويحتوي حروف وأرقام وشرطات بس.');
  }
  const branches = getMockBranches();
  if (branches.some((b) => b.id === id)) throw new Error('المعرّف ده مستخدم قبل كده.');
  const branch = { id, name };
  branches.push(branch);
  writeJson(BRANCHES_KEY, branches);
  appendMockAudit(actor, 'admin.branch.created', 'branch', branch.id);
  return { ...branch };
}

export async function createBranch(input, actor) {
  return API_URL ? createBranchApi(input) : createBranchMock(input, actor);
}

async function updateBranchApi(id, { name }) {
  const data = await apiRequest(
    { method: 'put', url: `/api/admin/branches/${id}`, data: { name } },
    { needsCsrf: true },
  );
  return mapBranch(data.branch);
}

async function updateBranchMock(id, { name }, actor) {
  await delay();
  const branches = getMockBranches();
  const branch = branches.find((b) => String(b.id) === String(id));
  if (!branch) throw new Error('الفرع ده مش موجود.');
  branch.name = name;
  writeJson(BRANCHES_KEY, branches);
  appendMockAudit(actor, 'admin.branch.updated', 'branch', branch.id);
  return { ...branch };
}

export async function updateBranch(id, input, actor) {
  return API_URL ? updateBranchApi(id, input) : updateBranchMock(id, input, actor);
}

async function deleteBranchApi(id) {
  await apiRequest({ method: 'delete', url: `/api/admin/branches/${id}` }, { needsCsrf: true });
}

/** Same blockers as the server: users, stock batches, open purchase orders. */
function mockBranchDeleteBlockers(branchId) {
  const blockers = [];
  const users = getMockUsers().filter((u) => u.branchId === branchId).length;
  if (users > 0) blockers.push(`${users} مستخدم`);
  const batches = MOCK_BATCHES.filter((b) => b.branchId === branchId).length;
  if (batches > 0) blockers.push(`${batches} دفعة مخزون`);
  const openOrders = MOCK_PURCHASE_ORDERS.filter(
    (o) => o.branchId === branchId && OPEN_PO_STATUSES.includes(o.status),
  ).length;
  if (openOrders > 0) blockers.push(`${openOrders} طلب شراء مفتوح`);
  return blockers;
}

async function deleteBranchMock(id, actor) {
  await delay();
  const blockers = mockBranchDeleteBlockers(id);
  if (blockers.length > 0) {
    throw new Error(`الفرع ده لسه مستخدم (${blockers.join('، ')}) — مينفعش يتمسح.`);
  }
  const branches = getMockBranches();
  if (!branches.some((b) => String(b.id) === String(id))) throw new Error('الفرع ده مش موجود.');
  writeJson(
    BRANCHES_KEY,
    branches.filter((b) => String(b.id) !== String(id)),
  );
  appendMockAudit(actor, 'admin.branch.deleted', 'branch', id);
}

export async function deleteBranch(id, actor) {
  return API_URL ? deleteBranchApi(id) : deleteBranchMock(id, actor);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

async function getSettingsApi() {
  const data = await apiRequest({ method: 'get', url: '/api/admin/settings' });
  return (data.settings ?? []).map(mapSetting);
}

async function getSettingsMock() {
  await delay();
  return getMockSettings();
}

/** [{ key, value, type, label, source }] — source is 'stored' or 'default'. */
export async function getSettings() {
  return API_URL ? getSettingsApi() : getSettingsMock();
}

async function updateSettingsApi(values) {
  const data = await apiRequest(
    { method: 'put', url: '/api/admin/settings', data: values },
    { needsCsrf: true },
  );
  return (data.settings ?? []).map(mapSetting);
}

async function updateSettingsMock(values) {
  await delay();
  const known = MOCK_SETTINGS.map((s) => s.key);
  const unknown = Object.keys(values).find((k) => !known.includes(k));
  if (unknown) throw new Error('الإعداد ده مش معروف.');
  if (values.variance_tolerance !== undefined && (values.variance_tolerance < 0 || values.variance_tolerance > 1)) {
    throw new Error('نسبة التسامح لازم تكون بين صفر و 1.');
  }
  if (values.session_lifetime_minutes !== undefined && values.session_lifetime_minutes > 10080) {
    throw new Error('مدة الجلسة كبيرة أوي (الحد الأقصى أسبوع).');
  }
  const stored = readJson(SETTINGS_KEY, {});
  Object.entries(values).forEach(([key, value]) => {
    if (value < 0) throw new Error('القيمة مينفعش تكون سالبة.');
    stored[key] = value;
  });
  writeJson(SETTINGS_KEY, stored);
  return getMockSettings();
}

export async function updateSettings(values) {
  return API_URL ? updateSettingsApi(values) : updateSettingsMock(values);
}

// ---------------------------------------------------------------------------
// Audit log (read-only)
// ---------------------------------------------------------------------------

async function getAuditLogApi({ page = 1, userId, branchId, action, dateFrom, dateTo } = {}) {
  const params = new URLSearchParams({ page: String(page) });
  if (userId) params.set('user_id', userId);
  if (branchId) params.set('branch_id', branchId);
  if (action) params.set('action', action);
  if (dateFrom) params.set('date_from', dateFrom);
  if (dateTo) params.set('date_to', dateTo);
  const data = await apiRequest({ method: 'get', url: `/api/admin/audit-log?${params}` });
  return {
    logs: (data.audit_logs ?? []).map(mapAuditLog),
    count: data.audit_logs_count ?? data.audit_logs?.length ?? 0,
    pagination: data.pagination,
  };
}

async function getAuditLogMock({ page = 1, userId, branchId, action, dateFrom, dateTo } = {}) {
  await delay();
  let logs = getMockAuditLog().map((l) => ({ ...l }));
  if (userId) logs = logs.filter((l) => String(l.userId) === String(userId));
  if (branchId) logs = logs.filter((l) => l.userBranchId === branchId);
  if (action) logs = logs.filter((l) => l.action === action);
  if (dateFrom) logs = logs.filter((l) => (l.createdAt ?? '').slice(0, 10) >= dateFrom);
  if (dateTo) logs = logs.filter((l) => (l.createdAt ?? '').slice(0, 10) <= dateTo);
  logs.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || Number(b.id) - Number(a.id));
  const { items, pagination } = paginate(logs, page);
  return { logs: items.map(mapAuditLog), count: logs.length, pagination };
}

/** { logs, count, pagination } — newest first. */
export async function getAuditLog(filters) {
  return API_URL ? getAuditLogApi(filters) : getAuditLogMock(filters);
}
