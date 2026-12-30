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
 * gracefully falling back to a direct synchronous update otherwise.
 */
export function runDirectionalViewTransition(
  type: DirectionalTransitionType,
  update: () => void,
): void {
  if (!supportsDirectionalViewTransitions()) {
    update();
    return;
  }

  const startViewTransition = getStartViewTransition();
  if (!startViewTransition) {
    update();
    return;
  }
  try {
    startViewTransition({
      update: () => {
        flushSync(update);
      },
      types: [type],
    });
  } catch {
    update();
  }
}
