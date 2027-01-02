import type {
  MoveValidation,
  RebalanceSummary,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import {
  diffDays,
  formatUTCDateISO,
  getDayOfWeekUTC,
  getWeekStart,
  getYearMonth,
  maxISO,
  minISO,
  parseISODateUTC,
} from '../utils/dates';
import { sliceGraphemes } from '../utils/textSafety';
import {
  formatAllowedWeekdaysSummary,
  formatNthWeekdayRule,
  getNthWeekdayOfMonth,
  isDateInBlackout,
  matchesNthWeekdayRule,
  normalizeAllowedWeekdays,
} from '../utils/weekdayRules';

export interface RebalanceOptions {
  tasks: TaskDefinition[];
  existingOccurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  effectiveFrom: string;
  forceRecoveryTaskId?: string;
}

export interface RebalanceResult {
  occurrences: TaskOccurrence[];
  summary: RebalanceSummary;
}

export function isFourWeekOrMonthly(task: TaskDefinition): boolean {
  return (
    task.cadenceType === 'every_4_weeks' ||
    task.cadenceType === 'monthly' ||
    task.cadenceType === 'quarterly' ||
    task.cadenceType === 'semi_annual' ||
    task.cadenceType === 'annual'
  );
}

function getPeriodicCycleLength(task: TaskDefinition): number {
  switch (task.cadenceType) {
    case 'every_4_weeks':
      return 28;
    case 'monthly':
      return 30;
    case 'quarterly':
      return 90;
    case 'semi_annual':
      return 180;
    case 'annual':
      return 365;
    default:
      return 30;
  }
}

function getPeriodicMonthStep(task: TaskDefinition): number | null {
  switch (task.cadenceType) {
    case 'monthly':
      return 1;
    case 'quarterly':
      return 3;
    case 'semi_annual':
      return 6;
    case 'annual':
      return 12;
    default:
      return null;
  }
}

function getCooldownDays(task: TaskDefinition): number {
  switch (task.cadenceType) {
    case 'annual':
      return 330;
    case 'semi_annual':
      return 150;
    case 'quarterly':
      return 75;
    case 'every_4_weeks':
      return 28;
    case 'monthly':
      return 24;
    case 'biweekly':
      return 11;
    case 'weekly':
      return 4;
    case 'every_n_days':
      return Math.max(1, task.intervalDays);
  }
}

function getPrefixFamily(taskId: string): string {
  return sliceGraphemes(taskId, 2).toUpperCase();
}

function buildOccurrenceId(taskId: string, date: string, index: number): string {
  return `${taskId}__${date}__${index}`;
}

function computeFourWeekOrderAndOffsets(
  tasks: TaskDefinition[],
): Array<{ task: TaskDefinition; initialOffset: number }> {
  if (tasks.length === 0) return [];

  const groups = new Map<string, TaskDefinition[]>();
  for (const t of tasks) {
    const fam = getPrefixFamily(t.id);
    const list = groups.get(fam) ?? [];
    list.push(t);
    groups.set(fam, list);
  }

  const sortedFamilies = Array.from(groups.entries()).sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    return a[0].localeCompare(b[0]);
  });

  const weighted: Array<{ task: TaskDefinition; rank: number }> = [];
  const numGroups = Math.max(1, sortedFamilies.length);

  sortedFamilies.forEach(([, list], groupIdx) => {
    const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));
    const groupSize = sorted.length;
    sorted.forEach((task, itemIdx) => {
      const rank = (itemIdx + (groupIdx / numGroups) * 0.85) / groupSize;
      weighted.push({ task, rank });
    });
  });

  weighted.sort((a, b) => a.rank - b.rank || a.task.id.localeCompare(b.task.id));

  const n = weighted.length;
  return weighted.map((entry, idx) => ({
    task: entry.task,
    initialOffset: Math.floor((idx * 26) / Math.max(1, n)),
  }));
}

interface DayBucket {
  occurrences: Array<{ occ: TaskOccurrence; task: TaskDefinition | undefined; fam: string }>;
  activeCount: number;
  totalWeight: number;
  fourWeekCount: number;
}

class DayIndexCalendar {
  private baseMs: number;
  private baseDayOfWeek: number;
  private weekZeroDayOffset: number;
  private isoToDayCache = new Map<string, number>();
  private dayToIsoCache = new Map<number, string>();
  private dayToMonthCache = new Map<number, string>();

  constructor(horizonStartDate: string, weekStartsOn: 0 | 1) {
    this.baseMs = parseISODateUTC(horizonStartDate);
    this.baseDayOfWeek = new Date(this.baseMs).getUTCDay();
    const firstWeekStart = getWeekStart(horizonStartDate, weekStartsOn);
    this.weekZeroDayOffset = Math.round(
      (parseISODateUTC(firstWeekStart) - this.baseMs) / 86_400_000,
    );
  }

  dayOfWeek(day: number): number {
    return (((this.baseDayOfWeek + day) % 7) + 7) % 7;
  }

  toDay(iso: string): number {
    let d = this.isoToDayCache.get(iso);
    if (d === undefined) {
      d = Math.round((parseISODateUTC(iso) - this.baseMs) / 86_400_000);
      this.isoToDayCache.set(iso, d);
      this.dayToIsoCache.set(d, iso);
      this.dayToMonthCache.set(d, iso.slice(0, 7));
    }
    return d;
  }

  toIso(day: number): string {
    let iso = this.dayToIsoCache.get(day);
    if (iso === undefined) {
      iso = formatUTCDateISO(this.baseMs + day * 86_400_000);
      this.dayToIsoCache.set(day, iso);
      this.isoToDayCache.set(iso, day);
      this.dayToMonthCache.set(day, iso.slice(0, 7));
    }
    return iso;
  }

  toMonth(day: number): string {
    let m = this.dayToMonthCache.get(day);
    if (m === undefined) {
      m = this.toIso(day).slice(0, 7);
      this.dayToMonthCache.set(day, m);
    }
    return m;
  }

  weekIndex(day: number): number {
    return Math.floor((day - this.weekZeroDayOffset) / 7);
  }

  weekBounds(weekIdx: number): [number, number] {
    const start = this.weekZeroDayOffset + weekIdx * 7;
    return [start, start + 6];
  }
}

export function rebalanceSchedule(options: RebalanceOptions): RebalanceResult {
  const { tasks, existingOccurrences, settings, effectiveFrom, forceRecoveryTaskId } =
    options;

  const cal = new DayIndexCalendar(settings.horizonStartDate, settings.weekStartsOn);
  const horizonEndDay = settings.horizonDays - 1;
  const effectiveFromDay = cal.toDay(effectiveFrom);

  const blackoutDays = new Set<number>();
  if (settings.blackoutWindows && settings.blackoutWindows.length > 0) {
    for (const w of settings.blackoutWindows) {
      if (!w.startDate || !w.endDate || w.startDate > w.endDate) continue;
      const startD = Math.max(0, cal.toDay(w.startDate));
      const endD = Math.min(horizonEndDay, cal.toDay(w.endDate));
      for (let d = startD; d <= endD; d++) {
        blackoutDays.add(d);
      }
    }
  }
  const isBlackout = (day: number): boolean => blackoutDays.has(day);

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const taskFamMap = new Map(tasks.map((t) => [t.id, getPrefixFamily(t.id)]));

  const frozenOccurrences: TaskOccurrence[] = [];
  const oldMutableByKey = new Map<string, TaskOccurrence>();

  for (const occ of existingOccurrences) {
    const task = taskMap.get(occ.taskId);
    const day = cal.toDay(occ.scheduledDate);
    const isPastOrDone =
      day < effectiveFromDay || occ.status === 'completed' || occ.status === 'skipped';

    if (isPastOrDone) {
      frozenOccurrences.push(occ);
    } else if (task && task.isActive && occ.isPinned) {
      frozenOccurrences.push(occ);
    } else {
      oldMutableByKey.set(`${occ.taskId}::${occ.scheduledDate}`, occ);
    }
  }

  const buckets = new Map<number, DayBucket>();
  const weekWeight = new Map<number, number>();
  const weekFourWeek = new Map<number, number>();

  const getBucket = (day: number): DayBucket | undefined => buckets.get(day);

  const addToBucket = (day: number, occ: TaskOccurrence, task: TaskDefinition | undefined) => {
    let bucket = buckets.get(day);
    if (!bucket) {
      bucket = { occurrences: [], activeCount: 0, totalWeight: 0, fourWeekCount: 0 };
      buckets.set(day, bucket);
    }
    const fam = task
      ? (taskFamMap.get(task.id) ?? getPrefixFamily(occ.taskId))
      : getPrefixFamily(occ.taskId);
    bucket.occurrences.push({ occ, task, fam });
    if (occ.status !== 'skipped') {
      const w = task ? task.effortWeight : 1;
      const is4W = task ? isFourWeekOrMonthly(task) : false;
      bucket.activeCount += 1;
      bucket.totalWeight += w;
      if (is4W) bucket.fourWeekCount += 1;

      const wi = cal.weekIndex(day);
      weekWeight.set(wi, (weekWeight.get(wi) ?? 0) + w);
      if (is4W) weekFourWeek.set(wi, (weekFourWeek.get(wi) ?? 0) + 1);
    }
  };

  const removeFromBucket = (day: number, occ: TaskOccurrence, task: TaskDefinition) => {
    const bucket = buckets.get(day);
    if (!bucket) return;
    const idx = bucket.occurrences.findIndex((e) => e.occ.occurrenceId === occ.occurrenceId);
    if (idx >= 0) bucket.occurrences.splice(idx, 1);
    if (occ.status !== 'skipped') {
      const w = task.effortWeight;
      const is4W = isFourWeekOrMonthly(task);
      bucket.activeCount = Math.max(0, bucket.activeCount - 1);
      bucket.totalWeight = Math.max(0, bucket.totalWeight - w);
      if (is4W) bucket.fourWeekCount = Math.max(0, bucket.fourWeekCount - 1);

      const wi = cal.weekIndex(day);
      weekWeight.set(wi, Math.max(0, (weekWeight.get(wi) ?? 0) - w));
      if (is4W) weekFourWeek.set(wi, Math.max(0, (weekFourWeek.get(wi) ?? 0) - 1));
    }
  };

  const activeDaysByTask = new Map<string, number[]>();
  const skippedDaysByTask = new Map<string, number[]>();

  for (const occ of frozenOccurrences) {
    const day = cal.toDay(occ.scheduledDate);
    const task = taskMap.get(occ.taskId);
    addToBucket(day, occ, task);
    if (occ.status === 'skipped') {
      const list = skippedDaysByTask.get(occ.taskId) ?? [];
      list.push(day);
      skippedDaysByTask.set(occ.taskId, list);
    } else {
      const anchorDay =
        task?.recurrenceMode === 'floating' &&
        occ.status === 'completed' &&
        occ.completedAt &&
        /^\d{4}-\d{2}-\d{2}/.test(occ.completedAt)
          ? cal.toDay(occ.completedAt.slice(0, 10))
          : day;
      const list = activeDaysByTask.get(occ.taskId) ?? [];
      list.push(anchorDay);
      activeDaysByTask.set(occ.taskId, list);
    }
  }
  for (const list of activeDaysByTask.values()) list.sort((a, b) => a - b);
  for (const list of skippedDaysByTask.values()) list.sort((a, b) => a - b);

  const violatesCooldownDays = (
    task: TaskDefinition,
    candidateDay: number,
    otherDays: number[],
    ignoreDay?: number,
  ): boolean => {
    const cooldown = getCooldownDays(task);
    const candMonth = task.cadenceType === 'monthly' ? cal.toMonth(candidateDay) : '';
    const maxSortedStop = candMonth ? candidateDay + 32 : candidateDay + cooldown;

    for (let i = 0; i < otherDays.length; i++) {
      const d = otherDays[i];
      if (d === ignoreDay) continue;
      if (d >= maxSortedStop) break;
      if (d === candidateDay) return true;
      const gap = candidateDay > d ? candidateDay - d : d - candidateDay;
      if (gap < cooldown) return true;
      if (candMonth && cal.toMonth(d) === candMonth) return true;
    }
    return false;
  };

  const scoreCandidateDay = (
    day: number,
    idealDay: number,
    task: TaskDefinition,
  ): number => {
    const stats = getBucket(day);
    const activeCount = stats ? stats.activeCount : 0;
    const totalWeight = stats ? stats.totalWeight : 0;
    const fourWeekCount = stats ? stats.fourWeekCount : 0;

    const is4W = isFourWeekOrMonthly(task);
    const fam = taskFamMap.get(task.id) ?? getPrefixFamily(task.id);

    let score = 0;

    const allowed = normalizeAllowedWeekdays(task.allowedWeekdays);
    if (allowed && !allowed.includes(cal.dayOfWeek(day))) {
      score += 5_000_000;
    }

    if (is4W) {
      if (fourWeekCount > 0) score += 1_000_000;
      if (activeCount > 0) score += 1_200 * activeCount;
    } else if (fourWeekCount > 0) {
      score += 1_500 * fourWeekCount;
    }

    const beforeSq = totalWeight * totalWeight;
    const afterW = totalWeight + task.effortWeight;
    score += (afterW * afterW - beforeSq) * 120 + activeCount * 45;

    for (const offset of [-1, 1]) {
      const nb = getBucket(day + offset);
      if (!nb) continue;
      if (is4W && nb.fourWeekCount > 0) score += 40 * nb.fourWeekCount;
      for (let i = 0; i < nb.occurrences.length; i++) {
        const entry = nb.occurrences[i];
        if (entry.occ.status !== 'skipped' && entry.fam === fam) score += 22;
      }
    }

    if (is4W) {
      for (let offset = -3; offset <= 3; offset++) {
        if (offset === 0) continue;
        const nb = getBucket(day + offset);
        if (!nb) continue;
        for (let i = 0; i < nb.occurrences.length; i++) {
          const entry = nb.occurrences[i];
          if (entry.occ.status !== 'skipped' && entry.fam === fam) score += 18;
        }
      }
    }

    if (stats) {
      for (let i = 0; i < stats.occurrences.length; i++) {
        const entry = stats.occurrences[i];
        if (entry.occ.status === 'skipped' || !entry.task) continue;
        if (entry.fam === fam) score += 30;
        else if (entry.task.classCode === task.classCode) score += 10;
      }
    }

    const wi = cal.weekIndex(day);
    score += (weekWeight.get(wi) ?? 0) * 4;
    if (is4W) score += (weekFourWeek.get(wi) ?? 0) * 14;

    const drift = day > idealDay ? day - idealDay : idealDay - day;
    score += drift * (is4W ? 12 : 2.5);

    return score;
  };

  const activeTasks = tasks.filter((t) => t.isActive);
  const everyNDaysTasks = activeTasks
    .filter((t) => t.cadenceType === 'every_n_days')
    .sort((a, b) => a.intervalDays - b.intervalDays || a.id.localeCompare(b.id));

  const fourWeekOrdered = computeFourWeekOrderAndOffsets(
    activeTasks.filter((t) => isFourWeekOrMonthly(t)),
  );

  const biweeklyTasks = activeTasks
    .filter((t) => t.cadenceType === 'biweekly')
    .sort((a, b) => a.id.localeCompare(b.id));

  const weeklyTasks = activeTasks
    .filter((t) => t.cadenceType === 'weekly')
    .sort((a, b) => a.id.localeCompare(b.id));

  const generatedEntries: Array<{ occ: TaskOccurrence; day: number; idealDay: number }> = [];
  let seqCounter = 1;

  const insertSortedDay = (list: number[], day: number) => {
    let i = list.length;
    while (i > 0 && list[i - 1] > day) i--;
    list.splice(i, 0, day);
  };

  const commitOccurrence = (task: TaskDefinition, day: number, idealDay: number) => {
    const dateIso = cal.toIso(day);
    const idealIso = cal.toIso(idealDay);
    const existing = oldMutableByKey.get(`${task.id}::${dateIso}`);
    const occ: TaskOccurrence = existing
      ? { ...existing, scheduledDate: dateIso }
      : {
          occurrenceId: buildOccurrenceId(task.id, dateIso, seqCounter++),
          taskId: task.id,
          scheduledDate: dateIso,
          originalDate: idealIso,
          status: 'pending',
          isPinned: false,
        };
    generatedEntries.push({ occ, day, idealDay });
    addToBucket(day, occ, task);
    let list = activeDaysByTask.get(task.id);
    if (!list) {
      list = [];
      activeDaysByTask.set(task.id, list);
    }
    insertSortedDay(list, day);
  };

  const getEffectiveAnchorDays = (task: TaskDefinition): number[] => {
    const active = activeDaysByTask.get(task.id) ?? [];
    const skipped = skippedDaysByTask.get(task.id) ?? [];
    if (skipped.length === 0) return active;

    let filteredSkipped = skipped;
    if (task.id === forceRecoveryTaskId) {
      let latestSkip = -Infinity;
      for (const d of skipped) {
        if (d < effectiveFromDay && d > latestSkip) latestSkip = d;
      }
      if (latestSkip !== -Infinity) {
        filteredSkipped = skipped.filter((d) => d !== latestSkip);
      }
    }
    return [...active, ...filteredSkipped].sort((a, b) => a - b);
  };

  for (const task of everyNDaysTasks) {
    const windowStart = Math.max(effectiveFromDay, cal.toDay(task.startDate));
    if (windowStart > horizonEndDay) continue;

    const step = Math.max(1, task.intervalDays);
    const anchorsBefore = getEffectiveAnchorDays(task).filter((d) => d < windowStart);
    const activeAll = activeDaysByTask.get(task.id) ?? [];
    const skippedAll = skippedDaysByTask.get(task.id) ?? [];

    let cur =
      anchorsBefore.length > 0
        ? anchorsBefore[anchorsBefore.length - 1] + step
        : windowStart;

    while (cur < windowStart) cur += step;

    while (cur <= horizonEndDay) {
      const checkSkipped = task.id === forceRecoveryTaskId ? [] : skippedAll;
      let frozenCover: number | undefined;
      for (const d of activeAll) {
        if (d >= windowStart && Math.abs(d - cur) < step) {
          if (frozenCover === undefined || d < frozenCover) frozenCover = d;
        }
      }
      for (const d of checkSkipped) {
        if (d >= windowStart && Math.abs(d - cur) < step) {
          if (frozenCover === undefined || d < frozenCover) frozenCover = d;
        }
      }

      if (frozenCover !== undefined) {
        cur = frozenCover + step;
        continue;
      }

      if (step <= 3) {
        if (!isBlackout(cur) && !violatesCooldownDays(task, cur, activeAll)) {
          commitOccurrence(task, cur, cur);
          cur += step;
        } else {
          cur += 1;
        }
      } else {
        const lo = Math.max(windowStart, cur - 1);
        const hi = Math.min(horizonEndDay, cur + 1);
        let bestDay: number | null = null;
        let bestScore = Infinity;

        for (let d = lo; d <= hi; d++) {
          if (isBlackout(d)) continue;
          if (violatesCooldownDays(task, d, activeAll)) continue;
          const sc = scoreCandidateDay(d, cur, task);
          if (sc < bestScore) {
            bestScore = sc;
            bestDay = d;
          }
        }
        if (bestDay !== null) {
          commitOccurrence(task, bestDay, cur);
          cur = bestDay + step;
        } else {
          let fallback: number | null = null;
          for (let d = cur + 2; d <= Math.min(horizonEndDay, cur + Math.max(7, step)); d++) {
            if (isBlackout(d) || violatesCooldownDays(task, d, activeAll)) continue;
            fallback = d;
            break;
          }
          if (fallback !== null) {
            commitOccurrence(task, fallback, cur);
            cur = fallback + step;
          } else {
            cur += step;
          }
        }
      }
    }
  }

  for (const { task, initialOffset } of fourWeekOrdered) {
    const windowStart = Math.max(effectiveFromDay, cal.toDay(task.startDate));
    if (windowStart > horizonEndDay) continue;

    const cycleLen = getPeriodicCycleLength(task);
    const monthStep = getPeriodicMonthStep(task);
    const cooldown = getCooldownDays(task);

    // Nth-weekday-of-month scheduling for monthly, quarterly, semi_annual, and annual tasks
    if (task.nthWeekdayRule && monthStep !== null) {
      const rule = task.nthWeekdayRule;
      const startIso = cal.toIso(windowStart);
      let [year, month] = startIso.split('-').map(Number);

      for (let safety = 0; safety < 24; safety++) {
        const targetIso = getNthWeekdayOfMonth(year, month, rule.nth, rule.weekday);
        const targetDay = cal.toDay(targetIso);
        if (targetDay > horizonEndDay) break;

        if (targetDay >= windowStart) {
          const currentActive = activeDaysByTask.get(task.id) ?? [];
          const hasCovering = currentActive.some((d) => Math.abs(d - targetDay) < cooldown);
          if (!hasCovering) {
            if (!isBlackout(targetDay) && !violatesCooldownDays(task, targetDay, currentActive)) {
              commitOccurrence(task, targetDay, targetDay);
            } else {
              const lo = Math.max(windowStart, targetDay - 7);
              const hi = Math.min(horizonEndDay, targetDay + 14);
              let bestDay: number | null = null;
              let bestScore = Infinity;
              for (let d = lo; d <= hi; d++) {
                if (isBlackout(d) || violatesCooldownDays(task, d, currentActive)) continue;
                const sc = scoreCandidateDay(d, targetDay, task);
                if (sc < bestScore) {
                  bestScore = sc;
                  bestDay = d;
                }
              }
              if (bestDay !== null) {
                commitOccurrence(task, bestDay, targetDay);
              }
            }
          }
        }

        const nextDate = new Date(Date.UTC(year, month - 1 + monthStep, 1));
        year = nextDate.getUTCFullYear();
        month = nextDate.getUTCMonth() + 1;
      }
      continue;
    }

    const effectiveAnchorsBefore = getEffectiveAnchorDays(task).filter(
      (d) => d < windowStart,
    );
    const lastBefore =
      effectiveAnchorsBefore.length > 0
        ? effectiveAnchorsBefore[effectiveAnchorsBefore.length - 1]
        : null;

    let ideal =
      lastBefore !== null
        ? Math.max(windowStart, lastBefore + cycleLen)
        : windowStart + initialOffset;

    if (task.id === forceRecoveryTaskId && ideal > windowStart) {
      const activeBefore = (activeDaysByTask.get(task.id) ?? []).filter(
        (d) => d < windowStart,
      );
      const lastActive =
        activeBefore.length > 0 ? activeBefore[activeBefore.length - 1] : null;
      const minAllowed = lastActive !== null ? lastActive + cooldown : windowStart;
      ideal = Math.max(windowStart, minAllowed);
    }

    let safety = 0;
    while (ideal <= horizonEndDay && safety < 60) {
      safety++;
      const currentActive = activeDaysByTask.get(task.id) ?? [];
      const futurePinned = currentActive.filter((d) => d >= windowStart);

      const coveringPin = futurePinned.find(
        (p) => p >= ideal - cooldown + 1 && p <= ideal + cooldown - 1,
      );
      if (coveringPin !== undefined && coveringPin >= ideal && coveringPin - ideal < cooldown) {
        ideal = coveringPin + cycleLen;
        continue;
      }

      const nextPin = futurePinned.find((p) => p > ideal);

      let latestPrev: number | null = null;
      for (let i = currentActive.length - 1; i >= 0; i--) {
        if (currentActive[i] < ideal + cooldown) {
          latestPrev = currentActive[i];
          break;
        }
      }
      const earliestFromPrev = latestPrev !== null ? latestPrev + cooldown : windowStart;
      const actualSearchStart = Math.max(windowStart, earliestFromPrev);
      if (actualSearchStart > horizonEndDay) break;

      if (nextPin !== undefined && nextPin - actualSearchStart < cooldown) {
        ideal = nextPin + cycleLen;
        continue;
      }

      const baseProbe = Math.max(ideal, actualSearchStart);
      const searchEndPrimary = Math.min(horizonEndDay, baseProbe + 10);
      const searchEndExpanded = Math.min(horizonEndDay, baseProbe + 22);
      const searchEndBlackout = Math.min(horizonEndDay, baseProbe + 45);
      const startProbe = Math.max(actualSearchStart, ideal - 4);

      const pickBestInRange = (
        lo: number,
        hi: number,
        requireCleanDay: boolean,
        requireNoFourWeekOverlap: boolean,
      ): number | null => {
        let best: number | null = null;
        let bestScore = Infinity;
        for (let d = lo; d <= hi; d++) {
          if (isBlackout(d)) continue;
          if (violatesCooldownDays(task, d, currentActive)) continue;
          const b = getBucket(d);
          if (requireNoFourWeekOverlap && b && b.fourWeekCount > 0) continue;
          if (requireCleanDay && b && b.activeCount > 0) continue;

          const sc = scoreCandidateDay(d, ideal, task);
          if (sc < bestScore) {
            bestScore = sc;
            best = d;
          }
        }
        return best;
      };

      const chosen =
        pickBestInRange(startProbe, searchEndPrimary, true, true) ??
        pickBestInRange(actualSearchStart, searchEndExpanded, true, true) ??
        pickBestInRange(startProbe, searchEndPrimary, false, true) ??
        pickBestInRange(actualSearchStart, searchEndExpanded, false, true) ??
        pickBestInRange(actualSearchStart, searchEndExpanded, false, false) ??
        pickBestInRange(actualSearchStart, searchEndBlackout, false, false);

      if (chosen !== null) {
        commitOccurrence(task, chosen, ideal);
        ideal = chosen + cycleLen;
      } else {
        ideal = Math.min(earliestFromPrev, ideal) + cycleLen;
      }
    }
  }

  for (let idx = 0; idx < biweeklyTasks.length; idx++) {
    const task = biweeklyTasks[idx];
    const windowStart = Math.max(effectiveFromDay, cal.toDay(task.startDate));
    if (windowStart > horizonEndDay) continue;

    const anchorsBefore = getEffectiveAnchorDays(task).filter((d) => d < windowStart);
    const lastBefore =
      anchorsBefore.length > 0 ? anchorsBefore[anchorsBefore.length - 1] : null;

    let cycleAnchor =
      lastBefore !== null
        ? Math.max(windowStart, lastBefore + 14)
        : windowStart + ((idx * 3) % 14);

    if (task.id === forceRecoveryTaskId) {
      cycleAnchor = windowStart;
    }

    let safety = 0;
    while (cycleAnchor <= horizonEndDay && safety < 80) {
      safety++;
      const currentActive = activeDaysByTask.get(task.id) ?? [];
      const cycleEnd = Math.min(horizonEndDay, cycleAnchor + 13);

      const existingInWindow = getEffectiveAnchorDays(task).some(
        (d) => d >= cycleAnchor && d <= cycleEnd,
      );
      if (existingInWindow) {
        cycleAnchor += 14;
        continue;
      }

      const lo = Math.max(windowStart, cycleAnchor);
      const hiPrimary = Math.min(horizonEndDay, cycleAnchor + 10);
      let bestDay: number | null = null;
      let bestScore = Infinity;

      for (let d = lo; d <= hiPrimary; d++) {
        if (isBlackout(d) || violatesCooldownDays(task, d, currentActive)) continue;
        const sc = scoreCandidateDay(d, cycleAnchor, task);
        if (sc < bestScore) {
          bestScore = sc;
          bestDay = d;
        }
      }

      if (bestDay === null) {
        for (let d = lo; d <= cycleEnd; d++) {
          if (isBlackout(d) || violatesCooldownDays(task, d, currentActive)) continue;
          const sc = scoreCandidateDay(d, cycleAnchor, task);
          if (sc < bestScore) {
            bestScore = sc;
            bestDay = d;
          }
        }
      }

      if (bestDay !== null) {
        commitOccurrence(task, bestDay, cycleAnchor);
      }
      cycleAnchor += 14;
    }
  }

  // Floating weekly tasks anchor N+7 days after actual completion rather than rigid Mon-Sun buckets
  const floatingWeeklyTasks = weeklyTasks.filter((t) => t.recurrenceMode === 'floating');
  const fixedWeeklyTasks = weeklyTasks.filter((t) => t.recurrenceMode !== 'floating');

  for (let idx = 0; idx < floatingWeeklyTasks.length; idx++) {
    const task = floatingWeeklyTasks[idx];
    const windowStart = Math.max(effectiveFromDay, cal.toDay(task.startDate));
    if (windowStart > horizonEndDay) continue;

    const anchorsBefore = getEffectiveAnchorDays(task).filter((d) => d < windowStart);
    const lastBefore =
      anchorsBefore.length > 0 ? anchorsBefore[anchorsBefore.length - 1] : null;
    let ideal =
      lastBefore !== null
        ? Math.max(windowStart, lastBefore + 7)
        : windowStart + (idx % 7);

    if (task.id === forceRecoveryTaskId) ideal = windowStart;

    let safety = 0;
    while (ideal <= horizonEndDay && safety < 120) {
      safety++;
      const currentActive = activeDaysByTask.get(task.id) ?? [];
      const existingNear = getEffectiveAnchorDays(task).find(
        (d) => d >= windowStart && d >= ideal - 2 && d <= ideal + 4,
      );
      if (existingNear !== undefined) {
        ideal = existingNear + 7;
        continue;
      }

      const lo = Math.max(windowStart, ideal);
      const hi = Math.min(horizonEndDay, ideal + 2);
      let bestDay: number | null = null;
      let bestScore = Infinity;

      for (let d = lo; d <= hi; d++) {
        if (isBlackout(d) || violatesCooldownDays(task, d, currentActive)) continue;
        const sc = scoreCandidateDay(d, ideal, task);
        if (sc < bestScore) {
          bestScore = sc;
          bestDay = d;
        }
      }

      if (bestDay !== null) {
        commitOccurrence(task, bestDay, ideal);
        ideal = bestDay + 7;
      } else {
        ideal += 7;
      }
    }
  }

  const firstWeekIdx = cal.weekIndex(effectiveFromDay);
  const lastWeekIdx = cal.weekIndex(horizonEndDay);

  for (let wi = firstWeekIdx; wi <= lastWeekIdx; wi++) {
    const [wStart, wEndRaw] = cal.weekBounds(wi);
    const weekEnd = Math.min(horizonEndDay, wEndRaw);

    for (let tIdx = 0; tIdx < fixedWeeklyTasks.length; tIdx++) {
      const task = fixedWeeklyTasks[tIdx];
      const windowStart = Math.max(effectiveFromDay, cal.toDay(task.startDate));
      const dayLo = Math.max(wStart, windowStart);
      if (dayLo > weekEnd) continue;

      const currentActive = activeDaysByTask.get(task.id) ?? [];
      const effectiveInWeek = getEffectiveAnchorDays(task).some(
        (d) => d >= wStart && d <= weekEnd,
      );
      if (effectiveInWeek) continue;

      const span = Math.max(1, weekEnd - dayLo + 1);
      const idealDay = Math.min(weekEnd, dayLo + (tIdx % span));

      let bestDay: number | null = null;
      let bestScore = Infinity;

      for (let d = dayLo; d <= weekEnd; d++) {
        if (isBlackout(d) || violatesCooldownDays(task, d, currentActive)) continue;
        const sc = scoreCandidateDay(d, idealDay, task);
        if (sc < bestScore) {
          bestScore = sc;
          bestDay = d;
        }
      }

      if (bestDay === null) {
        for (let d = dayLo; d <= weekEnd; d++) {
          if (isBlackout(d)) continue;
          if (currentActive.includes(d)) continue;
          const tooClose = currentActive.some((prev) => Math.abs(prev - d) < 2);
          if (tooClose) continue;
          const sc = scoreCandidateDay(d, idealDay, task);
          if (sc < bestScore) {
            bestScore = sc;
            bestDay = d;
          }
        }
      }

      if (bestDay !== null) {
        commitOccurrence(task, bestDay, idealDay);
      }
    }
  }

  for (let pass = 0; pass < 3; pass++) {
    let improved = false;
    for (let i = 0; i < generatedEntries.length; i++) {
      const entry = generatedEntries[i];
      const task = taskMap.get(entry.occ.taskId);
      if (!task || task.cadenceType === 'every_n_days' || task.nthWeekdayRule) continue;

      const currentDay = entry.day;
      if (isFourWeekOrMonthly(task)) {
        const curBucket = getBucket(currentDay);
        // Keep clean solo 4-week lanes stable unless currently sharing a day
        if (!curBucket || curBucket.activeCount <= 1) continue;
      }

      const windowStartDay = Math.max(effectiveFromDay, cal.toDay(task.startDate));
      const allTaskDays = activeDaysByTask.get(task.id) ?? [];

      let candLo: number;
      let candHi: number;
      if (task.cadenceType === 'weekly' && task.recurrenceMode !== 'floating') {
        const [ws, we] = cal.weekBounds(cal.weekIndex(currentDay));
        candLo = Math.max(windowStartDay, ws);
        candHi = Math.min(horizonEndDay, we);
      } else {
        candLo = Math.max(windowStartDay, currentDay - 3);
        candHi = Math.min(horizonEndDay, currentDay + 3);
      }

      removeFromBucket(currentDay, entry.occ, task);
      const currentScore = scoreCandidateDay(currentDay, entry.idealDay, task);

      let bestTarget = currentDay;
      let bestScore = currentScore;

      for (let d = candLo; d <= candHi; d++) {
        if (d === currentDay || isBlackout(d)) continue;
        if (violatesCooldownDays(task, d, allTaskDays, currentDay)) continue;
        const b = getBucket(d);
        if (isFourWeekOrMonthly(task) && b && b.fourWeekCount > 0) continue;

        const sc = scoreCandidateDay(d, entry.idealDay, task);
        if (sc + 1 < bestScore) {
          bestScore = sc;
          bestTarget = d;
        }
      }

      if (bestTarget !== currentDay) {
        const pos = allTaskDays.indexOf(currentDay);
        if (pos >= 0) allTaskDays.splice(pos, 1);
        insertSortedDay(allTaskDays, bestTarget);
        entry.day = bestTarget;
        entry.occ.scheduledDate = cal.toIso(bestTarget);
        improved = true;
      }
      addToBucket(entry.day, entry.occ, task);
    }
    if (!improved) break;
  }

  const generatedOccurrences = generatedEntries.map((e) => e.occ);
  const finalOccurrences = [...frozenOccurrences, ...generatedOccurrences].sort((a, b) => {
    if (a.scheduledDate !== b.scheduledDate) {
      return a.scheduledDate.localeCompare(b.scheduledDate);
    }
    return a.taskId.localeCompare(b.taskId);
  });

  const oldFutureById = new Map<string, TaskOccurrence>();
  for (const occ of existingOccurrences) {
    if (
      cal.toDay(occ.scheduledDate) >= effectiveFromDay &&
      occ.status === 'pending' &&
      !occ.isPinned
    ) {
      oldFutureById.set(occ.occurrenceId, occ);
    }
  }

  let movedCount = 0;
  let matchedOld = 0;
  for (const occ of generatedOccurrences) {
    const prev = oldFutureById.get(occ.occurrenceId);
    if (prev) {
      matchedOld++;
      if (prev.scheduledDate !== occ.scheduledDate) movedCount++;
    }
  }

  const metrics = computeScheduleMetrics(finalOccurrences, tasks);

  void maxISO;
  void minISO;

  return {
    occurrences: finalOccurrences,
    summary: {
      effectiveFrom,
      movedCount,
      addedCount: Math.max(0, generatedOccurrences.length - matchedOld),
      removedCount: Math.max(0, oldFutureById.size - matchedOld),
      fourWeekOverlaps: metrics.fourWeekOverlaps,
      cooldownViolations: metrics.cooldownViolations,
      peakDailyLoad: metrics.peakDailyLoad,
      peakDailyTasks: metrics.peakDailyTasks,
    },
  };
}

export function generateInitialSchedule(
  tasks: TaskDefinition[],
  settings: ScheduleSettings,
): RebalanceResult {
  return rebalanceSchedule({
    tasks,
    existingOccurrences: [],
    settings,
    effectiveFrom: settings.horizonStartDate,
  });
}

export function validateMove(
  occurrence: TaskOccurrence,
  targetDate: string,
  tasks: TaskDefinition[],
  allOccurrences: TaskOccurrence[],
  settings: ScheduleSettings,
  todayIso?: string,
): MoveValidation {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const task = taskMap.get(occurrence.taskId);
  if (!task) {
    return { severity: 'error', hardViolation: true, reasons: ['Task definition not found.'] };
  }

  const reasons: string[] = [];
  let hardViolation = false;
  let isPastDate = false;

  if (todayIso && targetDate < todayIso) {
    hardViolation = true;
    isPastDate = true;
    reasons.push(
      `Past date: ${targetDate} is before today (${todayIso}). Moving here will mark this task overdue unless completed.`,
    );
  }

  const blackout = isDateInBlackout(targetDate, settings.blackoutWindows);
  if (blackout) {
    hardViolation = true;
    reasons.push(
      `Vacation / blackout: ${blackout.label} (${blackout.startDate} – ${blackout.endDate}).`,
    );
  }

  const allowed = normalizeAllowedWeekdays(task.allowedWeekdays);
  if (allowed && !allowed.includes(getDayOfWeekUTC(targetDate))) {
    hardViolation = true;
    reasons.push(
      `Day rule: ${task.id} is restricted to ${formatAllowedWeekdaysSummary(allowed)}.`,
    );
  }

  if (task.nthWeekdayRule && !matchesNthWeekdayRule(targetDate, task.nthWeekdayRule)) {
    reasons.push(`Rule prefers ${formatNthWeekdayRule(task.nthWeekdayRule)}.`);
  }

  const sameTaskOther = allOccurrences.filter(
    (o) =>
      o.occurrenceId !== occurrence.occurrenceId &&
      o.taskId === occurrence.taskId &&
      o.status !== 'skipped',
  );

  const sameDayOther = allOccurrences.filter(
    (o) =>
      o.occurrenceId !== occurrence.occurrenceId &&
      o.scheduledDate === targetDate &&
      o.status !== 'skipped',
  );

  if (sameDayOther.some((o) => o.taskId === task.id)) {
    hardViolation = true;
    reasons.push(`Duplicate: ${task.id} is already scheduled on ${targetDate}.`);
  }

  const cooldown = getCooldownDays(task);
  for (const other of sameTaskOther) {
    const gap = Math.abs(diffDays(other.scheduledDate, targetDate));
    if (task.cadenceType === 'annual' && gap < 330) {
      hardViolation = true;
      reasons.push(
        `Annual cooldown breach: ${task.id} also occurs on ${other.scheduledDate} (${gap} days away; minimum 330 days).`,
      );
    } else if (task.cadenceType === 'semi_annual' && gap < 150) {
      hardViolation = true;
      reasons.push(
        `Semi-annual cooldown breach: ${task.id} also occurs on ${other.scheduledDate} (${gap} days away; minimum 150 days).`,
      );
    } else if (task.cadenceType === 'quarterly' && gap < 75) {
      hardViolation = true;
      reasons.push(
        `Quarterly cooldown breach: ${task.id} also occurs on ${other.scheduledDate} (${gap} days away; minimum 75 days).`,
      );
    } else if (task.cadenceType === 'every_4_weeks' && gap < 28) {
      hardViolation = true;
      reasons.push(
        `4-week cooldown breach: ${task.id} also occurs on ${other.scheduledDate} (${gap} days away; minimum 28 days).`,
      );
    } else if (
      task.cadenceType === 'monthly' &&
      (getYearMonth(other.scheduledDate) === getYearMonth(targetDate) || gap < 24)
    ) {
      hardViolation = true;
      reasons.push(
        `Monthly duplicate: ${task.id} already appears on ${other.scheduledDate}.`,
      );
    } else if (task.cadenceType === 'biweekly' && gap < 10) {
      hardViolation = true;
      reasons.push(
        `Biweekly spacing conflict: ${task.id} also occurs ${gap} days away (${other.scheduledDate}).`,
      );
    } else if (task.cadenceType === 'weekly' && gap < 4) {
      hardViolation = true;
      reasons.push(
        `Weekly spacing conflict: ${task.id} also occurs ${gap} days away (${other.scheduledDate}).`,
      );
    } else if (task.cadenceType === 'every_n_days' && gap < cooldown) {
      hardViolation = true;
      reasons.push(
        `Cadence conflict: ${task.id} occurs ${gap} days from ${other.scheduledDate}.`,
      );
    }
  }

  const otherFourWeek = sameDayOther.filter((o) => {
    const t = taskMap.get(o.taskId);
    return t ? isFourWeekOrMonthly(t) : false;
  });

  if (isFourWeekOrMonthly(task)) {
    if (otherFourWeek.length > 0) {
      hardViolation = true;
      reasons.push(
        `4-week overlap: overlaps with ${otherFourWeek.map((o) => o.taskId).join(', ')}.`,
      );
    } else if (sameDayOther.length > 0) {
      reasons.push(
        `Shares day with ${sameDayOther.map((o) => o.taskId).join(', ')} (4-week tasks prefer solo days).`,
      );
    }
  } else if (otherFourWeek.length > 0) {
    reasons.push(
      `Shares day with 4-week task ${otherFourWeek.map((o) => o.taskId).join(', ')}.`,
    );
  }

  const newDayPoints =
    task.effortWeight +
    sameDayOther.reduce((sum, o) => sum + (taskMap.get(o.taskId)?.effortWeight ?? 1), 0);
  const newDayCount = sameDayOther.length + 1;

  if (newDayPoints > settings.dailyCapacityPoints || newDayCount >= 3) {
    reasons.push(
      `Elevated day load: ${newDayCount} tasks (${newDayPoints} effort pts).`,
    );
  }

  if (hardViolation) {
    return {
      severity: 'error',
      hardViolation: true,
      ...(isPastDate ? { isPastDate: true } : {}),
      reasons,
    };
  }
  if (reasons.length > 0) {
    return { severity: 'warning', hardViolation: false, reasons };
  }
  return {
    severity: 'optimal',
    hardViolation: false,
    reasons: ['Optimal slot with no conflicts.'],
  };
}

export function computeScheduleMetrics(
  occurrences: TaskOccurrence[],
  tasks: TaskDefinition[],
): {
  fourWeekOverlaps: number;
  fourWeekWithAnyOverlap: number;
  cooldownViolations: number;
  peakDailyLoad: number;
  peakDailyTasks: number;
  totalActiveOccurrences: number;
} {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const byDay = new Map<string, TaskOccurrence[]>();
  const datesByTask = new Map<string, string[]>();

  let totalActiveOccurrences = 0;

  for (const occ of occurrences) {
    if (occ.status === 'skipped') continue;
    if (!taskMap.has(occ.taskId)) continue;
    totalActiveOccurrences++;
    const list = byDay.get(occ.scheduledDate) ?? [];
    list.push(occ);
    byDay.set(occ.scheduledDate, list);

    const tDates = datesByTask.get(occ.taskId) ?? [];
    tDates.push(occ.scheduledDate);
    datesByTask.set(occ.taskId, tDates);
  }

  let fourWeekOverlaps = 0;
  let fourWeekWithAnyOverlap = 0;
  let peakDailyLoad = 0;
  let peakDailyTasks = 0;

  for (const dayOccs of byDay.values()) {
    let fw = 0;
    let pts = 0;
    for (const o of dayOccs) {
      const t = taskMap.get(o.taskId);
      if (!t) continue;
      pts += t.effortWeight;
      if (isFourWeekOrMonthly(t)) fw++;
    }
    if (fw > 1) fourWeekOverlaps += fw - 1;
    if (fw >= 1 && dayOccs.length > 1) fourWeekWithAnyOverlap++;
    if (pts > peakDailyLoad) peakDailyLoad = pts;
    if (dayOccs.length > peakDailyTasks) peakDailyTasks = dayOccs.length;
  }

  let cooldownViolations = 0;
  for (const [taskId, dates] of datesByTask.entries()) {
    const task = taskMap.get(taskId);
    if (!task) continue;
    const sorted = [...dates].sort();
    for (let i = 1; i < sorted.length; i++) {
      const gap = diffDays(sorted[i - 1], sorted[i]);
      if (task.cadenceType === 'every_4_weeks' && gap < 28) {
        cooldownViolations++;
      } else if (
        task.cadenceType === 'monthly' &&
        (getYearMonth(sorted[i - 1]) === getYearMonth(sorted[i]) || gap < 24)
      ) {
        cooldownViolations++;
      } else if (task.cadenceType === 'quarterly' && gap < 75) {
        cooldownViolations++;
      } else if (task.cadenceType === 'semi_annual' && gap < 150) {
        cooldownViolations++;
      } else if (task.cadenceType === 'annual' && gap < 330) {
        cooldownViolations++;
      }
    }
  }

  return {
    fourWeekOverlaps,
    fourWeekWithAnyOverlap,
    cooldownViolations,
    peakDailyLoad,
    peakDailyTasks,
    totalActiveOccurrences,
  };
}

export interface RollingHorizonResult {
  extended: boolean;
  settings: ScheduleSettings;
  occurrences: TaskOccurrence[];
  summary?: RebalanceSummary;
}

/**
 * Automatically extends the planning horizon out to `todayIso + targetForwardDays`
 * whenever fewer than `minRemainingDays` (default 300) remain, keeping all prior
 * occurrences immutable by rebalancing strictly after the previous horizon end.
 */
export function extendRollingHorizonIfNeeded(
  tasks: TaskDefinition[],
  existingOccurrences: TaskOccurrence[],
  settings: ScheduleSettings,
  todayIso: string,
  options?: {
    minRemainingDays?: number;
    targetForwardDays?: number;
  },
): RollingHorizonResult {
  const minRemainingDays = options?.minRemainingDays ?? 300;
  const targetForwardDays = options?.targetForwardDays ?? 365;

  const baseMs = parseISODateUTC(settings.horizonStartDate);
  const currentEndIso = formatUTCDateISO(
    baseMs + Math.max(0, settings.horizonDays - 1) * 86_400_000,
  );
  const remainingDays = diffDays(todayIso, currentEndIso);

  if (remainingDays >= minRemainingDays) {
    return {
      extended: false,
      settings,
      occurrences: existingOccurrences,
    };
  }

  const targetEndIso = formatUTCDateISO(
    parseISODateUTC(todayIso) + targetForwardDays * 86_400_000,
  );
  const nextHorizonDays = Math.max(
    settings.horizonDays,
    diffDays(settings.horizonStartDate, targetEndIso) + 1,
  );

  const nextSettings: ScheduleSettings = {
    ...settings,
    horizonDays: nextHorizonDays,
  };

  if (tasks.length === 0) {
    return {
      extended: true,
      settings: nextSettings,
      occurrences: existingOccurrences,
    };
  }

  const nextDayAfterOldEnd = formatUTCDateISO(
    parseISODateUTC(currentEndIso) + 86_400_000,
  );
  const effectiveFrom = maxISO(nextDayAfterOldEnd, todayIso);

  const res = rebalanceSchedule({
    tasks,
    existingOccurrences,
    settings: nextSettings,
    effectiveFrom,
  });

  return {
    extended: true,
    settings: nextSettings,
    occurrences: res.occurrences,
    summary: res.summary,
  };
}
