import React from 'react';

export interface SwipeLeadingAction {
  label: string;
  tone: 'success' | 'accent';
  icon: React.ReactNode;
  onCommit: () => void;
  dismissOnCommit?: boolean;
}

export interface SwipeTrailingAction {
  id: string;
  label: string;
  ariaLabel: string;
  icon: React.ReactNode;
  tone: 'accent' | 'warning';
  onClick: () => void;
}

export interface SwipeActionRowControls {
  isTrailingOpen: boolean;
  toggleTrailing: () => void;
  closeTrailing: () => void;
  swipeEnabled: boolean;
}

interface SwipeActionRowProps {
  enabled: boolean;
  leadingAction?: SwipeLeadingAction;
  trailingActions?: SwipeTrailingAction[];
  className?: string;
  children: React.ReactNode | ((controls: SwipeActionRowControls) => React.ReactNode);
}

const activeClosers = new Set<() => void>();
const noop = () => {};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Pure CSS Scroll Snap row supporting asymmetric mobile gestures:
 * - Swipe right (leading lane): commit immediately (e.g. Mark Done / Undo).
 * - Swipe left (trailing tray): snap open action buttons (e.g. Move / Skip).
 *
 * When `enabled` is false (desktop, SSR, skipped rows), renders children
 * directly with zero scroll-container overhead. Commits require both an
 * observed rest state and a recent passive horizontal touch/wheel gesture
 * so DOM reordering or visibility toggles never auto-complete tasks.
 */
export const SwipeActionRow: React.FC<SwipeActionRowProps> = ({
  enabled,
  leadingAction,
  trailingActions,
  className,
  children,
}) => {
  const rowRef = React.useRef<HTMLDivElement | null>(null);
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const leadingRef = React.useRef<HTMLDivElement | null>(null);
  const trailingRef = React.useRef<HTMLDivElement | null>(null);

  const [isLeadingArmed, setIsLeadingArmed] = React.useState(false);
  const [isTrailingOpen, setIsTrailingOpen] = React.useState(false);
  const [isDismissing, setIsDismissing] = React.useState(false);

  const hasLeading = Boolean(leadingAction);
  const hasTrailing = Boolean(trailingActions && trailingActions.length > 0);

  const readyRef = React.useRef(false);
  const hasSeenRestRef = React.useRef(false);
  const isCommittingRef = React.useRef(false);
  const isTrailingOpenRef = React.useRef(false);
  const lastWidthRef = React.useRef(0);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const touchHorizontalRef = React.useRef(false);
  const userGestureUntilRef = React.useRef(0);
  const unlockTimerRef = React.useRef<number | null>(null);
  const focusFirstTrailingRef = React.useRef(false);
  const leadingActionRef = React.useRef(leadingAction);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    leadingActionRef.current = leadingAction;
  }, [leadingAction]);

  React.useEffect(() => {
    isTrailingOpenRef.current = isTrailingOpen;
  }, [isTrailingOpen]);

  React.useEffect(() => {
    if (!hasTrailing && isTrailingOpen) {
      setIsTrailingOpen(false);
      isTrailingOpenRef.current = false;
    }
  }, [hasTrailing, isTrailingOpen]);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (unlockTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(unlockTimerRef.current);
        unlockTimerRef.current = null;
      }
    };
  }, []);

  const closeTrailing = React.useCallback(
    (instant = false) => {
      const track = trackRef.current;
      if (track) {
        const restLeft = hasLeading ? track.clientWidth : 0;
        track.scrollTo({
          left: restLeft,
          behavior: instant || prefersReducedMotion() ? 'auto' : 'smooth',
        });
      }
      setIsTrailingOpen(false);
      isTrailingOpenRef.current = false;
    },
    [hasLeading],
  );

  const selfCloserRef = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    const fn = () => {
      if (isTrailingOpenRef.current) {
        closeTrailing(false);
      }
    };
    const prev = selfCloserRef.current;
    activeClosers.delete(prev);
    selfCloserRef.current = fn;
    if (enabled && hasTrailing) {
      activeClosers.add(fn);
    }
    return () => {
      activeClosers.delete(fn);
    };
  }, [enabled, hasTrailing, closeTrailing]);

  const openTrailing = React.useCallback(
    (focusFirst = false) => {
      const track = trackRef.current;
      if (!track || !hasTrailing) return;
      for (const closer of activeClosers) {
        if (closer !== selfCloserRef.current) {
          closer();
        }
      }
      focusFirstTrailingRef.current = focusFirst;
      setIsTrailingOpen(true);
      isTrailingOpenRef.current = true;
      track.scrollTo({
        left: track.scrollWidth,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    },
    [hasTrailing],
  );

  const toggleTrailing = React.useCallback(() => {
    if (isTrailingOpenRef.current) {
      closeTrailing(false);
    } else {
      openTrailing(true);
    }
  }, [closeTrailing, openTrailing]);

  React.useEffect(() => {
    if (isTrailingOpen && focusFirstTrailingRef.current) {
      focusFirstTrailingRef.current = false;
      const firstBtn = trailingRef.current?.querySelector('button');
      if (firstBtn instanceof HTMLButtonElement) {
        firstBtn.focus({ preventScroll: true });
      }
    }
  }, [isTrailingOpen]);

  // Step 1: Imperatively activate scroll-snap layout and jump to rest position
  // BEFORE attaching IntersectionObservers (Safari/Firefox fallback for scroll-initial-target).
  React.useLayoutEffect(() => {
    const row = rowRef.current;
    const track = trackRef.current;
    if (!enabled || !row || !track) {
      readyRef.current = false;
      hasSeenRestRef.current = false;
      return;
    }

    row.dataset.swipeReady = 'true';
    const w = track.clientWidth;
    lastWidthRef.current = w;
    hasSeenRestRef.current = false;
    if (hasLeading && w > 0) {
      track.scrollLeft = w;
    } else if (!hasLeading) {
      track.scrollLeft = 0;
    }
    readyRef.current = true;

    if (typeof ResizeObserver === 'undefined') return;
    const resizeObserver = new ResizeObserver(() => {
      const nextWidth = track.clientWidth;
      if (nextWidth <= 0) {
        lastWidthRef.current = 0;
        hasSeenRestRef.current = false;
        return;
      }
      if (Math.abs(nextWidth - lastWidthRef.current) <= 1) {
        return;
      }
      lastWidthRef.current = nextWidth;
      if (hasLeading && !isCommittingRef.current) {
        track.scrollLeft = nextWidth;
        if (isTrailingOpenRef.current) {
          setIsTrailingOpen(false);
          isTrailingOpenRef.current = false;
        }
      }
    });
    resizeObserver.observe(track);

    return () => {
      resizeObserver.disconnect();
      readyRef.current = false;
    };
  }, [enabled, hasLeading, hasTrailing]);

  // Track genuine horizontal touch or wheel gestures passively (never blocks native scroll).
  React.useEffect(() => {
    const track = trackRef.current;
    if (!enabled || !track) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      touchHorizontalRef.current = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      const start = touchStartRef.current;
      if (!start || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - start.x);
      const dy = Math.abs(touch.clientY - start.y);
      if (dx > 12 && dx > dy) {
        touchHorizontalRef.current = true;
        userGestureUntilRef.current = performance.now() + 2000;
      }
    };

    const handleTouchEnd = () => {
      if (touchHorizontalRef.current) {
        userGestureUntilRef.current = performance.now() + 1200;
      }
      touchStartRef.current = null;
      touchHorizontalRef.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) >= 4) {
        userGestureUntilRef.current = performance.now() + 1200;
      }
    };

    track.addEventListener('touchstart', handleTouchStart, { passive: true });
    track.addEventListener('touchmove', handleTouchMove, { passive: true });
    track.addEventListener('touchend', handleTouchEnd, { passive: true });
    track.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    track.addEventListener('wheel', handleWheel, { passive: true });

    return () => {
      track.removeEventListener('touchstart', handleTouchStart);
      track.removeEventListener('touchmove', handleTouchMove);
      track.removeEventListener('touchend', handleTouchEnd);
      track.removeEventListener('touchcancel', handleTouchEnd);
      track.removeEventListener('wheel', handleWheel);
    };
  }, [enabled, hasLeading, hasTrailing]);

  // Step 2: Observe leading commit lane and trailing action tray via IntersectionObserver.
  React.useEffect(() => {
    const track = trackRef.current;
    const row = rowRef.current;
    if (!enabled || !track || !row || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observers: IntersectionObserver[] = [];

    if (hasLeading && leadingRef.current) {
      const leadingNode = leadingRef.current;
      const leadingObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry || !readyRef.current) return;
          if (track.clientWidth === 0 || track.offsetParent === null) return;
          if (entry.rootBounds && entry.rootBounds.width === 0) return;

          const ratio = entry.intersectionRatio;

          if (ratio < 0.05) {
            hasSeenRestRef.current = true;
            setIsLeadingArmed(false);
            if (isCommittingRef.current) {
              isCommittingRef.current = false;
              if (unlockTimerRef.current !== null) {
                window.clearTimeout(unlockTimerRef.current);
                unlockTimerRef.current = null;
              }
            }
            return;
          }

          if (isCommittingRef.current) return;

          const gestureActive = performance.now() <= userGestureUntilRef.current;
          setIsLeadingArmed(ratio >= 0.22 && gestureActive);

          if (ratio >= 0.72) {
            if (!hasSeenRestRef.current || !gestureActive) {
              track.scrollLeft = track.clientWidth;
              setIsLeadingArmed(false);
              return;
            }

            const action = leadingActionRef.current;
            if (!action) return;
            isCommittingRef.current = true;
            setIsLeadingArmed(true);

            if (action.dismissOnCommit) {
              setIsDismissing(true);
              const finishDismiss = () => {
                if (!mountedRef.current) return;
                action.onCommit();
              };
              const reduced = prefersReducedMotion();
              if (!reduced && typeof row.animate === 'function') {
                const startHeight = row.getBoundingClientRect().height;
                const anim = row.animate(
                  [
                    { height: `${startHeight}px`, opacity: 1 },
                    { height: '0px', opacity: 0 },
                  ],
                  { duration: 200, easing: 'ease-out', fill: 'forwards' },
                );
                void anim.finished.then(finishDismiss, finishDismiss);
              } else {
                finishDismiss();
              }
              return;
            }

            action.onCommit();
            const restLeft = track.clientWidth;
            track.scrollTo({
              left: restLeft,
              behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            });
            setIsLeadingArmed(false);
            if (unlockTimerRef.current !== null) {
              window.clearTimeout(unlockTimerRef.current);
            }
            unlockTimerRef.current = window.setTimeout(() => {
              isCommittingRef.current = false;
              unlockTimerRef.current = null;
            }, 1200);
          }
        },
        {
          root: track,
          threshold: [0.02, 0.22, 0.72],
        },
      );
      leadingObserver.observe(leadingNode);
      observers.push(leadingObserver);
    }

    if (hasTrailing && trailingRef.current) {
      const trailingNode = trailingRef.current;
      const trailingObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (!entry || !readyRef.current) return;
          if (track.clientWidth === 0 || track.offsetParent === null) return;
          if (entry.rootBounds && entry.rootBounds.width === 0) return;
          if (entry.intersectionRatio >= 0.1) {
            if (!isTrailingOpenRef.current) {
              for (const closer of activeClosers) {
                if (closer !== selfCloserRef.current) {
                  closer();
                }
              }
              setIsTrailingOpen(true);
              isTrailingOpenRef.current = true;
            }
          } else if (entry.intersectionRatio < 0.05) {
            if (isTrailingOpenRef.current) {
              setIsTrailingOpen(false);
              isTrailingOpenRef.current = false;
            }
          }
        },
        {
          root: track,
          threshold: [0.05, 0.85],
        },
      );
      trailingObserver.observe(trailingNode);
      observers.push(trailingObserver);
    }

    return () => {
      for (const observer of observers) observer.disconnect();
    };
  }, [enabled, hasLeading, hasTrailing]);

  // Passive scroll fallback to keep trailing tray open/closed state in sync during fast flings.
  React.useEffect(() => {
    const track = trackRef.current;
    if (!enabled || !track || !hasTrailing) return;
    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!readyRef.current || track.clientWidth === 0 || track.offsetParent === null) return;
        const restLeft = hasLeading ? track.clientWidth : 0;
        const open = track.scrollLeft > restLeft + 24;
        if (open !== isTrailingOpenRef.current) {
          if (open) {
            for (const closer of activeClosers) {
              if (closer !== selfCloserRef.current) {
                closer();
              }
            }
          }
          setIsTrailingOpen(open);
          isTrailingOpenRef.current = open;
        }
      });
    };
    track.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      track.removeEventListener('scroll', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, hasLeading, hasTrailing]);

  const handleContentFocusIn = React.useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (!isTrailingOpenRef.current) return;
      if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
        closeTrailing(false);
      }
    },
    [closeTrailing],
  );

  if (!enabled || (!hasLeading && !hasTrailing)) {
    const plainContent =
      typeof children === 'function'
        ? children({
            isTrailingOpen: false,
            toggleTrailing: noop,
            closeTrailing: noop,
            swipeEnabled: false,
          })
        : children;
    return <>{plainContent}</>;
  }

  const content =
    typeof children === 'function'
      ? children({
          isTrailingOpen,
          toggleTrailing,
          closeTrailing: () => closeTrailing(false),
          swipeEnabled: true,
        })
      : children;

  const leadingToneClass =
    leadingAction?.tone === 'accent'
      ? 'bg-[var(--rs-accent)] text-[var(--rs-accent-ink)]'
      : 'bg-[var(--rs-success-solid)] text-[var(--rs-success-solid-ink)]';

  return (
    <div
      ref={rowRef}
      className={`rs-swipe-row ${isDismissing ? 'is-dismissing' : ''} ${className ?? ''}`}
      inert={isDismissing || undefined}
    >
      <div
        ref={trackRef}
        className="rs-swipe-track"
        data-has-leading={hasLeading ? 'true' : 'false'}
        data-has-trailing={hasTrailing ? 'true' : 'false'}
      >
        {leadingAction && (
          <div
            ref={leadingRef}
            aria-hidden="true"
            className={`rs-swipe-leading ${leadingToneClass} ${isLeadingArmed ? 'is-armed' : ''}`}
          >
            <div className="rs-swipe-leading-badge flex items-center gap-1.5 text-sm font-semibold">
              {leadingAction.icon}
              <span>{leadingAction.label}</span>
            </div>
          </div>
        )}

        <div className="rs-swipe-content" onFocus={handleContentFocusIn}>
          {content}
        </div>

        {hasTrailing && trailingActions && (
          <div
            ref={trailingRef}
            role="group"
            aria-label="Row actions"
            inert={!isTrailingOpen || undefined}
            className="rs-swipe-trailing"
          >
            {trailingActions.map((action) => (
              <button
                key={action.id}
                type="button"
                tabIndex={isTrailingOpen ? 0 : -1}
                aria-label={action.ariaLabel}
                onClick={() => {
                  closeTrailing(true);
                  action.onClick();
                }}
                className={`flex min-w-[74px] cursor-pointer flex-col items-center justify-center gap-1 px-2 text-xs font-semibold transition-colors ${
                  action.tone === 'warning'
                    ? 'bg-[var(--rs-warning-solid)] text-[var(--rs-warning-solid-ink)] hover:bg-[var(--rs-warning-solid-hover)]'
                    : 'bg-[var(--rs-accent)] text-[var(--rs-accent-ink)] hover:bg-[var(--rs-accent-hover)]'
                }`}
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
