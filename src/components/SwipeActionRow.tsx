import React from 'react';

export interface SwipeLeadingAction {
  label: string;
  tone: 'success' | 'accent';
  icon: React.ReactNode;
  onCommit: () => void;
  dismissOnCommit?: boolean;
}

export interface SwipeActionRowControls {
  swipeEnabled: boolean;
}

interface SwipeActionRowProps {
  enabled: boolean;
  leadingAction?: SwipeLeadingAction;
  className?: string;
  children: React.ReactNode | ((controls: SwipeActionRowControls) => React.ReactNode);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Pure CSS Scroll Snap row supporting a leading swipe-right commit lane
 * (e.g. Mark Done / Undo).
 *
 * When `enabled` is false (desktop, SSR, skipped rows), renders children
 * directly with zero scroll-container overhead. Commits require both an
 * observed rest state and a recent passive horizontal touch/wheel gesture
 * so DOM reordering, viewport resize, or visibility toggles never
 * auto-complete tasks or leave rows stalled half-open.
 */
export const SwipeActionRow: React.FC<SwipeActionRowProps> = ({
  enabled,
  leadingAction,
  className,
  children,
}) => {
  const rowRef = React.useRef<HTMLDivElement | null>(null);
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const leadingRef = React.useRef<HTMLDivElement | null>(null);
  const contentRef = React.useRef<HTMLDivElement | null>(null);

  const [isLeadingArmed, setIsLeadingArmed] = React.useState(false);
  const [isDismissing, setIsDismissing] = React.useState(false);

  const hasLeading = Boolean(leadingAction);

  const readyRef = React.useRef(false);
  const hasSeenRestRef = React.useRef(false);
  const isCommittingRef = React.useRef(false);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const touchHorizontalRef = React.useRef(false);
  const userGestureUntilRef = React.useRef(0);
  const unlockTimerRef = React.useRef<number | null>(null);
  const scrollSettleTimerRef = React.useRef<number | null>(null);
  const leadingActionRef = React.useRef(leadingAction);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    leadingActionRef.current = leadingAction;
  }, [leadingAction]);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (unlockTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(unlockTimerRef.current);
        unlockTimerRef.current = null;
      }
      if (scrollSettleTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(scrollSettleTimerRef.current);
        scrollSettleTimerRef.current = null;
      }
    };
  }, []);

  const getRestLeft = React.useCallback((track: HTMLDivElement): number => {
    const content = contentRef.current;
    if (content && content.offsetLeft > 0) {
      return content.offsetLeft;
    }
    return track.clientWidth;
  }, []);

  const isUserGesturing = React.useCallback((): boolean => {
    return (
      touchStartRef.current !== null ||
      performance.now() <= userGestureUntilRef.current
    );
  }, []);

  const recenterToRest = React.useCallback(
    (track: HTMLDivElement, smooth = false) => {
      if (track.clientWidth === 0 || track.offsetParent === null) return;
      const restLeft = getRestLeft(track);
      if (Math.abs(track.scrollLeft - restLeft) <= 1) return;
      if (smooth && !prefersReducedMotion()) {
        track.scrollTo({ left: restLeft, behavior: 'smooth' });
      } else {
        track.scrollLeft = restLeft;
      }
      setIsLeadingArmed(false);
    },
    [getRestLeft],
  );

  // Step 1: Imperatively activate scroll-snap layout and jump to rest position
  // BEFORE attaching IntersectionObservers (Safari/Firefox fallback for scroll-initial-target).
  React.useLayoutEffect(() => {
    const row = rowRef.current;
    const track = trackRef.current;
    if (!enabled || !hasLeading || !row || !track) {
      readyRef.current = false;
      hasSeenRestRef.current = false;
      return;
    }

    row.dataset.swipeReady = 'true';
    hasSeenRestRef.current = false;
    if (track.clientWidth > 0) {
      track.scrollLeft = getRestLeft(track);
    }
    readyRef.current = true;

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        readyRef.current = false;
      };
    }

    const resizeObserver = new ResizeObserver(() => {
      const nextWidth = track.clientWidth;
      if (nextWidth <= 0 || track.offsetParent === null) {
        hasSeenRestRef.current = false;
        return;
      }
      if (!isCommittingRef.current && !isUserGesturing()) {
        recenterToRest(track, false);
      }
    });
    resizeObserver.observe(track);
    if (contentRef.current) {
      resizeObserver.observe(contentRef.current);
    }

    return () => {
      resizeObserver.disconnect();
      readyRef.current = false;
    };
  }, [enabled, hasLeading, getRestLeft, isUserGesturing, recenterToRest]);

  // Track genuine horizontal touch or wheel gestures passively (never blocks native scroll),
  // and passively recover rest position if layout shifts/resizes leave the row half-open.
  React.useEffect(() => {
    const track = trackRef.current;
    if (!enabled || !hasLeading || !track) return;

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

    const recoverIfDrifted = () => {
      if (!readyRef.current || isCommittingRef.current) return;
      if (track.clientWidth === 0 || track.offsetParent === null) return;
      const restLeft = getRestLeft(track);
      if (Math.abs(track.scrollLeft - restLeft) <= 2) {
        hasSeenRestRef.current = true;
        setIsLeadingArmed(false);
        return;
      }
      if (!isUserGesturing()) {
        recenterToRest(track, false);
      }
    };

    const handleScroll = () => {
      if (scrollSettleTimerRef.current !== null) {
        window.clearTimeout(scrollSettleTimerRef.current);
      }
      // Recover immediately when no horizontal gesture is active; otherwise re-check after snap settles.
      const delay = isUserGesturing() ? 220 : 60;
      scrollSettleTimerRef.current = window.setTimeout(() => {
        scrollSettleTimerRef.current = null;
        recoverIfDrifted();
      }, delay);
    };

    const handleScrollEnd = () => {
      if (scrollSettleTimerRef.current !== null) {
        window.clearTimeout(scrollSettleTimerRef.current);
        scrollSettleTimerRef.current = null;
      }
      recoverIfDrifted();
    };

    track.addEventListener('touchstart', handleTouchStart, { passive: true });
    track.addEventListener('touchmove', handleTouchMove, { passive: true });
    track.addEventListener('touchend', handleTouchEnd, { passive: true });
    track.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    track.addEventListener('wheel', handleWheel, { passive: true });
    track.addEventListener('scroll', handleScroll, { passive: true });
    track.addEventListener('scrollend', handleScrollEnd, { passive: true });

    return () => {
      track.removeEventListener('touchstart', handleTouchStart);
      track.removeEventListener('touchmove', handleTouchMove);
      track.removeEventListener('touchend', handleTouchEnd);
      track.removeEventListener('touchcancel', handleTouchEnd);
      track.removeEventListener('wheel', handleWheel);
      track.removeEventListener('scroll', handleScroll);
      track.removeEventListener('scrollend', handleScrollEnd);
      if (scrollSettleTimerRef.current !== null) {
        window.clearTimeout(scrollSettleTimerRef.current);
        scrollSettleTimerRef.current = null;
      }
    };
  }, [enabled, hasLeading, getRestLeft, isUserGesturing, recenterToRest]);

  // Step 2: Observe leading commit lane via IntersectionObserver.
  React.useEffect(() => {
    const track = trackRef.current;
    const row = rowRef.current;
    const leadingNode = leadingRef.current;
    if (
      !enabled ||
      !hasLeading ||
      !track ||
      !row ||
      !leadingNode ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return;
    }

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
        if (!gestureActive && touchStartRef.current === null) {
          // Non-user scroll drift (e.g. viewport resize or visibility restore): snap back to rest.
          recenterToRest(track, false);
          return;
        }

        setIsLeadingArmed(ratio >= 0.22 && gestureActive);

        if (ratio >= 0.72) {
          if (!hasSeenRestRef.current || !gestureActive) {
            recenterToRest(track, false);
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
          recenterToRest(track, true);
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
    return () => {
      leadingObserver.disconnect();
    };
  }, [enabled, hasLeading, recenterToRest]);

  if (!enabled || !hasLeading) {
    const plainContent =
      typeof children === 'function' ? children({ swipeEnabled: false }) : children;
    return <>{plainContent}</>;
  }

  const content =
    typeof children === 'function' ? children({ swipeEnabled: true }) : children;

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
      <div ref={trackRef} className="rs-swipe-track" data-has-leading="true">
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

        <div ref={contentRef} className="rs-swipe-content">
          {content}
        </div>
      </div>
    </div>
  );
};
