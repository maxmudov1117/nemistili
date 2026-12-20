'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  clearStoredTokens,
  fetchCurrentUser,
  getStoredAccessToken,
  setStoredTokens,
  type AuthUser,
} from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  loginWithTokens: (access: string, refresh?: string | null) => Promise<AuthUser | null>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const token = getStoredAccessToken();
    if (!token) {
      setAccessToken(null);
      setUser(null);
      return null;
    }

    setAccessToken(token);
    try {
      const me = await fetchCurrentUser();
      setUser(me);
      return me;
    } catch {
      clearStoredTokens();
      setAccessToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await refreshUser();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshUser]);

  const loginWithTokens = useCallback(
    async (access: string, refresh?: string | null): Promise<AuthUser | null> => {
      setStoredTokens(access, refresh);
      setAccessToken(access);
      setLoading(true);
      try {
        const me = await fetchCurrentUser();
        setUser(me);
        return me;
      } catch {
        clearStoredTokens();
        setAccessToken(null);
        setUser(null);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const logout = useCallback(() => {
    clearStoredTokens();
    setAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      loading,
      loginWithTokens,
      logout,
      refreshUser,
    }),
    [user, accessToken, loading, loginWithTokens, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
