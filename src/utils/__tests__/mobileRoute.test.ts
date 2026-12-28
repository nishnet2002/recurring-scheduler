import { describe, expect, it } from 'vitest';
import { parseRouteHash, serializeRouteHash } from '../mobileRoute';

describe('mobileRoute hash serialization', () => {
  it('round-trips every mobile page route cleanly', () => {
    const routes = [
      { kind: 'home' as const },
      { kind: 'catalog' as const },
      { kind: 'catalog' as const, editTaskId: '1A1' },
      { kind: 'add' as const },
      { kind: 'settings' as const },
      { kind: 'about' as const },
      { kind: 'catch-up' as const },
      { kind: 'task' as const, taskId: '1A1' },
      { kind: 'task' as const, taskId: 'TASK/WITH SPACE' },
      { kind: 'move' as const, occurrenceId: 'occ-42' },
      { kind: 'move' as const, occurrenceId: 'occ-42', targetDate: '2026-12-25' },
      { kind: 'skip' as const, occurrenceId: 'occ-99' },
    ];

    for (const route of routes) {
      const hash = serializeRouteHash(route);
      expect(parseRouteHash(hash)).toEqual(route);
    }
  });

  it('falls back to home for empty or unknown hashes', () => {
    expect(parseRouteHash('')).toEqual({ kind: 'home' });
    expect(parseRouteHash('#')).toEqual({ kind: 'home' });
    expect(parseRouteHash('#/unknown/path')).toEqual({ kind: 'home' });
  });
});
