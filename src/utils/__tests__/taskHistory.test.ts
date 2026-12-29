import { describe, expect, it } from 'vitest';
import { createSeedTasks } from '../../data/seedData';
import type { TaskOccurrence } from '../../types/schedule';
import { addMonths, getMonthStart } from '../dates';
import { computePeriodSnapshot, getTaskHistory } from '../taskHistory';

const tasks = createSeedTasks('2026-12-01');
const taskMap = new Map(tasks.map((t) => [t.id, t]));

describe('taskHistory helpers', () => {
  it('computes task history with completed dates newest-first, skipped, overdue, and next scheduled date', () => {
    const occs: TaskOccurrence[] = [
      {
        occurrenceId: '1',
        taskId: '2A',
        scheduledDate: '2026-12-01',
        originalDate: '2026-12-01',
        status: 'completed',
        isPinned: false,
        completedAt: '2026-12-02T10:00:00.000Z',
      },
      {
        occurrenceId: '2',
        taskId: '2A',
        scheduledDate: '2026-12-10',
        originalDate: '2026-12-10',
        status: 'completed',
        isPinned: false,
        completedAt: '2026-12-10T10:00:00.000Z',
      },
      {
        occurrenceId: '3',
        taskId: '2A',
        scheduledDate: '2026-12-12',
        originalDate: '2026-12-12',
        status: 'skipped',
        isPinned: false,
      },
      {
        occurrenceId: '4',
        taskId: '2A',
        scheduledDate: '2026-12-15',
        originalDate: '2026-12-15',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: '5',
        taskId: '2A',
        scheduledDate: '2026-12-22',
        originalDate: '2026-12-22',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: '6',
        taskId: '2A',
        scheduledDate: '2026-12-29',
        originalDate: '2026-12-29',
        status: 'pending',
        isPinned: false,
      },
    ];

    const history = getTaskHistory('2A', occs, '2026-12-19');
    expect(history.completedOccurrences.map((o) => o.scheduledDate)).toEqual([
      '2026-12-10',
      '2026-12-01',
    ]);
    expect(history.lastCompletedDate).toBe('2026-12-10');
    expect(history.totalSkipped).toBe(1);
    expect(history.totalOverdue).toBe(1);
    expect(history.nextScheduledOccurrence?.scheduledDate).toBe('2026-12-22');
  });

  it('computes period snapshot metrics including completion rate, remaining points, 4W progress, and peak day', () => {
    const task2A = taskMap.get('2A')!;
    const task1E1 = taskMap.get('1E1')!;
    const dates = [
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ];
    const occs: TaskOccurrence[] = [
      {
        occurrenceId: 'a',
        taskId: task2A.id,
        scheduledDate: '2026-12-14',
        originalDate: '2026-12-14',
        status: 'completed',
        isPinned: false,
      },
      {
        occurrenceId: 'b',
        taskId: task2A.id,
        scheduledDate: '2026-12-16',
        originalDate: '2026-12-16',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: 'c',
        taskId: task1E1.id,
        scheduledDate: '2026-12-16',
        originalDate: '2026-12-16',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: 'd',
        taskId: task2A.id,
        scheduledDate: '2026-12-18',
        originalDate: '2026-12-18',
        status: 'skipped',
        isPinned: false,
      },
    ];

    const snap = computePeriodSnapshot(dates, occs, taskMap, 12, '2026-12-19');
    expect(snap.total).toBe(3);
    expect(snap.completed).toBe(1);
    expect(snap.pending).toBe(2);
    expect(snap.overdue).toBe(2);
    expect(snap.skipped).toBe(1);
    expect(snap.completionRate).toBe(33);
    expect(snap.points).toBe(task2A.effortWeight * 2 + task1E1.effortWeight);
    expect(snap.remainingPoints).toBe(task2A.effortWeight + task1E1.effortWeight);
    expect(snap.peakDayDate).toBe('2026-12-16');
    expect(snap.peakDayPoints).toBe(task2A.effortWeight + task1E1.effortWeight);
  });

  it('ignores orphaned occurrences and excludes blackout dates from overdue counts in computePeriodSnapshot', () => {
    const task2A = taskMap.get('2A')!;
    const dates = ['2026-12-14', '2026-12-15', '2026-12-16'];
    const occs: TaskOccurrence[] = [
      {
        occurrenceId: 'valid-overdue',
        taskId: task2A.id,
        scheduledDate: '2026-12-14',
        originalDate: '2026-12-14',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: 'blackout-pending',
        taskId: task2A.id,
        scheduledDate: '2026-12-15',
        originalDate: '2026-12-15',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: 'orphan-pending',
        taskId: 'DELETED_TASK',
        scheduledDate: '2026-12-16',
        originalDate: '2026-12-16',
        status: 'pending',
        isPinned: false,
      },
      {
        occurrenceId: 'orphan-skipped',
        taskId: 'DELETED_TASK',
        scheduledDate: '2026-12-16',
        originalDate: '2026-12-16',
        status: 'skipped',
        isPinned: false,
      },
    ];

    const snap = computePeriodSnapshot(dates, occs, taskMap, 12, '2026-12-19', [
      {
        id: 'bw-1',
        label: 'Away',
        startDate: '2026-12-15',
        endDate: '2026-12-15',
      },
    ]);
    expect(snap.total).toBe(2);
    expect(snap.pending).toBe(2);
    expect(snap.overdue).toBe(1);
    expect(snap.skipped).toBe(0);
    expect(snap.points).toBe(task2A.effortWeight * 2);
  });

  it('steps months cleanly even when the 1st falls on Friday (Dec 2026 -> Jan 2027) or Sunday (Nov 2026)', () => {
    expect(getMonthStart(addMonths('2026-12-01', 1))).toBe('2027-01-01');
    expect(getMonthStart(addMonths('2026-12-01', -1))).toBe('2026-11-01');
    expect(getMonthStart(addMonths('2027-01-01', -1))).toBe('2026-12-01');
  });
});
