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

const SWIPE_EDGE_PX = 48;
const SWIPE_ACTIVATE_PX = 16;
const SWIPE_THRESHOLD_RATIO = 0.28;
const SWIPE_MIN_THRESHOLD_PX = 96;
const SWIPE_VELOCITY_PX_PER_MS = 0.45;

function isInteractiveSwipeBlocked(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input, label, textarea, select, button, [role="button"], [role="radio"], [data-no-swipe="true"], [contenteditable="true"]',
    ),
  );
}

/**
 * Full-page mobile layout that scrolls on the document itself (no nested
 * overflow trap) and supports a smooth horizontal right-swipe gesture to go back.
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
  const [dragOffset, setDragOffset] = React.useState(0);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isExiting, setIsExiting] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const gestureRef = React.useRef<{
    active: boolean;
    decided: boolean;
    horizontal: boolean;
    fromEdge: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    lastTime: number;
  }>({
    active: false,
    decided: false,
    horizontal: false,
    fromEdge: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastTime: 0,
  });
  const exitTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
    return () => {
      if (exitTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const triggerBack = React.useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    setIsDragging(false);
    const width = typeof window !== 'undefined' ? window.innerWidth : 390;
    setDragOffset(width);
    exitTimerRef.current = window.setTimeout(() => {
      onBack();
    }, 180);
  }, [isExiting, onBack]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isExiting || e.touches.length !== 1) return;
    if (isInteractiveSwipeBlocked(e.target)) return;
    const touch = e.touches[0];
    const now = performance.now();
    gestureRef.current = {
      active: true,
      decided: false,
      horizontal: false,
      fromEdge: touch.clientX <= SWIPE_EDGE_PX,
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: now,
      lastX: touch.clientX,
      lastTime: now,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || isExiting || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - g.startX;
    const dy = touch.clientY - g.startY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (!g.decided) {
      if (absDx < SWIPE_ACTIVATE_PX && absDy < SWIPE_ACTIVATE_PX) return;
      const ratio = g.fromEdge ? 1.2 : 2.2;
      if (dx > 0 && absDx > absDy * ratio) {
        g.decided = true;
        g.horizontal = true;
        setIsDragging(true);
      } else {
        g.decided = true;
        g.horizontal = false;
        g.active = false;
        return;
      }
    }

    if (g.horizontal) {
      const clamped = Math.max(0, dx);
      g.lastX = touch.clientX;
      g.lastTime = performance.now();
      setDragOffset(clamped);
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (!g.active || !g.horizontal || isExiting) {
      g.active = false;
      return;
    }

    const dx = Math.max(0, g.lastX - g.startX);
    const dt = Math.max(1, g.lastTime - g.startTime);
    const velocity = dx / dt;
    const width =
      containerRef.current?.offsetWidth ||
      (typeof window !== 'undefined' ? window.innerWidth : 390);
    const threshold = Math.max(SWIPE_MIN_THRESHOLD_PX, width * SWIPE_THRESHOLD_RATIO);

    g.active = false;
    g.horizontal = false;

    if (dx >= threshold || (dx > 48 && velocity >= SWIPE_VELOCITY_PX_PER_MS)) {
      triggerBack();
    } else {
      setIsDragging(false);
      setDragOffset(0);
    }
  };

  const progress = Math.min(1, dragOffset / 160);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={
        dragOffset > 0 || isExiting
          ? {
              transform: `translate3d(${dragOffset}px, 0, 0)`,
              transition: isDragging
                ? 'none'
                : isExiting
                  ? 'transform 180ms cubic-bezier(0.32, 0.72, 0, 1)'
                  : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }
          : undefined
      }
      className="mobile-page-enter relative flex min-h-svh w-full flex-col bg-[var(--rs-canvas)] text-[var(--rs-ink)]"
    >
      {/* Visual swipe-back edge indicator */}
      {dragOffset > 8 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-1/2 left-2 z-50 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--rs-accent)] text-[var(--rs-accent-ink)] shadow-[var(--rs-shadow-lg)]"
          style={{
            opacity: progress,
            transform: `translate3d(${Math.min(dragOffset * 0.25, 24)}px, -50%, 0) scale(${0.8 + progress * 0.2})`,
          }}
        >
          <ArrowLeft className="h-5 w-5" />
        </div>
      )}

      {/* Subtle left border shadow while swiping out */}
      {dragOffset > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-y-0 -left-6 w-6 bg-gradient-to-l from-black/15 to-transparent"
        />
      )}

      {/* Sticky mobile page header */}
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
  );
};
