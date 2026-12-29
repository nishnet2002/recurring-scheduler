import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';

/**
 * Registers the Workbox service worker for offline PWA support and renders a
 * non-disruptive prompt banner whenever a newer build is ready to activate.
 */
export const PwaUpdateBanner: React.FC = () => {
  const [needRefresh, setNeedRefresh] = React.useState(false);
  const updateSwRef = React.useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setNeedRefresh(true);
        },
        onRegisterError(err) {
          console.warn('Service worker registration error:', err);
        },
      });
      updateSwRef.current = updateSW;
    } catch {
      // Ignore in test/unsupported environments
    }
  }, []);

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[var(--rs-border-strong)] bg-[var(--rs-ink)] px-4 py-2.5 text-xs font-medium text-[var(--rs-canvas)] sm:inset-x-auto sm:bottom-6 sm:left-6"
      style={{ boxShadow: 'var(--rs-shadow-lg)' }}
    >
      <span>A new version of Recurring Schedule is ready.</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            void updateSwRef.current?.(true);
          }}
          className="rs-btn-primary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Update
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Dismiss update notification"
          className="cursor-pointer rounded-lg p-1 text-[var(--rs-canvas)] opacity-75 hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
