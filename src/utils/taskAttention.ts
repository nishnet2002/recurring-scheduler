import type { BlackoutWindow, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { isDateInBlackout } from './weekdayRules';

export interface TaskAttention {
  taskId: string;
  overdueCount: number;
  consecutiveSkips: number;
  consecutiveMisses: number;
  isAtRisk: boolean;
  lastCompletedDate?: string;
}

export function getOverdueOccurrences(
  occurrences: TaskOccurrence[],
  todayIso: string,
  blackoutWindows?: BlackoutWindow[],
): TaskOccurrence[] {
  return occurrences
    .filter(
      (o) =>
        o.status === 'pending' &&
        o.scheduledDate < todayIso &&
        !isDateInBlackout(o.scheduledDate, blackoutWindows),
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
}

export function computeTaskAttentionMap(
  tasks: TaskDefinition[],
  occurrences: TaskOccurrence[],
  todayIso: string,
  blackoutWindows?: BlackoutWindow[],
): Map<string, TaskAttention> {
  const byTask = new Map<string, TaskOccurrence[]>();
  for (const occ of occurrences) {
    const list = byTask.get(occ.taskId);
    if (list) list.push(occ);
    else byTask.set(occ.taskId, [occ]);
  }

  const result = new Map<string, TaskAttention>();
  for (const task of tasks) {
    const list = (byTask.get(task.id) ?? [])
      .filter((o) => o.scheduledDate <= todayIso)
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

    let overdueCount = 0;
    let lastCompletedDate: string | undefined;
    for (const o of list) {
      if (
        o.status === 'pending' &&
        o.scheduledDate < todayIso &&
        !isDateInBlackout(o.scheduledDate, blackoutWindows)
      ) {
        overdueCount++;
      }
      if (o.status === 'completed') lastCompletedDate = o.scheduledDate;
    }

    let consecutiveMisses = 0;
    let consecutiveSkips = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (o.status === 'completed') break;
      if (isDateInBlackout(o.scheduledDate, blackoutWindows)) continue;
      if (o.status === 'pending' && o.scheduledDate === todayIso) continue;
      if (o.status === 'skipped') {
        consecutiveMisses++;
        consecutiveSkips++;
      } else if (o.status === 'pending' && o.scheduledDate < todayIso) {
        consecutiveMisses++;
        consecutiveSkips = 0;
      }
    }

    result.set(task.id, {
      taskId: task.id,
      overdueCount,
      consecutiveSkips,
      consecutiveMisses,
      isAtRisk: consecutiveMisses >= 3,
      lastCompletedDate,
    });
  }

  return result;
}
