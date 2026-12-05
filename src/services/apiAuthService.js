/**
 * Auth service — LARAVEL API implementation (Sanctum cookie session).
 *
 * Same contract as `mockAuthService.js`. The backend is expected to expose:
 *
 *   POST /api/auth/login                  { email, password, remember } -> { user }
 *   POST /api/auth/register               { full_name, email, password, role, branch_id } -> { user }
 *   POST /api/auth/logout                 -> 204
 *   GET  /api/auth/me                     -> { user }          (session check)
 *   GET  /api/branches                    -> [{ id, name }]
 *   POST /api/auth/forgot-password        { email }            -> 200 (always, no email leak)
 *   GET  /api/auth/password-reset/:token  -> { email }
 *   POST /api/auth/reset-password         { token, password, password_confirmation }
 *   GET  /api/auth/invitations/:token     -> { email, full_name, role, branch_id }
 *   POST /api/auth/invitations/:token/accept { password, password_confirmation } -> { user }
 *   PUT  /api/auth/profile                { full_name }        -> { user }
 *   PUT  /api/auth/password               { current_password, password, password_confirmation }
 *
 * The backend returns the user with snake_case keys; `toPublicUser` maps
 * them to the camelCase shape the UI uses. Only basic, non-secret user info
 * is cached in web storage (for the session timer and instant startup);
 * the session itself lives in the httpOnly Sanctum cookie.
 */
import { apiRequest } from './api/client.js';
import { AUTH_ERROR, AuthError } from './authErrors.js';
import { MOCK_BRANCHES } from './mockData.js';

const SESSION_KEY = 'waffer.session';
const REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // fallback; the cookie is the real session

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
    /* ignore */
  }
}
function remove(storage, key) {
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
}

const toPublicUser = (data) => {
  const user = data?.user ?? data;
  const branch = MOCK_BRANCHES.find((b) => b.id === (user.branch_id ?? user.branchId));
  return {
    id: user.id,
    fullName: user.full_name ?? user.fullName,
    email: user.email,
    role: user.role,
    branchId: user.branch_id ?? user.branchId ?? null,
    branchName: user.branch_name ?? user.branchName ?? branch?.name ?? null,
  };
};

const storeSession = (user, remember) => {
  const session = { user, expiresAt: Date.now() + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS) };
  remove(localStorage, SESSION_KEY);
  remove(sessionStorage, SESSION_KEY);
  write(remember ? localStorage : sessionStorage, SESSION_KEY, session);
  return session;
};

export async function login({ email, password, remember = false }) {
  const data = await apiRequest(
    { method: 'post', url: '/api/auth/login', data: { email, password, remember } },
    { needsCsrf: true },
  );
  const user = toPublicUser(data);
  const session = storeSession(user, remember);
  return { user, expiresAt: session.expiresAt };
}

export async function register({ fullName, email, password, role, branchId }) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/auth/register',
      data: { full_name: fullName, email, password, password_confirmation: password, role, branch_id: branchId },
    },
    { needsCsrf: true },
  );
  return { user: toPublicUser(data) };
}

export async function logout() {
  try {
    await apiRequest({ method: 'post', url: '/api/auth/logout' });
  } catch {
    /* the local session is cleared either way */
  }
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
  const data = await apiRequest({ method: 'get', url: '/api/branches' });
  return data?.branches ?? data ?? [];
}

export async function requestPasswordReset(email) {
  await apiRequest(
    { method: 'post', url: '/api/auth/forgot-password', data: { email } },
    { needsCsrf: true },
  );
  return { email: email.trim().toLowerCase() };
}

export async function verifyResetToken(token) {
  const data = await apiRequest({ method: 'get', url: `/api/auth/password-reset/${token}` });
  return { email: data?.email };
}

export async function resetPassword({ token, password }) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/auth/reset-password',
      data: { token, password, password_confirmation: password },
    },
    { needsCsrf: true },
  );
  return { user: toPublicUser(data) };
}

export async function getInvite(token) {
  const data = await apiRequest({ method: 'get', url: `/api/auth/invitations/${token}` });
  const invite = data?.invitation ?? data;
  const branch = MOCK_BRANCHES.find((b) => b.id === (invite.branch_id ?? invite.branchId));
  return {
    token,
    email: invite.email,
    fullName: invite.full_name ?? invite.fullName,
    role: invite.role,
    branchId: invite.branch_id ?? invite.branchId ?? null,
    branchName: invite.branch_name ?? invite.branchName ?? branch?.name ?? null,
  };
}

export async function acceptInvite({ token, password }) {
  const data = await apiRequest(
    {
      method: 'post',
      url: `/api/auth/invitations/${token}/accept`,
      data: { password, password_confirmation: password },
    },
    { needsCsrf: true },
  );
  return { user: toPublicUser(data) };
}

export async function updateProfile({ fullName }) {
  const data = await apiRequest(
    { method: 'put', url: '/api/auth/profile', data: { full_name: fullName } },
    { needsCsrf: true },
  );
  const session = getSession();
  const user = toPublicUser(data);
  if (session) {
    const storage = read(localStorage, SESSION_KEY) ? localStorage : sessionStorage;
    write(storage, SESSION_KEY, { user, expiresAt: session.expiresAt });
  }
  return { user };
}

export async function changePassword({ currentPassword, password }) {
  await apiRequest(
    {
      method: 'put',
      url: '/api/auth/password',
      data: { current_password: currentPassword, password, password_confirmation: password },
    },
    { needsCsrf: true },
  );
}

export async function refreshSession() {
  try {
    const data = await apiRequest({ method: 'get', url: '/api/auth/me' });
    const session = getSession();
    const user = toPublicUser(data);
    if (session) {
      const storage = read(localStorage, SESSION_KEY) ? localStorage : sessionStorage;
      write(storage, SESSION_KEY, { user, expiresAt: session.expiresAt });
      return { user, expiresAt: session.expiresAt };
    }
    return { user };
  } catch (err) {
    if (err instanceof AuthError && err.code === AUTH_ERROR.UNAUTHORIZED) return null;
    return getSession();
  }
}

const apiAuthService = {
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
export default apiAuthService;
