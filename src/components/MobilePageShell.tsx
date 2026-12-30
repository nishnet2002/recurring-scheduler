import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface MobilePageShellProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  headerRight?: React.ReactNode;
  onBack: () => void;
  ariaLabel: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  noPadding?: boolean;
}

/**
 * Full-page mobile layout that scrolls on the document itself (no nested
 * overflow trap) and delegates edge-swipe back navigation to the native
 * browser/OS History API stack alongside the sticky Back button.
 */
export const MobilePageShell: React.FC<MobilePageShellProps> = ({
  title,
  subtitle,
  badge,
  headerRight,
  onBack,
  ariaLabel,
  children,
  footer,
  noPadding = false,
}) => {
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, []);

  return (
    <div className="mobile-page-enter relative flex min-h-svh w-full flex-col bg-[var(--rs-canvas)] text-[var(--rs-ink)]">
      {/* Sticky mobile page header (top-level banner landmark) */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--rs-border)] backdrop-blur-xs"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex min-h-14 items-center gap-2 px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl px-2.5 text-sm font-semibold text-[var(--rs-accent-text)] hover:bg-[var(--rs-accent-soft)] active:bg-[var(--rs-accent-soft-hover)]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="min-w-0 flex-1 pr-1">
            <div className="flex items-center gap-1.5">
              {badge}
              <h1 className="truncate text-base font-semibold text-[var(--rs-ink)]">{title}</h1>
            </div>
            {subtitle && (
              <p className="truncate text-[11px] text-[var(--rs-ink-muted)]">{subtitle}</p>
            )}
          </div>

          {headerRight && <div className="shrink-0 pr-1">{headerRight}</div>}
        </div>
      </header>

      {/* Main document-scrolling content */}
      <main className="flex flex-1 flex-col">
        <div role="region" aria-label={ariaLabel} className="flex flex-1 flex-col">
          <div
            className={`flex-1 ${
              noPadding ? '' : 'px-3.5 py-4'
            } ${footer ? 'pb-6' : 'pb-[max(2rem,env(safe-area-inset-bottom))]'}`}
          >
            {children}
          </div>

          {/* Optional sticky bottom action bar */}
          {footer && (
            <div
              className="sticky bottom-0 z-20 border-t border-[var(--rs-border)] px-3.5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs"
              style={{ backgroundColor: 'var(--rs-header-glass)' }}
            >
              {footer}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
