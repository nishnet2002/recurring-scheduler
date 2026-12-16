import { describe, expect, it } from 'vitest';
import { createSeedTasks } from '../../data/seedData';
import type { TaskOccurrence } from '../../types/schedule';
import { computeTaskAttentionMap, getOverdueOccurrences } from '../taskAttention';

const tasks = createSeedTasks('2026-12-01').slice(0, 2);

describe('taskAttention helpers', () => {
  it('returns only pending occurrences strictly before today sorted oldest-first', () => {
    const occs: TaskOccurrence[] = [
      { occurrenceId: '1', taskId: tasks[0].id, scheduledDate: '2026-12-17', originalDate: '2026-12-17', status: 'pending', isPinned: false },
      { occurrenceId: '2', taskId: tasks[0].id, scheduledDate: '2026-12-15', originalDate: '2026-12-15', status: 'pending', isPinned: false },
      { occurrenceId: '3', taskId: tasks[0].id, scheduledDate: '2026-12-10', originalDate: '2026-12-10', status: 'completed', isPinned: false },
      { occurrenceId: '4', taskId: tasks[1].id, scheduledDate: '2026-12-12', originalDate: '2026-12-12', status: 'pending', isPinned: false },
    ];

    expect(getOverdueOccurrences(occs, '2026-12-17').map((o) => o.occurrenceId)).toEqual(['4', '2']);
  });

  it('flags tasks missed or skipped 3+ times in a row and resets streak on completion', () => {
    const occs: TaskOccurrence[] = [
      { occurrenceId: 'a1', taskId: tasks[0].id, scheduledDate: '2026-12-01', originalDate: '2026-12-01', status: 'completed', isPinned: false },
      { occurrenceId: 'a2', taskId: tasks[0].id, scheduledDate: '2026-12-05', originalDate: '2026-12-05', status: 'skipped', isPinned: false },
      { occurrenceId: 'a3', taskId: tasks[0].id, scheduledDate: '2026-12-09', originalDate: '2026-12-09', status: 'skipped', isPinned: false },
      { occurrenceId: 'a4', taskId: tasks[0].id, scheduledDate: '2026-12-13', originalDate: '2026-12-13', status: 'pending', isPinned: false },
      { occurrenceId: 'b1', taskId: tasks[1].id, scheduledDate: '2026-12-05', originalDate: '2026-12-05', status: 'skipped', isPinned: false },
      { occurrenceId: 'b2', taskId: tasks[1].id, scheduledDate: '2026-12-09', originalDate: '2026-12-09', status: 'completed', isPinned: false },
      { occurrenceId: 'b3', taskId: tasks[1].id, scheduledDate: '2026-12-13', originalDate: '2026-12-13', status: 'skipped', isPinned: false },
    ];

    const map = computeTaskAttentionMap(tasks, occs, '2026-12-17');
    expect(map.get(tasks[0].id)).toMatchObject({
      overdueCount: 1,
      consecutiveMisses: 3,
      isAtRisk: true,
      lastCompletedDate: '2026-12-01',
    });
    expect(map.get(tasks[1].id)).toMatchObject({
      overdueCount: 0,
      consecutiveMisses: 1,
      consecutiveSkips: 1,
      isAtRisk: false,
      lastCompletedDate: '2026-12-09',
    });
  });
});
