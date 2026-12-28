import React from 'react';
import { getTodayISO } from '../utils/dates';

const MIDNIGHT_BUFFER_MS = 50;
const MIN_TIMEOUT_MS = 1000;

/**
 * Returns milliseconds until the next local midnight (plus a tiny buffer so
 * getTodayISO() reliably reflects the new calendar day).
 */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    MIDNIGHT_BUFFER_MS,
  );
  return Math.max(MIN_TIMEOUT_MS, nextMidnight.getTime() - now.getTime());
}

/**
 * Reactive local YYYY-MM-DD date string that automatically refreshes across
 * local midnight and whenever the browser tab/PWA returns to the foreground.
 */
export function useTodayIso(): string {
  const [todayIso, setTodayIso] = React.useState<string>(() => getTodayISO());

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    let timerId: number | undefined;

    const syncToday = () => {
      const current = getTodayISO();
      setTodayIso((prev) => (prev === current ? prev : current));
    };

    const scheduleNextMidnight = () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        syncToday();
        scheduleNextMidnight();
      }, msUntilNextLocalMidnight());
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        syncToday();
        scheduleNextMidnight();
      }
    };

    const handleFocus = () => {
      syncToday();
    };

    scheduleNextMidnight();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return todayIso;
}
