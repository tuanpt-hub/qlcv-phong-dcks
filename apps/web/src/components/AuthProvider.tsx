'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  apiFetch,
  ApiUser,
  getStoredToken,
  setStoredToken,
} from '@/lib/api';
import { useTheme } from './ThemeProvider';

interface AuthContextValue {
  user: ApiUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => {},
  logout: () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { applyThemeLocally } = useTheme();

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<ApiUser>('/auth/me');
      setUser(me);
      // Only adopt DB themePref if user hasn't explicitly chosen a theme in this browser yet
      const localTheme =
        typeof window !== 'undefined' ? window.localStorage.getItem('qlcv_theme') : null;
      if (!localTheme && (me.themePref === 'dark' || me.themePref === 'light')) {
        applyThemeLocally(me.themePref);
      }
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyThemeLocally]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (username: string, password: string) => {
    const res = await apiFetch<{ accessToken: string; user: ApiUser }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      },
    );
    setStoredToken(res.accessToken);
    const localTheme =
      typeof window !== 'undefined' ? window.localStorage.getItem('qlcv_theme') : null;
    if (localTheme === 'dark' || localTheme === 'light') {
      applyThemeLocally(localTheme);
      setUser({ ...res.user, themePref: localTheme });
      if (res.user.themePref !== localTheme) {
        apiFetch('/auth/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ themePref: localTheme }),
        }).catch(() => {});
      }
    } else {
      setUser(res.user);
      if (res.user.themePref === 'dark' || res.user.themePref === 'light') {
        applyThemeLocally(res.user.themePref);
      }
    }
    router.push('/');
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
