import { describe, expect, it } from 'vitest';
import {
  parseHomeModeHash,
  parseRouteHash,
  serializeHomeModeHash,
  serializeRouteHash,
} from '../mobileRoute';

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
      { kind: 'task' as const, taskId: '1A1', occurrenceId: 'occ-42' },
      { kind: 'task' as const, taskId: 'TASK/WITH SPACE' },
      { kind: 'task' as const, taskId: 'TASK/WITH SPACE', occurrenceId: 'occ/99' },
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

  it('round-trips Today and Plan entry-path hashes and ignores non-mode hashes', () => {
    expect(serializeHomeModeHash('today', 'week')).toBe('#/today');
    expect(serializeHomeModeHash('today', 'month')).toBe('#/today');
    expect(serializeHomeModeHash('plan', 'week')).toBe('#/plan');
    expect(serializeHomeModeHash('plan', 'month')).toBe('#/plan/month');
    expect(serializeHomeModeHash('plan', 'tasks')).toBe('#/plan/tasks');
    expect(serializeHomeModeHash('plan', 'overview')).toBe('#/plan/overview');

    expect(parseHomeModeHash('#/today')).toEqual({ mode: 'today', planTab: 'week' });
    expect(parseHomeModeHash('#/today?ref=pwa')).toEqual({ mode: 'today', planTab: 'week' });
    expect(parseHomeModeHash('#/plan')).toEqual({ mode: 'plan', planTab: 'week' });
    expect(parseHomeModeHash('#/plan/week')).toEqual({ mode: 'plan', planTab: 'week' });
    expect(parseHomeModeHash('#/plan/month')).toEqual({ mode: 'plan', planTab: 'month' });
    expect(parseHomeModeHash('#/plan/tasks')).toEqual({ mode: 'plan', planTab: 'tasks' });
    expect(parseHomeModeHash('#/plan/overview')).toEqual({ mode: 'plan', planTab: 'overview' });
    expect(parseHomeModeHash('#/plan/unknown')).toEqual({ mode: 'plan', planTab: 'week' });

    for (const ignored of [
      '',
      '#',
      '#/',
      '#/catalog',
      '#/add',
      '#/settings',
      '#/about',
      '#/catch-up',
      '#/task/2A',
      '#/move/occ-1',
      '#/skip/occ-1',
      '#/import-pack?pack=abc',
      '#/unknown',
    ]) {
      expect(parseHomeModeHash(ignored)).toBeNull();
    }
  });
});
