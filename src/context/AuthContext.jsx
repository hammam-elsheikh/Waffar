import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import authService from '../services/authService.js';

export const AuthContext = createContext(null);

/** Set when a session ends by expiry, so Login can explain the logout. */
export const SESSION_EXPIRED_FLAG = 'waffer.session.expired';

export function AuthProvider({ children }) {
  // Session is read synchronously from storage, so there is no "loading" flash
  // and protected routes can decide immediately.
  const [session, setSession] = useState(() => authService.getSession());
  const user = session?.user ?? null;
  const logoutRef = useRef(null);

  const logout = useCallback(async ({ expired = false } = {}) => {
    await authService.logout();
    if (expired) {
      try {
        sessionStorage.setItem(SESSION_EXPIRED_FLAG, '1');
      } catch {
        /* ignore */
      }
    }
    setSession(null);
  }, []);
  logoutRef.current = logout;

  const login = useCallback(async (credentials) => {
    const { user: signedIn, expiresAt } = await authService.login(credentials);
    setSession({ user: signedIn, expiresAt });
    return signedIn;
  }, []);

  // Registering does NOT sign the user in; they continue to the login page.
  const register = useCallback((payload) => authService.register(payload), []);

  const updateProfile = useCallback(async (payload) => {
    const { user: updated } = await authService.updateProfile(payload);
    setSession((prev) => (prev ? { ...prev, user: updated } : prev));
    return updated;
  }, []);

  const changePassword = useCallback((payload) => authService.changePassword(payload), []);

  // Auto logout when the session expires, even mid-use. The timer is
  // re-armed whenever the session changes (login, profile update, refresh).
  useEffect(() => {
    if (!session?.expiresAt) return undefined;
    const msLeft = session.expiresAt - Date.now();
    if (msLeft <= 0) {
      logoutRef.current({ expired: true });
      return undefined;
    }
    const timer = setTimeout(() => logoutRef.current({ expired: true }), msLeft);
    return () => clearTimeout(timer);
  }, [session]);

  // The API answers 401 when the server session is gone (expired/revoked);
  // the client fires `waffer:unauthorized` and we sign the user out.
  useEffect(() => {
    const onUnauthorized = () => logoutRef.current();
    window.addEventListener('waffer:unauthorized', onUnauthorized);
    return () => window.removeEventListener('waffer:unauthorized', onUnauthorized);
  }, []);

  // On startup, confirm a cached session with the server when one exists
  // (API mode only; the mock answers from the cache).
  useEffect(() => {
    let cancelled = false;
    if (session) {
      authService.refreshSession().then((fresh) => {
        if (!cancelled && fresh) setSession(fresh);
        if (!cancelled && !fresh) setSession(null);
      });
    }
    return () => {
      cancelled = true;
    };
    // Only on mount: refreshing on every render would loop on expiry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo(
    () => ({
      user,
      sessionExpiresAt: session?.expiresAt ?? null,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      updateProfile,
      changePassword,
    }),
    [user, session, login, register, logout, updateProfile, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
