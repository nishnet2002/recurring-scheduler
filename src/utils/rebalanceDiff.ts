import { extractClassCode } from '../data/seedData';
import { isFourWeekOrMonthly } from '../engine/scheduler';
import type { TaskDefinition, TaskOccurrence } from '../types/schedule';
import { diffDays, formatShortDate } from './dates';
import { formatAllowedWeekdaysSummary } from './weekdayRules';

export interface RebalanceChangeItem {
  taskId: string;
  taskLabel: string;
  classCode: string;
  kind: 'moved' | 'added' | 'removed';
  fromDate?: string;
  toDate?: string;
  reason: string;
}

export interface RebalanceDiffReport {
  id: number;
  title: string;
  effectiveFrom: string;
  changes: RebalanceChangeItem[];
  movedCount: number;
  addedCount: number;
  removedCount: number;
}

/**
 * Computes an explainable human-readable diff between two occurrence sets after
 * rebalancing, explaining why upcoming occurrences shifted, were added, or removed.
 */
export function computeRebalanceDiff(args: {
  title: string;
  effectiveFrom: string;
  prevOccurrences: TaskOccurrence[];
  nextOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
}): RebalanceDiffReport {
  const { title, effectiveFrom, prevOccurrences, nextOccurrences, tasks } = args;
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  // Index pending occurrences on or after effectiveFrom by taskId in chronological order
  const groupPending = (list: TaskOccurrence[]) => {
    const map = new Map<string, TaskOccurrence[]>();
    for (const occ of list) {
      if (occ.status !== 'pending' || occ.scheduledDate < effectiveFrom) continue;
      const arr = map.get(occ.taskId) ?? [];
      arr.push(occ);
      map.set(occ.taskId, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    }
    return map;
  };

  const prevByTask = groupPending(prevOccurrences);
  const nextByTask = groupPending(nextOccurrences);

  // Build quick lookup of what tasks occupied a date in nextOccurrences
  const nextFourWeekByDate = new Map<string, string[]>();
  const nextLoadByDate = new Map<string, number>();
  for (const occ of nextOccurrences) {
    if (occ.status === 'skipped') continue;
    const t = taskMap.get(occ.taskId);
    if (!t) continue;
    nextLoadByDate.set(
      occ.scheduledDate,
      (nextLoadByDate.get(occ.scheduledDate) ?? 0) + t.effortWeight,
    );
    if (isFourWeekOrMonthly(t)) {
      const list = nextFourWeekByDate.get(occ.scheduledDate) ?? [];
      list.push(t.label || t.id);
      nextFourWeekByDate.set(occ.scheduledDate, list);
    }
  }

  const allTaskIds = Array.from(
    new Set([...prevByTask.keys(), ...nextByTask.keys()]),
  ).sort();

  const changes: RebalanceChangeItem[] = [];
  let movedCount = 0;
  let addedCount = 0;
  let removedCount = 0;

  for (const taskId of allTaskIds) {
    const prevList = prevByTask.get(taskId) ?? [];
    const nextList = nextByTask.get(taskId) ?? [];
    const task = taskMap.get(taskId);
    const taskLabel = task?.label ?? taskId;
    const classCode = task?.classCode ?? extractClassCode(taskId);

    const prevDates = prevList.map((o) => o.scheduledDate);
    const nextDates = nextList.map((o) => o.scheduledDate);

    // Pair unchanged dates first
    const prevRemaining: string[] = [];
    const nextSet = new Map<string, number>();
    for (const d of nextDates) nextSet.set(d, (nextSet.get(d) ?? 0) + 1);
    for (const d of prevDates) {
      const count = nextSet.get(d) ?? 0;
      if (count > 0) {
        nextSet.set(d, count - 1);
      } else {
        prevRemaining.push(d);
      }
    }
    const nextRemaining: string[] = [];
    for (const [d, count] of nextSet.entries()) {
      for (let i = 0; i < count; i++) nextRemaining.push(d);
    }
    prevRemaining.sort();
    nextRemaining.sort();

    const pairCount = Math.min(prevRemaining.length, nextRemaining.length);
    for (let i = 0; i < pairCount; i++) {
      const fromDate = prevRemaining[i];
      const toDate = nextRemaining[i];
      movedCount += 1;

      let reason = 'Smoothed daily & weekly workload';
      if (task && isFourWeekOrMonthly(task)) {
        const otherOnOld = (nextFourWeekByDate.get(fromDate) ?? []).filter(
          (name) => name !== taskLabel && name !== taskId,
        );
        if (otherOnOld.length > 0) {
          reason = `Avoided 4-week overlap with ${otherOnOld[0]}`;
        } else if (Math.abs(diffDays(fromDate, toDate)) >= 1) {
          reason = 'Preserved 28-day spacing & balanced load';
        }
      } else if (
        task?.allowedWeekdays &&
        task.allowedWeekdays.length > 0 &&
        task.allowedWeekdays.length < 7
      ) {
        reason = `Aligned with ${formatAllowedWeekdaysSummary(task.allowedWeekdays)}`;
      } else {
        const oldLoad = nextLoadByDate.get(fromDate) ?? 0;
        const newLoad = nextLoadByDate.get(toDate) ?? 0;
        if (newLoad <= oldLoad) {
          reason = `Moved to lighter day (${formatShortDate(toDate)})`;
        }
      }

      changes.push({
        taskId,
        taskLabel,
        classCode,
        kind: 'moved',
        fromDate,
        toDate,
        reason,
      });
    }

    for (let i = pairCount; i < nextRemaining.length; i++) {
      addedCount += 1;
      changes.push({
        taskId,
        taskLabel,
        classCode,
        kind: 'added',
        toDate: nextRemaining[i],
        reason: prevList.length === 0 ? 'Scheduled new routine' : 'Added replacement slot',
      });
    }

    for (let i = pairCount; i < prevRemaining.length; i++) {
      removedCount += 1;
      changes.push({
        taskId,
        taskLabel,
        classCode,
        kind: 'removed',
        fromDate: prevRemaining[i],
        reason: task ? 'Consolidated cadence slot' : 'Task removed from schedule',
      });
    }
  }

  changes.sort((a, b) => {
    const dateA = a.toDate ?? a.fromDate ?? '';
    const dateB = b.toDate ?? b.fromDate ?? '';
    return dateA.localeCompare(dateB) || a.taskLabel.localeCompare(b.taskLabel);
  });

  return {
    id: Date.now(),
    title,
    effectiveFrom,
    changes,
    movedCount,
    addedCount,
    removedCount,
  };
}
