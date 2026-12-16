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
