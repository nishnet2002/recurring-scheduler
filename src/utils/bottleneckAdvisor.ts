import type {
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { getDayOfWeekUTC } from './dates';
import { computeTaskAttentionMap } from './taskAttention';
import { isDateInBlackout, normalizeAllowedWeekdays } from './weekdayRules';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export type BottleneckSuggestionType =
  | 'exclude_weekday'
  | 'lower_effort'
  | 'overloaded_weekday'
  | 'at_risk_streak';

export interface BottleneckSuggestion {
  id: string;
  type: BottleneckSuggestionType;
  severity: 'warning' | 'info';
  taskId?: string;
  title: string;
  detail: string;
  actionLabel?: string;
  applyPatch?: {
    taskId: string;
    allowedWeekdays?: number[];
    effortWeight?: number;
  };
}

export function analyzeScheduleBottlenecks(args: {
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  todayIso: string;
}): BottleneckSuggestion[] {
  const { tasks, occurrences, settings, todayIso } = args;
  const suggestions: BottleneckSuggestion[] = [];
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const attentionMap = computeTaskAttentionMap(
    tasks,
    occurrences,
    todayIso,
    settings.blackoutWindows,
  );

  const byTaskPast = new Map<string, TaskOccurrence[]>();
  const pointsByDowDay = Array.from({ length: 7 }, () => new Map<string, number>());

  for (const occ of occurrences) {
    if (occ.status === 'skipped' && isDateInBlackout(occ.scheduledDate, settings.blackoutWindows)) {
      continue;
    }
    const task = taskMap.get(occ.taskId);
    if (!task || !task.isActive) continue;

    if (occ.scheduledDate < todayIso) {
      if (!isDateInBlackout(occ.scheduledDate, settings.blackoutWindows)) {
        const list = byTaskPast.get(occ.taskId) ?? [];
        list.push(occ);
        byTaskPast.set(occ.taskId, list);
      }
    }

    if (occ.status !== 'skipped' && !isDateInBlackout(occ.scheduledDate, settings.blackoutWindows)) {
      const dow = getDayOfWeekUTC(occ.scheduledDate);
      const dayMap = pointsByDowDay[dow];
      dayMap.set(occ.scheduledDate, (dayMap.get(occ.scheduledDate) ?? 0) + task.effortWeight);
    }
  }

  for (const task of tasks) {
    if (!task.isActive) continue;
    const past = byTaskPast.get(task.id) ?? [];
    if (past.length === 0) continue;

    const misses = past.filter((o) => o.status === 'skipped' || o.status === 'pending');
    const completed = past.filter((o) => o.status === 'completed');

    // (a) Weekday friction: >= 2 skips/overdue on same weekday
    const missesByDow = new Map<number, number>();
    for (const m of misses) {
      const dow = getDayOfWeekUTC(m.scheduledDate);
      missesByDow.set(dow, (missesByDow.get(dow) ?? 0) + 1);
    }
    let worstDow = -1;
    let worstCount = 0;
    for (const [dow, count] of missesByDow.entries()) {
      if (count > worstCount) {
        worstCount = count;
        worstDow = dow;
      }
    }
    const currentAllowed = normalizeAllowedWeekdays(task.allowedWeekdays) ?? [0, 1, 2, 3, 4, 5, 6];
    if (worstDow >= 0 && worstCount >= 2 && currentAllowed.length > 1 && currentAllowed.includes(worstDow)) {
      const nextAllowed = currentAllowed.filter((d) => d !== worstDow);
      suggestions.push({
        id: `weekday-${task.id}-${worstDow}`,
        type: 'exclude_weekday',
        severity: 'warning',
        taskId: task.id,
        title: `${task.label} keeps slipping on ${DAY_NAMES[worstDow]}s`,
        detail: `Missed or skipped ${worstCount} times on ${DAY_NAMES[worstDow]}. Excluding ${DAY_NAMES[worstDow]} lets the scheduler pick better days automatically.`,
        actionLabel: `Avoid ${DAY_NAMES[worstDow]}s`,
        applyPatch: {
          taskId: task.id,
          allowedWeekdays: nextAllowed,
        },
      });
    }

    // (b) Heavy effort friction
    const totalPast = past.length;
    const completionRate = totalPast > 0 ? completed.length / totalPast : 1;
    if (task.effortWeight >= 3 && misses.length >= 2 && completionRate < 0.5) {
      const nextEffort = Math.max(1, task.effortWeight - 1);
      suggestions.push({
        id: `effort-${task.id}`,
        type: 'lower_effort',
        severity: 'warning',
        taskId: task.id,
        title: `${task.label} may feel too heavy (${task.effortWeight} pts)`,
        detail: `Completed ${Math.round(completionRate * 100)}% of past due dates (${misses.length} misses). Lowering effort to ${nextEffort} pts or splitting steps can help consistency.`,
        actionLabel: `Lower to ${nextEffort} pts`,
        applyPatch: {
          taskId: task.id,
          effortWeight: nextEffort,
        },
      });
    }

    // (d) At-risk streaks (>= 3 consecutive misses outside blackouts)
    const attention = attentionMap.get(task.id);
    if (attention?.isAtRisk) {
      suggestions.push({
        id: `streak-${task.id}`,
        type: 'at_risk_streak',
        severity: 'warning',
        taskId: task.id,
        title: `${task.label} missed ${attention.consecutiveMisses}× in a row`,
        detail: `Consider pausing this task temporarily, adjusting its frequency, or reviewing upcoming notes.`,
      });
    }
  }

  // (c) Overloaded weekday average (> 115% of daily capacity)
  const threshold = settings.dailyCapacityPoints * 1.15;
  for (let dow = 0; dow < 7; dow++) {
    const dayMap = pointsByDowDay[dow];
    if (dayMap.size < 4) continue;
    let totalPts = 0;
    for (const pts of dayMap.values()) totalPts += pts;
    const avg = totalPts / dayMap.size;
    if (avg > threshold) {
      suggestions.push({
        id: `overload-dow-${dow}`,
        type: 'overloaded_weekday',
        severity: 'info',
        title: `${DAY_NAMES[dow]}s average ${avg.toFixed(1)} pts`,
        detail: `Above your ${settings.dailyCapacityPoints}-pt daily comfort target. Loosen weekday restrictions or raise daily capacity to smooth load.`,
      });
    }
  }

  return suggestions.slice(0, 6);
}
