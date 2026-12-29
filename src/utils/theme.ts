import React from 'react';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedColorScheme = 'light' | 'dark';
export type ColorPalette =
  | 'pine'
  | 'graphite'
  | 'blueprint'
  | 'terracotta'
  | 'moss'
  | 'high-contrast';

export interface ColorPaletteOption {
  id: ColorPalette;
  label: string;
  hint: string;
}

export const COLOR_PALETTES: readonly ColorPaletteOption[] = [
  { id: 'pine', label: 'Pine Almanac', hint: 'Mineral & teal (default)' },
  { id: 'graphite', label: 'Graphite', hint: 'Zero-distraction mono' },
  { id: 'blueprint', label: 'Blueprint', hint: 'Drafting cobalt & cool' },
  { id: 'terracotta', label: 'Terracotta', hint: 'Warm clay & stone' },
  { id: 'moss', label: 'Botanical Moss', hint: 'Soft olive & mist' },
  { id: 'high-contrast', label: 'High Contrast', hint: 'Crisp WCAG AAA edges' },
] as const;

const STORAGE_KEY = 'color-scheme';
const PALETTE_STORAGE_KEY = 'color-palette';
const THEME_EVENT = 'rs-theme-change';
const PALETTE_EVENT = 'rs-palette-change';
const LIGHT_THEME_COLOR_FALLBACK = '#F2F4F3';
const DARK_THEME_COLOR_FALLBACK = '#101312';

const VALID_PALETTES = new Set<string>(COLOR_PALETTES.map((p) => p.id));

function isColorPalette(value: unknown): value is ColorPalette {
  return typeof value === 'string' && VALID_PALETTES.has(value);
}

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

export function getStoredColorPalette(): ColorPalette {
  if (typeof window === 'undefined') return 'pine';
  try {
    const raw = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isColorPalette(raw)) return raw;
  } catch {
    // Ignore storage access errors in restricted modes
  }
  return 'pine';
}

export function getSystemColorScheme(): ResolvedColorScheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function syncThemeColorMeta(resolved: ResolvedColorScheme): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!themeColorMeta) return;
  const computedCanvas =
    typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(document.documentElement).getPropertyValue('--rs-canvas').trim()
      : '';
  themeColorMeta.content =
    computedCanvas ||
    (resolved === 'dark' ? DARK_THEME_COLOR_FALLBACK : LIGHT_THEME_COLOR_FALLBACK);
}

function syncDocumentTheme(pref: ThemePreference, palette?: ColorPalette): void {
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
  document.documentElement.dataset.palette = palette ?? getStoredColorPalette();
  syncThemeColorMeta(resolved);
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

export function applyColorPalette(palette: ColorPalette): void {
  const safePalette: ColorPalette = isColorPalette(palette) ? palette : 'pine';
  const currentPref = getStoredThemePreference();
  syncDocumentTheme(currentPref, safePalette);

  if (typeof window !== 'undefined') {
    try {
      if (safePalette === 'pine') {
        window.localStorage.removeItem(PALETTE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(PALETTE_STORAGE_KEY, safePalette);
      }
    } catch {
      // Palette is still applied via data-palette even if localStorage is blocked
    }
    window.dispatchEvent(new CustomEvent(PALETTE_EVENT, { detail: safePalette }));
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

    syncDocumentTheme(getStoredThemePreference(), getStoredColorPalette());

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
      if (e.key === STORAGE_KEY || e.key === PALETTE_STORAGE_KEY || e.key === null) {
        const next = getStoredThemePreference();
        setPrefState(next);
        syncDocumentTheme(next, getStoredColorPalette());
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

export function useColorPalette(): {
  palette: ColorPalette;
  setPalette: (next: ColorPalette) => void;
} {
  const [palette, setPaletteState] = React.useState<ColorPalette>(() =>
    getStoredColorPalette(),
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    syncDocumentTheme(getStoredThemePreference(), getStoredColorPalette());

    const handleStorage = (e: StorageEvent) => {
      if (e.key === PALETTE_STORAGE_KEY || e.key === null) {
        const next = getStoredColorPalette();
        setPaletteState(next);
        syncDocumentTheme(getStoredThemePreference(), next);
      }
    };

    const handleLocalEvent = (e: Event) => {
      const detail = (e as CustomEvent<ColorPalette>).detail;
      if (isColorPalette(detail)) {
        setPaletteState(detail);
        syncDocumentTheme(getStoredThemePreference(), detail);
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(PALETTE_EVENT, handleLocalEvent);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(PALETTE_EVENT, handleLocalEvent);
    };
  }, []);

  const setPalette = React.useCallback((next: ColorPalette) => {
    setPaletteState(next);
    applyColorPalette(next);
  }, []);

  return { palette, setPalette };
}
