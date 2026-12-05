/**
 * Auth service — MOCK implementation.
 *
 * The rest of the app only talks to the functions exported here, so moving to
 * the real Laravel API means rewriting THIS file only. Contract:
 *
 *   login({ email, password, remember })  -> { user }          // throws AuthError
 *   register({ fullName, email, password, role, branchId })    // throws AuthError
 *   logout()                              -> void
 *   getSession()                          -> { user } | null   // sync, from storage
 *   getBranches()                         -> [{ id, name }]
 *
 * Real API note: prefer an httpOnly cookie session (e.g. Laravel Sanctum) over
 * a token in web storage. Here only basic, non-secret user info is stored.
 */
import { MOCK_BRANCHES, MOCK_USERS } from './mockData.js';
import { AUTH_ERROR, AuthError } from './authErrors.js';
import { isPublicRegistrationRole, roleRequiresBranch } from '../utils/roles.js';
import { PASSWORD_MIN_LENGTH, isValidEmail } from '../utils/validators.js';

const SESSION_KEY = 'waffer.session';
const MOCK_USERS_KEY = 'waffer.mock.users';
const REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // "remember me": 7 days
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // otherwise: 8 hours, tab-scoped

const delay = (ms = 700) => new Promise((resolve) => setTimeout(resolve, ms));
const normalizeEmail = (email) => email.trim().toLowerCase();

/* ---------- safe storage helpers (storage can be blocked or full) ---------- */
function read(storage, key) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function write(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore: the session just will not persist */
  }
}
function remove(storage, key) {
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/* ---------- mock "database" ---------- */
const getUsers = () => [...MOCK_USERS, ...(read(localStorage, MOCK_USERS_KEY) ?? [])];
const saveRegisteredUser = (user) => {
  const existing = read(localStorage, MOCK_USERS_KEY) ?? [];
  write(localStorage, MOCK_USERS_KEY, [...existing, user]);
};

const toPublicUser = ({ id, fullName, email, role, branchId }) => {
  const branch = MOCK_BRANCHES.find((b) => b.id === branchId);
  return { id, fullName, email, role, branchId: branchId ?? null, branchName: branch?.name ?? null };
};

/* ---------- public API ---------- */
export async function login({ email, password, remember = false }) {
  await delay();
  const found = getUsers().find((u) => u.email === normalizeEmail(email));
  if (!found || found.password !== password) {
    throw new AuthError(AUTH_ERROR.INVALID_CREDENTIALS, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }

  const user = toPublicUser(found);
  const session = { user, expiresAt: Date.now() + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS) };

  // Only one place holds the session at a time.
  remove(localStorage, SESSION_KEY);
  remove(sessionStorage, SESSION_KEY);
  write(remember ? localStorage : sessionStorage, SESSION_KEY, session);

  return { user };
}

export async function register({ fullName, email, password, role, branchId }) {
  await delay(900);

  // These checks mimic what the backend must enforce on its own.
  if (!isPublicRegistrationRole(role)) {
    throw new AuthError(
      AUTH_ERROR.ROLE_NOT_ALLOWED,
      'الدور ده مينفعش يتسجّل من الصفحة العامة. حسابه بيتعمل بدعوة من إدارة النظام.',
      { role: 'دور غير متاح للتسجيل' },
    );
  }
  if (roleRequiresBranch(role) && !MOCK_BRANCHES.some((b) => b.id === branchId)) {
    throw new AuthError(AUTH_ERROR.BRANCH_INVALID, 'الفرع المختار غير صحيح.', { branchId: 'اختار فرع من القائمة' });
  }
  if (!isValidEmail(email) || password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthError(AUTH_ERROR.VALIDATION, 'راجع البيانات المدخلة وحاول تاني.');
  }
  if (getUsers().some((u) => u.email === normalizeEmail(email))) {
    throw new AuthError(AUTH_ERROR.EMAIL_TAKEN, 'البريد ده مسجّل قبل كده.', {
      email: 'البريد ده مسجّل قبل كده. جرّب تسجّل دخول.',
    });
  }

  // Mock only: a real backend hashes the password and never stores it in clear.
  const record = {
    id: `u-${Date.now()}`,
    fullName: fullName.trim(),
    email: normalizeEmail(email),
    password,
    role,
    branchId: branchId || null,
  };
  saveRegisteredUser(record);
  return { user: toPublicUser(record) };
}

export async function logout() {
  await delay(200);
  remove(localStorage, SESSION_KEY);
  remove(sessionStorage, SESSION_KEY);
}

export function getSession() {
  const session = read(sessionStorage, SESSION_KEY) ?? read(localStorage, SESSION_KEY);
  if (!session) return null;
  if (!session.expiresAt || session.expiresAt < Date.now()) {
    remove(localStorage, SESSION_KEY);
    remove(sessionStorage, SESSION_KEY);
    return null;
  }
  return { user: session.user };
}

export async function getBranches() {
  await delay(350);
  return MOCK_BRANCHES;
}

const authService = { login, register, logout, getSession, getBranches };
export default authService;
