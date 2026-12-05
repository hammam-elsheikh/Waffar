/**
 * Auth service — MOCK implementation (frontend-only phase).
 *
 * Same contract as the Laravel API implementation (`apiAuthService.js`):
 * the rest of the app only talks to the functions exported here, so moving
 * to the real API means flipping `VITE_API_URL` in `authService.js`.
 *
 *   login({ email, password, remember })       -> { user, expiresAt }
 *   register({ fullName, email, password, role, branchId })
 *   logout()                                   -> void
 *   getSession()                               -> { user, expiresAt } | null
 *   getBranches()                              -> [{ id, name }]
 *   requestPasswordReset(email)                -> { email, resetToken? }
 *   verifyResetToken(token)                    -> { email }
 *   resetPassword({ token, password })         -> { user }
 *   getInvite(token)                           -> invite (public fields)
 *   acceptInvite({ token, password })          -> { user }
 *   updateProfile({ fullName })                -> { user }
 *   changePassword({ currentPassword, password }) -> void
 *   refreshSession()                           -> { user } | null
 *
 * Mock notes:
 * - Reset tokens live 1 hour (`RESET_TOKEN_TTL_MS`), one use only.
 * - Invites live 7 days from first seed, one use only.
 * - `resetToken` is returned (and shown in DEV only) because there is no
 *   email backend yet; the real API emails the link and never returns it.
 * - Real API note: prefer an httpOnly cookie session (e.g. Laravel Sanctum)
 *   over a token in web storage. Here only basic, non-secret user info is
 *   stored.
 */
import { MOCK_BRANCHES, MOCK_INVITES, MOCK_USERS } from './mockData.js';
import { AUTH_ERROR, AuthError } from './authErrors.js';
import { isPublicRegistrationRole, roleRequiresBranch } from '../utils/roles.js';
import { PASSWORD_MIN_LENGTH, isValidEmail } from '../utils/validators.js';

const SESSION_KEY = 'waffer.session';
const MOCK_USERS_KEY = 'waffer.mock.users';
const RESET_TOKENS_KEY = 'waffer.mock.resetTokens';
const INVITES_KEY = 'waffer.mock.invites';
const REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // "remember me": 7 days
// Dev-only override for testing session expiry, e.g. VITE_SESSION_TTL_MS=60000.
const SESSION_TTL_MS = Number(import.meta.env.VITE_SESSION_TTL_MS) || 8 * 60 * 60 * 1000; // otherwise: 8 hours
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // reset link valid 1 hour (spec §5.1)
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // invitation valid 7 days

const delay = (ms = 700) => new Promise((resolve) => setTimeout(resolve, ms));
const normalizeEmail = (email) => email.trim().toLowerCase();
const newToken = () =>
  typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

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
    /* ignore: the data just will not persist */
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
// Stored records win over seed users with the same email, so a password or
// name change saved as an override record takes effect on the next login.
const getUsers = () => {
  const stored = read(localStorage, MOCK_USERS_KEY) ?? [];
  const storedEmails = new Set(stored.map((u) => u.email));
  return [...stored, ...MOCK_USERS.filter((u) => !storedEmails.has(u.email))];
};
const saveRegisteredUser = (user) => {
  const existing = read(localStorage, MOCK_USERS_KEY) ?? [];
  write(localStorage, MOCK_USERS_KEY, [...existing, user]);
};
const updateStoredUser = (id, patch) => {
  const existing = read(localStorage, MOCK_USERS_KEY) ?? [];
  const index = existing.findIndex((u) => u.id === id);
  if (index === -1) return false; // seed users are read-only in the mock
  existing[index] = { ...existing[index], ...patch };
  write(localStorage, MOCK_USERS_KEY, existing);
  return true;
};

const getResetTokens = () => read(localStorage, RESET_TOKENS_KEY) ?? [];
const saveResetTokens = (tokens) => write(localStorage, RESET_TOKENS_KEY, tokens);

const getInvites = () => {
  let invites = read(localStorage, INVITES_KEY);
  if (!invites) {
    invites = MOCK_INVITES.map((invite) => ({ ...invite, expiresAt: Date.now() + INVITE_TTL_MS, usedAt: null }));
    write(localStorage, INVITES_KEY, invites);
  }
  return invites;
};
const saveInvites = (invites) => write(localStorage, INVITES_KEY, invites);

const toPublicUser = ({ id, fullName, email, role, branchId }) => {
  const branch = MOCK_BRANCHES.find((b) => b.id === branchId);
  return { id, fullName, email, role, branchId: branchId ?? null, branchName: branch?.name ?? null };
};

const storeSession = (user, remember) => {
  const session = { user, expiresAt: Date.now() + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS) };
  // Only one place holds the session at a time.
  remove(localStorage, SESSION_KEY);
  remove(sessionStorage, SESSION_KEY);
  write(remember ? localStorage : sessionStorage, SESSION_KEY, session);
  return session;
};

/* ---------- public API ---------- */
export async function login({ email, password, remember = false }) {
  await delay();
  const found = getUsers().find((u) => u.email === normalizeEmail(email));
  if (!found || found.password !== password) {
    throw new AuthError(AUTH_ERROR.INVALID_CREDENTIALS, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
  }

  const user = toPublicUser(found);
  const session = storeSession(user, remember);
  return { user, expiresAt: session.expiresAt };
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
  return { user: session.user, expiresAt: session.expiresAt };
}

export async function getBranches() {
  await delay(350);
  return MOCK_BRANCHES;
}

export async function requestPasswordReset(email) {
  await delay();
  const normalized = normalizeEmail(email);
  // Always "succeed": never reveal whether the email is registered.
  const user = getUsers().find((u) => u.email === normalized);
  if (!user) return { email: normalized };

  const token = newToken();
  const tokens = getResetTokens().filter((t) => t.email !== normalized);
  tokens.push({ token, email: normalized, expiresAt: Date.now() + RESET_TOKEN_TTL_MS, usedAt: null });
  saveResetTokens(tokens);
  // Mock only: the real API emails the link and never returns the token.
  return { email: normalized, resetToken: token };
}

export async function verifyResetToken(token) {
  await delay(300);
  const record = getResetTokens().find((t) => t.token === token);
  if (!record || record.usedAt) {
    throw new AuthError(AUTH_ERROR.TOKEN_INVALID, 'الرابط ده مش صحيح أو مستخدم قبل كده. اطلب رابط جديد.');
  }
  if (record.expiresAt < Date.now()) {
    throw new AuthError(AUTH_ERROR.TOKEN_EXPIRED, 'الرابط ده انتهت صلاحيته (ساعة واحدة). اطلب رابط جديد.');
  }
  return { email: record.email };
}

export async function resetPassword({ token, password }) {
  await delay(600);
  const { email } = await verifyResetToken(token);
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthError(AUTH_ERROR.VALIDATION, 'راجع البيانات المدخلة وحاول تاني.');
  }
  const users = getUsers();
  const found = users.find((u) => u.email === email);
  if (!found) {
    throw new AuthError(AUTH_ERROR.TOKEN_INVALID, 'الرابط ده مش صحيح. اطلب رابط جديد.');
  }
  // Seed users are read-only in the mock; their password change only
  // affects the current browser by storing an override record.
  saveRegisteredUser({ ...found, password, id: `u-override-${found.id}` });
  saveResetTokens(getResetTokens().map((t) => (t.token === token ? { ...t, usedAt: Date.now() } : t)));
  return { user: toPublicUser({ ...found, password }) };
}

export async function getInvite(token) {
  await delay(300);
  const invite = getInvites().find((i) => i.token === token);
  if (!invite) {
    throw new AuthError(AUTH_ERROR.INVITE_INVALID, 'رابط الدعوة ده مش صحيح. اطلب دعوة جديدة من إدارة النظام.');
  }
  if (invite.usedAt) {
    throw new AuthError(AUTH_ERROR.INVITE_USED, 'الدعوة دي مستخدمة قبل كده. لو محتاج حساب، اطلب دعوة جديدة.');
  }
  if (invite.expiresAt < Date.now()) {
    throw new AuthError(AUTH_ERROR.INVITE_EXPIRED, 'الدعوة دي انتهت صلاحيتها. اطلب دعوة جديدة من إدارة النظام.');
  }
  const branch = MOCK_BRANCHES.find((b) => b.id === invite.branchId);
  return {
    token: invite.token,
    email: invite.email,
    fullName: invite.fullName,
    role: invite.role,
    branchId: invite.branchId ?? null,
    branchName: branch?.name ?? null,
  };
}

export async function acceptInvite({ token, password }) {
  await delay(600);
  const invite = await getInvite(token);
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthError(AUTH_ERROR.VALIDATION, 'راجع البيانات المدخلة وحاول تاني.');
  }
  if (getUsers().some((u) => u.email === normalizeEmail(invite.email))) {
    throw new AuthError(AUTH_ERROR.EMAIL_TAKEN, 'البريد ده مسجّل قبل كده. جرّب تسجّل دخول.');
  }
  const record = {
    id: `u-${Date.now()}`,
    fullName: invite.fullName,
    email: normalizeEmail(invite.email),
    password,
    role: invite.role,
    branchId: invite.branchId || null,
  };
  saveRegisteredUser(record);
  saveInvites(getInvites().map((i) => (i.token === token ? { ...i, usedAt: Date.now() } : i)));
  return { user: toPublicUser(record) };
}

export async function updateProfile({ fullName }) {
  await delay(500);
  const session = getSession();
  if (!session) throw new AuthError(AUTH_ERROR.UNAUTHORIZED, 'جلستك انتهت. سجّل دخولك تاني.');
  const trimmed = fullName.trim();
  if (trimmed.length < 3) {
    throw new AuthError(AUTH_ERROR.VALIDATION, 'اكتب اسمك بالكامل (٣ حروف على الأقل).', {
      fullName: 'اكتب اسمك بالكامل (٣ حروف على الأقل)',
    });
  }
  const user = { ...session.user, fullName: trimmed };
  if (!updateStoredUser(user.id, { fullName: trimmed })) {
    // Seed user: store an override record so the new name survives login.
    const found = getUsers().find((u) => u.email === session.user.email);
    if (found) saveRegisteredUser({ ...found, fullName: trimmed, id: `u-override-${found.id}` });
  }
  // Keep the same expiry; only the stored user changes.
  const storage = read(localStorage, SESSION_KEY) ? localStorage : sessionStorage;
  write(storage, SESSION_KEY, { user, expiresAt: session.expiresAt });
  return { user };
}

export async function changePassword({ currentPassword, password }) {
  await delay(500);
  const session = getSession();
  if (!session) throw new AuthError(AUTH_ERROR.UNAUTHORIZED, 'جلستك انتهت. سجّل دخولك تاني.');
  const found = getUsers().find((u) => u.id === session.user.id || u.email === session.user.email);
  if (!found || found.password !== currentPassword) {
    throw new AuthError(AUTH_ERROR.CURRENT_PASSWORD_WRONG, 'كلمة المرور الحالية مش صحيحة.', {
      currentPassword: 'كلمة المرور الحالية مش صحيحة',
    });
  }
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    throw new AuthError(AUTH_ERROR.VALIDATION, 'راجع البيانات المدخلة وحاول تاني.');
  }
  if (!updateStoredUser(found.id, { password })) {
    // Seed user: store an override record so the new password works locally.
    saveRegisteredUser({ ...found, password, id: `u-override-${found.id}` });
  }
}

export async function refreshSession() {
  await delay(150);
  return getSession();
}

const mockAuthService = {
  login,
  register,
  logout,
  getSession,
  getBranches,
  requestPasswordReset,
  verifyResetToken,
  resetPassword,
  getInvite,
  acceptInvite,
  updateProfile,
  changePassword,
  refreshSession,
};
export default mockAuthService;
