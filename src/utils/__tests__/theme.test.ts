import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COLOR_PALETTES,
  applyColorPalette,
  getStoredColorPalette,
  type ColorPalette,
} from '../theme';

describe('color palette theme helpers', () => {
  const storage = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
    clear: () => {
      storage.clear();
    },
  };

  let metaColorScheme: { name: string; content: string };
  let metaThemeColor: { name: string; content: string };
  let mockDocumentElement: { dataset: Record<string, string> };

  beforeEach(() => {
    storage.clear();
    metaColorScheme = { name: 'color-scheme', content: 'light dark' };
    metaThemeColor = { name: 'theme-color', content: '#F2F4F3' };
    mockDocumentElement = { dataset: {} };

    vi.stubGlobal('window', {
      localStorage: mockLocalStorage,
      matchMedia: () => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
      getComputedStyle: () => ({
        getPropertyValue: () => '',
      }),
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal('CustomEvent', class CustomEvent {
      type: string;
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    });
    vi.stubGlobal('document', {
      documentElement: mockDocumentElement,
      head: { appendChild: vi.fn() },
      createElement: () => ({ name: '', content: '' }),
      querySelector: (selector: string) => {
        if (selector === 'meta[name="color-scheme"]') return metaColorScheme;
        if (selector === 'meta[name="theme-color"]') return metaThemeColor;
        return null;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to pine when unset or invalid', () => {
    expect(getStoredColorPalette()).toBe('pine');
    storage.set('color-palette', 'neon-purple');
    expect(getStoredColorPalette()).toBe('pine');
  });

  it('persists non-default palettes and removes storage key when reset to pine', () => {
    const ids = COLOR_PALETTES.map((p) => p.id);
    expect(ids).toEqual([
      'pine',
      'graphite',
      'blueprint',
      'terracotta',
      'moss',
      'high-contrast',
    ]);

    for (const id of ids.filter((p) => p !== 'pine')) {
      applyColorPalette(id);
      expect(mockDocumentElement.dataset.palette).toBe(id);
      expect(storage.get('color-palette')).toBe(id);
      expect(getStoredColorPalette()).toBe(id);
    }

    applyColorPalette('pine');
    expect(mockDocumentElement.dataset.palette).toBe('pine');
    expect(storage.has('color-palette')).toBe(false);
    expect(getStoredColorPalette()).toBe('pine');
  });

  it('falls back to pine if given an invalid palette at runtime', () => {
    applyColorPalette('invalid-palette' as ColorPalette);
    expect(mockDocumentElement.dataset.palette).toBe('pine');
    expect(storage.has('color-palette')).toBe(false);
  });
});
