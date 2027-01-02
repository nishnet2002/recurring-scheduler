import React from 'react';
import { X } from 'lucide-react';
import type { ToastMessage } from '../hooks/scheduleStore/types';

interface ToastBannerProps {
  toast: ToastMessage | null;
  undoCount: number;
  latestUndoLabel?: string;
  hasRebalanceDiff: boolean;
  bottomOffsetForQuickNav: boolean;
  onUndo: () => void;
  onOpenDiff: () => void;
  onDismiss: () => void;
}

/**
 * Accessible persistent toast notification region.
 * Pauses auto-dismiss while pointer hovers or keyboard focus is inside the toast
 * and always provides an explicit dismiss button.
 */
export const ToastBanner: React.FC<ToastBannerProps> = ({
  toast,
  undoCount,
  latestUndoLabel,
  hasRebalanceDiff,
  bottomOffsetForQuickNav,
  onUndo,
  onOpenDiff,
  onDismiss,
}) => {
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    setPaused(false);
  }, [toast?.id]);

  React.useEffect(() => {
    if (!toast || paused) return;
    const duration = toast.hasDiff ? 7000 : 5000;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, duration);
    return () => window.clearTimeout(timer);
  }, [toast, paused, onDismiss]);

  if (!toast) return null;

  const toneClasses =
    toast.tone === 'success'
      ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]'
      : toast.tone === 'warning'
        ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
        : 'border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]';

  const bottomClass = bottomOffsetForQuickNav
    ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'
    : 'bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))]';

  return (
    <div
      role="region"
      aria-label="Notifications"
      className={`pointer-events-none fixed inset-x-3 z-50 mx-auto max-w-md sm:inset-x-auto sm:top-20 sm:right-6 sm:bottom-auto ${bottomClass}`}
    >
      <div
        role="status"
        aria-live={toast.tone === 'warning' ? 'assertive' : 'polite'}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
        className={`pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-[var(--rs-shadow-lg)] ${toneClasses}`}
      >
        <span className="min-w-0 flex-1">{toast.text}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {toast.hasDiff && hasRebalanceDiff && (
            <button
              type="button"
              onClick={onOpenDiff}
              className="min-h-8 cursor-pointer rounded-md border border-current/20 bg-[var(--rs-surface)] px-2.5 py-1 font-semibold underline hover:opacity-90"
            >
              See what changed
            </button>
          )}
          {undoCount > 0 && (
            <button
              type="button"
              onClick={onUndo}
              aria-label={`Undo: ${latestUndoLabel ?? 'last action'}`}
              className="min-h-8 cursor-pointer rounded-md border border-current/20 bg-[var(--rs-surface)] px-2.5 py-1 font-semibold underline hover:opacity-90"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
