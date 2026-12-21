'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ACCESS_TOKEN_KEY,
  ApiError,
  clearStoredTokens,
  fetchCurrentUser,
  getCachedUser,
  getStoredAccessToken,
  getStoredRefreshToken,
  loginWithTelegramMiniApp,
  setCachedUser,
  setStoredTokens,
  type AuthUser,
} from '@/lib/api';
import { useTelegram } from '@/lib/telegram/context';

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  loginWithTokens: (access: string, refresh?: string | null) => Promise<AuthUser | null>;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Parse Telegram user.id from initData strictly for client-side cache-mismatch detection.
 * The backend ALWAYS verifies the HMAC-SHA256 signature on the full initData string.
 */
function extractTelegramUserIdFromInitData(initData: string): string | null {
  try {
    const params = new URLSearchParams(initData);
    const rawUser = params.get('user');
    if (!rawUser) return null;
    const parsed = JSON.parse(rawUser) as { id?: number | string };
    return parsed?.id !== undefined && parsed?.id !== null ? String(parsed.id) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isMiniApp, ready: tgReady, initData } = useTelegram();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    const token = getStoredAccessToken();
    const refresh = getStoredRefreshToken();
    if (!token && !refresh) {
      setAccessToken(null);
      setUser(null);
      return null;
    }

    // Instant hydration from cached profile so page refresh never flashes logged-out UI
    const cached = getCachedUser();
    if (cached) {
      setUser((prev) => prev ?? cached);
    }
    if (token) {
      setAccessToken(token);
    }

    try {
      const me = await fetchCurrentUser();
      setUser(me);
      setCachedUser(me);
      setAccessToken(getStoredAccessToken());
      return me;
    } catch (err) {
      // ONLY wipe stored tokens when server explicitly rejects authentication (401/403)
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearStoredTokens();
        setAccessToken(null);
        setUser(null);
        return null;
      }
      // Transient network error or 5xx during restart: keep existing session intact
      return cached ?? null;
    }
  }, []);

  useEffect(() => {
    if (!tgReady) return;
    let active = true;
    (async () => {
      if (isMiniApp && initData) {
        const tgUid = extractTelegramUserIdFromInitData(initData);
        const cached = getCachedUser();
        const cachedMatchesTg =
          !tgUid || (cached !== null && String(cached.telegram_id || '') === tgUid);

        if (!cachedMatchesTg) {
          // Different Telegram account opened the shared WebView: clear stale session immediately
          clearStoredTokens();
          if (active) {
            setAccessToken(null);
            setUser(null);
          }
        }

        const existing = cachedMatchesTg ? await refreshUser() : null;
        const verifiedMatchesTg =
          !tgUid || (existing !== null && String(existing.telegram_id || '') === tgUid);

        if ((!existing || !verifiedMatchesTg) && active) {
          if (existing && !verifiedMatchesTg) {
            clearStoredTokens();
            setAccessToken(null);
            setUser(null);
          }
          try {
            const authRes = await loginWithTelegramMiniApp(initData);
            if (!active) return;
            setStoredTokens(authRes.access_token, authRes.refresh_token);
            setAccessToken(authRes.access_token);
            setUser(authRes.user);
            setCachedUser(authRes.user);
          } catch {
            // Leave user unauthenticated if initData rejected (expired/invalid)
          }
        }
      } else {
        await refreshUser();
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshUser, tgReady, isMiniApp, initData]);

  // Keep auth state synchronized across browser tabs
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== ACCESS_TOKEN_KEY) return;
      if (!ev.newValue) {
        setAccessToken(null);
        setUser(null);
      } else {
        setAccessToken(ev.newValue);
        const cached = getCachedUser();
        if (cached) setUser(cached);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const loginWithTokens = useCallback(
    async (access: string, refresh?: string | null): Promise<AuthUser | null> => {
      setStoredTokens(access, refresh);
      setAccessToken(access);
      setLoading(true);
      try {
        const me = await fetchCurrentUser();
        setUser(me);
        setCachedUser(me);
        setAccessToken(getStoredAccessToken() ?? access);
        return me;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearStoredTokens();
          setAccessToken(null);
          setUser(null);
        }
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
