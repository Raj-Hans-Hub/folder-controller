import { createContext, useState, useEffect, useCallback } from 'react';
import * as authApi from '../features/auth/api/authApi.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const setAuth = useCallback((authUser, token) => {
    setUser(authUser);
    setAccessToken(token);
  }, []);

  const clearAuth = useCallback(() => {
    setUser(null);
    setAccessToken(null);
  }, []);

  const login = useCallback(
    async (credentials) => {
      const data = await authApi.login(credentials);
      setAuth(data.user, data.accessToken);
      return data;
    },
    [setAuth]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (err) {
      // Ignore logout errors
    } finally {
      clearAuth();
    }
  }, [clearAuth]);

  const refreshSession = useCallback(async () => {
    try {
      const data = await authApi.refresh();
      setAuth(data.user, data.accessToken);
      return data;
    } catch (err) {
      clearAuth();
      throw err;
    }
  }, [setAuth, clearAuth]);

  // On mount: try to refresh using cookie
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await authApi.refresh();
        if (!cancelled) setAuth(data.user, data.accessToken);
      } catch {
        if (!cancelled) clearAuth();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setAuth, clearAuth]);

  const value = {
    user,
    accessToken,
    loading,
    isAuthenticated: !!user,
    login,
    logout,
    refreshSession,
    setAuth,
    clearAuth
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}