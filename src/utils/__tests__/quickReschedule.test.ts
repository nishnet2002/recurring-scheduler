import { describe, expect, it } from 'vitest';
import { createSeedSettings, createSeedTasks } from '../../data/seedData';
import type { TaskOccurrence } from '../../types/schedule';
import { findQuickRescheduleOptions } from '../quickReschedule';

describe('findQuickRescheduleOptions', () => {
  const START = '2026-12-14';
  const tasks = createSeedTasks(START);
  const settings = createSeedSettings(START);

  it('returns Tomorrow, Next light day, and +1 Week without duplicate dates', () => {
    const targetOcc: TaskOccurrence = {
      occurrenceId: 'occ-1e1',
      taskId: '1E1',
      scheduledDate: '2026-12-16',
      originalDate: '2026-12-16',
      status: 'pending',
      isPinned: false,
    };
    const busyTomorrow: TaskOccurrence = {
      occurrenceId: 'occ-1a1',
      taskId: '1A1',
      scheduledDate: '2026-12-17',
      originalDate: '2026-12-17',
      status: 'pending',
      isPinned: false,
    };

    const options = findQuickRescheduleOptions(
      targetOcc,
      tasks,
      [targetOcc, busyTomorrow],
      settings,
      '2026-12-16',
    );

    expect(options.map((o) => o.id)).toEqual(['tomorrow', 'next_light_day', 'next_week']);
    // Tomorrow (Dec 17) conflicts with another 4-week task (1A1)
    expect(options[0].date).toBe('2026-12-17');
    expect(options[0].hardViolation).toBe(true);
    // Next light day skips Dec 17 conflict and picks Dec 18 (0 pts, optimal)
    expect(options[1].date).toBe('2026-12-18');
    expect(options[1].hardViolation).toBe(false);
    expect(options[1].severity).toBe('optimal');
    expect(options[1].dayPoints).toBe(0);
    // +1 Week picks Dec 23
    expect(options[2].date).toBe('2026-12-23');
    expect(new Set(options.map((o) => o.date)).size).toBe(options.length);
  });

  it('deduplicates when Tomorrow is already the next optimal light day', () => {
    const targetOcc: TaskOccurrence = {
      occurrenceId: 'occ-2b',
      taskId: '2B',
      scheduledDate: '2026-12-16',
      originalDate: '2026-12-16',
      status: 'pending',
      isPinned: false,
    };

    const options = findQuickRescheduleOptions(
      targetOcc,
      tasks,
      [targetOcc],
      settings,
      '2026-12-16',
    );

    expect(options.map((o) => o.id)).toEqual(['tomorrow', 'next_week']);
    expect(options[0].date).toBe('2026-12-17');
    expect(options[0].severity).toBe('optimal');
    expect(options[1].date).toBe('2026-12-23');
  });
});
