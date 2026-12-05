import { createContext, useCallback, useMemo, useState } from 'react';
import authService from '../services/authService.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Session is read synchronously from storage, so there is no "loading" flash
  // and protected routes can decide immediately.
  const [user, setUser] = useState(() => authService.getSession()?.user ?? null);

  const login = useCallback(async (credentials) => {
    const { user: signedIn } = await authService.login(credentials);
    setUser(signedIn);
    return signedIn;
  }, []);

  // Registering does NOT sign the user in; they continue to the login page.
  const register = useCallback((payload) => authService.register(payload), []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, isAuthenticated: Boolean(user), login, register, logout }),
    [user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
