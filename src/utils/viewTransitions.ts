import { flushSync } from 'react-dom';

export type DirectionalTransitionType = 'drill-in' | 'drill-out';

interface StartViewTransitionFn {
  (options: { update: () => void; types: string[] }): { finished: Promise<void> };
}

function getStartViewTransition(): StartViewTransitionFn | null {
  if (typeof document === 'undefined') return null;
  const candidate = (document as unknown as { startViewTransition?: unknown })
    .startViewTransition;
  return typeof candidate === 'function'
    ? (candidate.bind(document) as StartViewTransitionFn)
    : null;
}

/**
 * Returns true when the browser supports typed View Transitions, the page is
 * visible, and the user has not requested reduced motion.
 */
export function supportsDirectionalViewTransitions(): boolean {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') {
    return false;
  }
  if (!getStartViewTransition()) {
    return false;
  }
  if (
    typeof CSS === 'undefined' ||
    typeof CSS.supports !== 'function' ||
    !CSS.supports('selector(:active-view-transition-type(drill-in))')
  ) {
    return false;
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  return true;
}

/**
 * Runs a state update inside a typed View Transition when supported,
 * gracefully falling back to a direct update otherwise. The optional
 * `afterFlush` hook runs after the new DOM commits (before the new snapshot
 * is captured during a View Transition) so scroll resets don't disturb the
 * outgoing snapshot.
 */
export function runDirectionalViewTransition(
  type: DirectionalTransitionType,
  update: () => void,
  afterFlush?: () => void,
): void {
  const runFallback = () => {
    update();
    if (!afterFlush) return;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => afterFlush());
    } else {
      afterFlush();
    }
  };

  if (!supportsDirectionalViewTransitions()) {
    runFallback();
    return;
  }

  const startViewTransition = getStartViewTransition();
  if (!startViewTransition) {
    runFallback();
    return;
  }
  try {
    startViewTransition({
      update: () => {
        flushSync(update);
        afterFlush?.();
      },
      types: [type],
    });
  } catch {
    runFallback();
  }
}
