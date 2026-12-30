import React from 'react';

interface SwipePeriodPagerProps {
  periodKey: string;
  enabled: boolean;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  prevPreview?: React.ReactNode;
  nextPreview?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Reusable 3-pane native CSS Scroll Snap pager (`Prev | Current | Next`).
 *
 * The active center pane drives the container's vertical height; adjacent
 * preview panes are `aria-hidden` + `inert` and clipped with `position: absolute`
 * so there are zero nested vertical scroll traps or duplicate interactive nodes.
 *
 * Commits are gated on a passive horizontal touch/wheel gesture plus geometric
 * and visibility checks so programmatic `scrollIntoView` calls, mount layout,
 * and hidden->visible transitions never silently flip periods.
 */
export const SwipePeriodPager: React.FC<SwipePeriodPagerProps> = ({
  periodKey,
  enabled,
  canPrev,
  canNext,
  onPrev,
  onNext,
  prevPreview,
  nextPreview,
  children,
  className,
}) => {
  const [isHydrated, setIsHydrated] = React.useState(false);
  const pagerRef = React.useRef<HTMLDivElement | null>(null);
  const prevRef = React.useRef<HTMLDivElement | null>(null);
  const currentRef = React.useRef<HTMLDivElement | null>(null);
  const nextRef = React.useRef<HTMLDivElement | null>(null);

  const isResettingRef = React.useRef(false);
  const suppressUntilRef = React.useRef(0);
  const lastWidthRef = React.useRef(0);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const touchHorizontalRef = React.useRef(false);
  const userGestureUntilRef = React.useRef(0);
  const onPrevRef = React.useRef(onPrev);
  const onNextRef = React.useRef(onNext);
  const canPrevRef = React.useRef(canPrev);
  const canNextRef = React.useRef(canNext);

  React.useEffect(() => {
    setIsHydrated(true);
  }, []);

  React.useEffect(() => {
    onPrevRef.current = onPrev;
    onNextRef.current = onNext;
    canPrevRef.current = canPrev;
    canNextRef.current = canNext;
  }, [onPrev, onNext, canPrev, canNext]);

  const active = enabled && isHydrated && (canPrev || canNext);

  // Track genuine horizontal touch or wheel gestures passively (never blocks native scroll).
  React.useEffect(() => {
    const pager = pagerRef.current;
    if (!active || !pager) return;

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
        suppressUntilRef.current = 0;
        userGestureUntilRef.current = performance.now() + 2000;
      }
    };

    const handleTouchEnd = () => {
      if (touchHorizontalRef.current) {
        userGestureUntilRef.current = performance.now() + 1800;
      }
      touchStartRef.current = null;
      touchHorizontalRef.current = false;
    };

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) >= 4) {
        suppressUntilRef.current = 0;
        userGestureUntilRef.current = performance.now() + 1200;
      }
    };

    pager.addEventListener('touchstart', handleTouchStart, { passive: true });
    pager.addEventListener('touchmove', handleTouchMove, { passive: true });
    pager.addEventListener('touchend', handleTouchEnd, { passive: true });
    pager.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    pager.addEventListener('wheel', handleWheel, { passive: true });

    return () => {
      pager.removeEventListener('touchstart', handleTouchStart);
      pager.removeEventListener('touchmove', handleTouchMove);
      pager.removeEventListener('touchend', handleTouchEnd);
      pager.removeEventListener('touchcancel', handleTouchEnd);
      pager.removeEventListener('wheel', handleWheel);
    };
  }, [active]);

  const getRestLeft = React.useCallback((pager: HTMLDivElement) => {
    const current = currentRef.current;
    if (current) return current.offsetLeft;
    return canPrevRef.current ? pager.clientWidth : 0;
  }, []);

  const getStride = React.useCallback((pager: HTMLDivElement) => {
    const current = currentRef.current;
    const prev = prevRef.current;
    const next = nextRef.current;
    if (current && prev && current.offsetLeft > prev.offsetLeft) {
      return current.offsetLeft - prev.offsetLeft;
    }
    if (next && current && next.offsetLeft > current.offsetLeft) {
      return next.offsetLeft - current.offsetLeft;
    }
    return pager.clientWidth;
  }, []);

  // Align synchronously to the current pane whenever the period, bounds, or visibility change.
  React.useLayoutEffect(() => {
    const pager = pagerRef.current;
    if (!active || !pager) return;

    isResettingRef.current = true;
    suppressUntilRef.current = performance.now() + 200;
    const width = pager.clientWidth;
    lastWidthRef.current = width;
    if (width > 0) {
      pager.scrollLeft = getRestLeft(pager);
    }

    let rafId = window.requestAnimationFrame(() => {
      isResettingRef.current = false;
    });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        const nextWidth = pager.clientWidth;
        if (nextWidth <= 0) {
          lastWidthRef.current = 0;
          isResettingRef.current = true;
          return;
        }
        if (Math.abs(nextWidth - lastWidthRef.current) <= 1) {
          return;
        }
        lastWidthRef.current = nextWidth;
        isResettingRef.current = true;
        suppressUntilRef.current = performance.now() + 200;
        pager.scrollLeft = getRestLeft(pager);
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          isResettingRef.current = false;
        });
      });
      resizeObserver.observe(pager);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [active, periodKey, canPrev, canNext, getRestLeft]);

  // Listen for snap commit via `scrollsnapchange` (Chromium) or IntersectionObserver fallback (Safari/Firefox).
  React.useEffect(() => {
    const pager = pagerRef.current;
    if (!active || !pager) return;

    const isUserGestureActive = () => performance.now() <= userGestureUntilRef.current;

    const snapBackToCurrent = () => {
      const width = pager.clientWidth;
      if (width <= 0) return;
      const restLeft = getRestLeft(pager);
      if (Math.abs(pager.scrollLeft - restLeft) > 2) {
        isResettingRef.current = true;
        suppressUntilRef.current = performance.now() + 200;
        pager.scrollLeft = restLeft;
        window.requestAnimationFrame(() => {
          isResettingRef.current = false;
        });
      }
    };

    const commitPane = (pane: string | undefined) => {
      if (isResettingRef.current) return;
      if (pager.offsetParent === null || pager.clientWidth <= 0) return;

      const stride = getStride(pager);
      const restLeft = getRestLeft(pager);

      // Recover cleanly if a non-user scroll (e.g. scrollIntoView) pushed the pager off center.
      if (!isUserGestureActive() || performance.now() < suppressUntilRef.current) {
        if (Math.abs(pager.scrollLeft - restLeft) > 2) {
          snapBackToCurrent();
        }
        return;
      }

      if (pane === 'prev' && canPrevRef.current && pager.scrollLeft < restLeft - stride * 0.75) {
        userGestureUntilRef.current = 0;
        isResettingRef.current = true;
        suppressUntilRef.current = performance.now() + 200;
        onPrevRef.current();
      } else if (
        pane === 'next' &&
        canNextRef.current &&
        pager.scrollLeft > restLeft + stride * 0.75
      ) {
        userGestureUntilRef.current = 0;
        isResettingRef.current = true;
        suppressUntilRef.current = performance.now() + 200;
        onNextRef.current();
      }
    };

    // Guard passive scrolls that happen without a horizontal user gesture (e.g. scrollIntoView inline alignment).
    let recoverRafId: number | null = null;
    const handleScroll = () => {
      if (isResettingRef.current || isUserGestureActive()) return;
      if (recoverRafId !== null) return;
      recoverRafId = window.requestAnimationFrame(() => {
        recoverRafId = null;
        if (isResettingRef.current || isUserGestureActive()) return;
        if (pager.offsetParent === null || pager.clientWidth <= 0) return;
        snapBackToCurrent();
      });
    };
    pager.addEventListener('scroll', handleScroll, { passive: true });

    if ('onscrollsnapchange' in HTMLElement.prototype) {
      const handleSnapChange = (event: Event) => {
        const target = (event as Event & { snapTargetInline?: HTMLElement | null })
          .snapTargetInline;
        commitPane(target?.dataset.pane);
      };
      pager.addEventListener('scrollsnapchange', handleSnapChange);
      return () => {
        pager.removeEventListener('scroll', handleScroll);
        pager.removeEventListener('scrollsnapchange', handleSnapChange);
        if (recoverRafId !== null) window.cancelAnimationFrame(recoverRafId);
      };
    }

    if (typeof IntersectionObserver === 'undefined') {
      return () => {
        pager.removeEventListener('scroll', handleScroll);
        if (recoverRafId !== null) window.cancelAnimationFrame(recoverRafId);
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.92) {
            const el = entry.target as HTMLElement;
            commitPane(el.dataset.pane);
          }
        }
      },
      {
        root: pager,
        threshold: [0.92],
      },
    );
    if (prevRef.current) observer.observe(prevRef.current);
    if (nextRef.current) observer.observe(nextRef.current);

    return () => {
      pager.removeEventListener('scroll', handleScroll);
      if (recoverRafId !== null) window.cancelAnimationFrame(recoverRafId);
      observer.disconnect();
    };
  }, [active, periodKey, canPrev, canNext, getRestLeft, getStride]);

  if (!active) {
    return <>{children}</>;
  }

  return (
    <div
      ref={pagerRef}
      data-period-pager="true"
      className={`rs-period-pager ${className ?? ''}`}
    >
      {canPrev && (
        <div
          ref={prevRef}
          data-pane="prev"
          aria-hidden="true"
          inert
          className="rs-period-pane rs-period-pane-preview"
        >
          <div className="rs-period-pane-preview-inner">{prevPreview}</div>
        </div>
      )}

      <div ref={currentRef} data-pane="current" className="rs-period-pane">
        {children}
      </div>

      {canNext && (
        <div
          ref={nextRef}
          data-pane="next"
          aria-hidden="true"
          inert
          className="rs-period-pane rs-period-pane-preview"
        >
          <div className="rs-period-pane-preview-inner">{nextPreview}</div>
        </div>
      )}
    </div>
  );
};
