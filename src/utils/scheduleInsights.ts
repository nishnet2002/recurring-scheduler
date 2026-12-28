import type {
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addMonths, getDayOfWeekUTC, getMonthStart, getYearMonth } from './dates';
import { isDateInBlackout } from './weekdayRules';

const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface MonthlyTrendRow {
  monthKey: string;
  label: string;
  completed: number;
  skipped: number;
  overdue: number;
  totalDue: number;
  ratePct: number;
}

export interface WeekdayLoadRow {
  weekday: number;
  label: string;
  dayCount: number;
  avgPoints: number;
  avgTasks: number;
  totalPoints: number;
}

export interface OverviewTrends {
  months: MonthlyTrendRow[];
  weekdays: WeekdayLoadRow[];
  currentStreakWeeks: number;
  overallCompletionPct: number;
  totalEvaluated: number;
}

function formatMonthShort(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
}

export function computeOverviewTrends(args: {
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  todayIso: string;
}): OverviewTrends {
  const { tasks, occurrences, settings, todayIso } = args;
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  // Last 6 months ending at current month
  const currentMonthStart = getMonthStart(todayIso);
  const monthKeys = Array.from({ length: 6 }, (_, i) =>
    getYearMonth(addMonths(currentMonthStart, i - 5)),
  );
  const monthBuckets = new Map<
    string,
    { completed: number; skipped: number; overdue: number }
  >(monthKeys.map((k) => [k, { completed: 0, skipped: 0, overdue: 0 }]));

  const weekdayDayPts = Array.from({ length: 7 }, () => new Map<string, number>());
  const weekdayDayTasks = Array.from({ length: 7 }, () => new Map<string, number>());

  let totalCompleted = 0;
  let totalEvaluated = 0;

  for (const occ of occurrences) {
    const task = taskMap.get(occ.taskId);
    if (!task) continue;
    if (isDateInBlackout(occ.scheduledDate, settings.blackoutWindows)) continue;

    const mk = getYearMonth(occ.scheduledDate);
    const mBucket = monthBuckets.get(mk);

    if (occ.scheduledDate <= todayIso) {
      if (occ.status === 'completed') {
        totalCompleted++;
        totalEvaluated++;
        if (mBucket) mBucket.completed++;
      } else if (occ.status === 'skipped') {
        totalEvaluated++;
        if (mBucket) mBucket.skipped++;
      } else if (occ.scheduledDate < todayIso) {
        totalEvaluated++;
        if (mBucket) mBucket.overdue++;
      }
    }

    if (occ.status !== 'skipped') {
      const dow = getDayOfWeekUTC(occ.scheduledDate);
      const ptsMap = weekdayDayPts[dow];
      const cntMap = weekdayDayTasks[dow];
      ptsMap.set(occ.scheduledDate, (ptsMap.get(occ.scheduledDate) ?? 0) + task.effortWeight);
      cntMap.set(occ.scheduledDate, (cntMap.get(occ.scheduledDate) ?? 0) + 1);
    }
  }

  const months: MonthlyTrendRow[] = monthKeys.map((monthKey) => {
    const b = monthBuckets.get(monthKey)!;
    const totalDue = b.completed + b.skipped + b.overdue;
    const ratePct = totalDue > 0 ? Math.round((b.completed / totalDue) * 100) : 0;
    return {
      monthKey,
      label: formatMonthShort(monthKey),
      completed: b.completed,
      skipped: b.skipped,
      overdue: b.overdue,
      totalDue,
      ratePct,
    };
  });

  const dowOrder =
    settings.weekStartsOn === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  const weekdays: WeekdayLoadRow[] = dowOrder.map((dow) => {
    const ptsMap = weekdayDayPts[dow];
    const cntMap = weekdayDayTasks[dow];
    let totalPoints = 0;
    let totalTasks = 0;
    for (const v of ptsMap.values()) totalPoints += v;
    for (const v of cntMap.values()) totalTasks += v;
    const dayCount = ptsMap.size;
    return {
      weekday: dow,
      label: SHORT_DAY_NAMES[dow],
      dayCount,
      avgPoints: dayCount > 0 ? Number((totalPoints / dayCount).toFixed(1)) : 0,
      avgTasks: dayCount > 0 ? Number((totalTasks / dayCount).toFixed(1)) : 0,
      totalPoints,
    };
  });

  // Compute consecutive active months/weeks with completions
  const completedWeeks = new Set<string>();
  for (const occ of occurrences) {
    if (occ.status === 'completed' && occ.scheduledDate <= todayIso) {
      const dow = getDayOfWeekUTC(occ.scheduledDate);
      const delta = (dow - settings.weekStartsOn + 7) % 7;
      const ms = Date.UTC(
        Number(occ.scheduledDate.slice(0, 4)),
        Number(occ.scheduledDate.slice(5, 7)) - 1,
        Number(occ.scheduledDate.slice(8, 10)) - delta,
      );
      completedWeeks.add(new Date(ms).toISOString().slice(0, 10));
    }
  }
  const todayDow = getDayOfWeekUTC(todayIso);
  const todayDelta = (todayDow - settings.weekStartsOn + 7) % 7;
  let cursorMs = Date.UTC(
    Number(todayIso.slice(0, 4)),
    Number(todayIso.slice(5, 7)) - 1,
    Number(todayIso.slice(8, 10)) - todayDelta,
  );
  let currentStreakWeeks = 0;
  for (let i = 0; i < 60; i++) {
    const key = new Date(cursorMs).toISOString().slice(0, 10);
    if (completedWeeks.has(key)) {
      currentStreakWeeks++;
    } else if (i > 0) {
      break;
    }
    cursorMs -= 7 * 86_400_000;
  }

  return {
    months,
    weekdays,
    currentStreakWeeks,
    overallCompletionPct:
      totalEvaluated > 0 ? Math.round((totalCompleted / totalEvaluated) * 100) : 0,
    totalEvaluated,
  };
}
