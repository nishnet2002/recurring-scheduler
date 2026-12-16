import { describe, expect, it } from 'vitest';
import { createSeedSettings, createSeedTasks } from '../../data/seedData';
import { generateInitialSchedule, validateMove } from '../../engine/scheduler';
import { getDayOfWeekUTC } from '../dates';
import { formatAllowedWeekdaysSummary } from '../weekdayRules';

describe('allowedWeekdays rules', () => {
  it('formats plain-English summaries for never-on, single-day, and subset rules', () => {
    expect(formatAllowedWeekdaysSummary(undefined)).toBe('Any day');
    expect(formatAllowedWeekdaysSummary([1, 2, 3, 4, 5])).toBe(
      'Weekdays only (never Sat, Sun)',
    );
    expect(formatAllowedWeekdaysSummary([1])).toBe('Mondays only');
    expect(formatAllowedWeekdaysSummary([2, 3, 4])).toBe('Any of Tue, Wed, Thu');
  });

  it('schedules tasks only on allowed weekdays and flags disallowed manual moves', () => {
    const start = '2026-12-14'; // Monday
    const settings = createSeedSettings(start);
    const baseTask = createSeedTasks(start)[0];
    const mondayOnly = {
      ...baseTask,
      id: '2M',
      cadenceType: 'weekly' as const,
      intervalDays: 7,
      allowedWeekdays: [1],
    };

    const { occurrences } = generateInitialSchedule([mondayOnly], settings);
    expect(occurrences.length).toBeGreaterThan(10);
    for (const occ of occurrences) {
      expect(getDayOfWeekUTC(occ.scheduledDate)).toBe(1);
    }

    const moveToTuesday = validateMove(
      occurrences[0],
      '2026-12-15',
      [mondayOnly],
      occurrences,
      settings,
    );
    expect(moveToTuesday.hardViolation).toBe(true);
    expect(moveToTuesday.reasons.some((r) => r.includes('Mondays only'))).toBe(true);
  });
});
