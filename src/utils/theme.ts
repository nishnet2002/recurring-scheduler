import React from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedColorScheme = 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';
const THEME_EVENT = 'rs-theme-change';
const LIGHT_THEME_COLOR = '#F2F4F3';
const DARK_THEME_COLOR = '#101312';

export function getStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // Ignore storage access errors in restricted modes
  }
  return 'system';
}

export function getSystemColorScheme(): ResolvedColorScheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function syncDocumentTheme(pref: ThemePreference): void {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'color-scheme';
    document.head.appendChild(meta);
  }
  meta.content = pref === 'system' ? 'light dark' : pref;

  const resolved: ResolvedColorScheme =
    pref === 'system' ? getSystemColorScheme() : pref;
  document.documentElement.dataset.theme = resolved;

  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.content = resolved === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  }
}

export function applyThemePreference(pref: ThemePreference): void {
  syncDocumentTheme(pref);

  if (typeof window !== 'undefined') {
    try {
      if (pref === 'system') {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, pref);
      }
    } catch {
      // Theme is still applied via <meta> and data-theme even if localStorage is blocked
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: pref }));
  }
}

export function useThemePreference(): {
  preference: ThemePreference;
  systemScheme: ResolvedColorScheme;
  resolvedScheme: ResolvedColorScheme;
  setPreference: (next: ThemePreference) => void;
} {
  const [preference, setPrefState] = React.useState<ThemePreference>(() =>
    getStoredThemePreference(),
  );
  const [systemScheme, setSystemScheme] = React.useState<ResolvedColorScheme>(() =>
    getSystemColorScheme(),
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    syncDocumentTheme(getStoredThemePreference());

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? 'dark' : 'light');
      const current = getStoredThemePreference();
      if (current === 'system') {
        syncDocumentTheme('system');
      }
    };
    mq?.addEventListener?.('change', handleMediaChange);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        const next = getStoredThemePreference();
        setPrefState(next);
        syncDocumentTheme(next);
      }
    };

    const handleLocalEvent = (e: Event) => {
      const detail = (e as CustomEvent<ThemePreference>).detail;
      if (detail === 'system' || detail === 'light' || detail === 'dark') {
        setPrefState(detail);
        syncDocumentTheme(detail);
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(THEME_EVENT, handleLocalEvent);

    return () => {
      mq?.removeEventListener?.('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(THEME_EVENT, handleLocalEvent);
    };
  }, []);

  const setPreference = React.useCallback((next: ThemePreference) => {
    setPrefState(next);
    applyThemePreference(next);
  }, []);

  const resolvedScheme: ResolvedColorScheme =
    preference === 'system' ? systemScheme : preference;

  return { preference, systemScheme, resolvedScheme, setPreference };
}
