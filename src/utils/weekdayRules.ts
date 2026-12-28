import type { BlackoutWindow, NthWeekdayRule } from '../types/schedule';
import { formatUTCDateISO, parseISODateUTC } from './dates';

const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const FULL_DAY_PLURALS = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
] as const;

export const ALL_WEEKDAYS: number[] = [1, 2, 3, 4, 5, 6, 0];

export function normalizeAllowedWeekdays(days?: number[]): number[] | undefined {
  if (!days || days.length === 0) return undefined;
  const unique = Array.from(new Set(days.filter((d) => d >= 0 && d <= 6)));
  if (unique.length === 0 || unique.length === 7) return undefined;
  return unique.sort((a, b) => a - b);
}

export function formatAllowedWeekdaysSummary(days?: number[]): string {
  const normalized = normalizeAllowedWeekdays(days);
  if (!normalized) return 'Any day';

  const set = new Set(normalized);
  if (normalized.length === 1) {
    return `${FULL_DAY_PLURALS[normalized[0]]} only`;
  }
  if (
    normalized.length === 5 &&
    [1, 2, 3, 4, 5].every((d) => set.has(d))
  ) {
    return 'Weekdays only (never Sat, Sun)';
  }
  if (normalized.length === 2 && set.has(0) && set.has(6)) {
    return 'Weekends only';
  }
  if (normalized.length >= 5) {
    const excluded = [1, 2, 3, 4, 5, 6, 0].filter((d) => !set.has(d));
    return `Never on ${excluded.map((d) => SHORT_DAY_NAMES[d]).join(', ')}`;
  }
  const ordered = [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d));
  return `Any of ${ordered.map((d) => SHORT_DAY_NAMES[d]).join(', ')}`;
}

/**
 * Returns the YYYY-MM-DD of the Nth weekday (1..4 or -1 for Last) in the given month (1..12).
 * Uses pure UTC arithmetic to avoid DST / local timezone shifts.
 */
export function getNthWeekdayOfMonth(
  year: number,
  month1To12: number,
  nth: 1 | 2 | 3 | 4 | -1,
  weekday: number,
): string {
  const targetDow = ((weekday % 7) + 7) % 7;
  const daysInMonth = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();

  if (nth === -1) {
    const lastDow = new Date(Date.UTC(year, month1To12 - 1, daysInMonth)).getUTCDay();
    const diffBack = (lastDow - targetDow + 7) % 7;
    return formatUTCDateISO(Date.UTC(year, month1To12 - 1, daysInMonth - diffBack));
  }

  const firstDow = new Date(Date.UTC(year, month1To12 - 1, 1)).getUTCDay();
  const offset = (targetDow - firstDow + 7) % 7;
  const day = 1 + offset + (nth - 1) * 7;
  const clampedDay = Math.min(daysInMonth, day);
  return formatUTCDateISO(Date.UTC(year, month1To12 - 1, clampedDay));
}

export function matchesNthWeekdayRule(iso: string, rule: NthWeekdayRule): boolean {
  const dt = new Date(parseISODateUTC(iso));
  const target = getNthWeekdayOfMonth(
    dt.getUTCFullYear(),
    dt.getUTCMonth() + 1,
    rule.nth,
    rule.weekday,
  );
  return iso === target;
}

const ORDINAL_LABELS: Record<NthWeekdayRule['nth'], string> = {
  1: '1st',
  2: '2nd',
  3: '3rd',
  4: '4th',
  [-1]: 'Last',
};

export function formatNthWeekdayRule(rule: NthWeekdayRule): string {
  const ord = ORDINAL_LABELS[rule.nth];
  const day = SHORT_DAY_NAMES[((rule.weekday % 7) + 7) % 7];
  return `${ord} ${day} of month`;
}

export function isDateInBlackout(
  iso: string,
  windows?: BlackoutWindow[],
): BlackoutWindow | undefined {
  if (!windows || windows.length === 0) return undefined;
  return windows.find((w) => iso >= w.startDate && iso <= w.endDate);
}
