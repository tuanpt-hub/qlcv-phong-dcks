'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken } from '@/lib/api';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (next: Theme) => void;
  applyThemeLocally: (next: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
  applyThemeLocally: () => {},
  toggleTheme: () => {},
});

function syncDomTheme(next: Theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', next === 'dark');
  document.documentElement.style.colorScheme = next;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');

  useEffect(() => {
    const saved = window.localStorage.getItem('qlcv_theme') as Theme | null;
    const initial: Theme = saved === 'dark' ? 'dark' : 'light';
    setThemeState(initial);
    syncDomTheme(initial);
  }, []);

  const applyThemeLocally = useCallback((next: Theme) => {
    setThemeState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('qlcv_theme', next);
    }
    syncDomTheme(next);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('qlcv_theme', next);
    }
    syncDomTheme(next);
    if (getStoredToken()) {
      apiFetch('/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ themePref: next }),
      }).catch(() => {});
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('qlcv_theme', next);
      }
      syncDomTheme(next);
      if (getStoredToken()) {
        apiFetch('/auth/preferences', {
          method: 'PATCH',
          body: JSON.stringify({ themePref: next }),
        }).catch(() => {});
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, applyThemeLocally, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
