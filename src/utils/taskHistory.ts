import { isFourWeekOrMonthly } from '../engine/scheduler';
import type { BlackoutWindow, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { isDateInBlackout } from './weekdayRules';

export interface TaskHistorySummary {
  taskId: string;
  nextScheduledOccurrence: TaskOccurrence | null;
  upcomingOccurrences: TaskOccurrence[];
  overdueOccurrences: TaskOccurrence[];
  completedOccurrences: TaskOccurrence[];
  skippedOccurrences: TaskOccurrence[];
  lastCompletedDate?: string;
  totalCompleted: number;
  totalSkipped: number;
  totalOverdue: number;
}

export interface PeriodSnapshotMetrics {
  total: number;
  completed: number;
  pending: number;
  skipped: number;
  overdue: number;
  points: number;
  completedPoints: number;
  remainingPoints: number;
  targetPoints: number;
  fourWeekTotal: number;
  fourWeekCompleted: number;
  peakDayPoints: number;
  peakDayDate: string | null;
  completionRate: number;
}

export function getTaskHistory(
  taskId: string,
  occurrences: TaskOccurrence[],
  todayIso: string,
): TaskHistorySummary {
  const taskOccs = occurrences.filter((o) => o.taskId === taskId);

  const overdueOccurrences: TaskOccurrence[] = [];
  const upcomingOccurrences: TaskOccurrence[] = [];
  const completedOccurrences: TaskOccurrence[] = [];
  const skippedOccurrences: TaskOccurrence[] = [];

  for (const occ of taskOccs) {
    if (occ.status === 'completed') {
      completedOccurrences.push(occ);
    } else if (occ.status === 'skipped') {
      skippedOccurrences.push(occ);
    } else if (occ.scheduledDate < todayIso) {
      overdueOccurrences.push(occ);
    } else {
      upcomingOccurrences.push(occ);
    }
  }

  overdueOccurrences.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  upcomingOccurrences.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  completedOccurrences.sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
  skippedOccurrences.sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));

  return {
    taskId,
    nextScheduledOccurrence: upcomingOccurrences[0] ?? null,
    upcomingOccurrences,
    overdueOccurrences,
    completedOccurrences,
    skippedOccurrences,
    lastCompletedDate: completedOccurrences[0]?.scheduledDate,
    totalCompleted: completedOccurrences.length,
    totalSkipped: skippedOccurrences.length,
    totalOverdue: overdueOccurrences.length,
  };
}

export function computePeriodSnapshot(
  dates: string[],
  occurrences: TaskOccurrence[],
  taskMap: Map<string, TaskDefinition>,
  targetPoints: number,
  todayIso: string,
  blackoutWindows?: BlackoutWindow[],
): PeriodSnapshotMetrics {
  const dateSet = new Set(dates);
  const pointsByDay = new Map<string, number>();

  let total = 0;
  let completed = 0;
  let pending = 0;
  let skipped = 0;
  let overdue = 0;
  let points = 0;
  let completedPoints = 0;
  let fourWeekTotal = 0;
  let fourWeekCompleted = 0;

  for (const occ of occurrences) {
    if (!dateSet.has(occ.scheduledDate)) continue;
    const task = taskMap.get(occ.taskId);
    if (!task) continue;
    if (occ.status === 'skipped') {
      skipped++;
      continue;
    }

    const weight = task.effortWeight;
    const is4W = isFourWeekOrMonthly(task);

    total++;
    points += weight;
    pointsByDay.set(occ.scheduledDate, (pointsByDay.get(occ.scheduledDate) ?? 0) + weight);

    if (is4W) fourWeekTotal++;

    if (occ.status === 'completed') {
      completed++;
      completedPoints += weight;
      if (is4W) fourWeekCompleted++;
    } else {
      pending++;
      if (occ.scheduledDate < todayIso && !isDateInBlackout(occ.scheduledDate, blackoutWindows)) {
        overdue++;
      }
    }
  }

  let peakDayPoints = 0;
  let peakDayDate: string | null = null;
  for (const [date, pts] of pointsByDay.entries()) {
    if (pts > peakDayPoints || (pts === peakDayPoints && peakDayDate && date < peakDayDate)) {
      peakDayPoints = pts;
      peakDayDate = date;
    }
  }

  const remainingPoints = Math.max(0, points - completedPoints);
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    pending,
    skipped,
    overdue,
    points,
    completedPoints,
    remainingPoints,
    targetPoints: Math.max(1, targetPoints),
    fourWeekTotal,
    fourWeekCompleted,
    peakDayPoints,
    peakDayDate,
    completionRate,
  };
}
