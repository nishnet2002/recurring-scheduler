import { validateMove } from '../engine/scheduler';
import type {
  MoveSeverity,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addDays, maxISO } from './dates';

export interface QuickRescheduleOption {
  id: 'tomorrow' | 'next_light_day' | 'next_week';
  label: string;
  date: string;
  severity: MoveSeverity;
  hardViolation: boolean;
  dayPoints: number;
}

function computeDayPoints(
  date: string,
  occurrenceId: string,
  allOccurrences: TaskOccurrence[],
  taskMap: Map<string, TaskDefinition>,
): number {
  let pts = 0;
  for (const occ of allOccurrences) {
    if (occ.occurrenceId === occurrenceId) continue;
    if (occ.status === 'skipped') continue;
    if (occ.scheduledDate === date) {
      pts += taskMap.get(occ.taskId)?.effortWeight ?? 1;
    }
  }
  return pts;
}

/**
 * Computes one-tap quick reschedule options ("Tomorrow", "Next light day", "+1 Week")
 * using live constraint validation so mobile and desktop users can move tasks without
 * hunting through a date picker.
 */
export function findQuickRescheduleOptions(
  occurrence: TaskOccurrence,
  tasks: TaskDefinition[],
  allOccurrences: TaskOccurrence[],
  settings: ScheduleSettings,
  todayIso: string,
): QuickRescheduleOption[] {
  const horizonStart = settings.horizonStartDate;
  const horizonEnd = addDays(horizonStart, settings.horizonDays - 1);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const options: QuickRescheduleOption[] = [];
  const usedDates = new Set<string>([occurrence.scheduledDate]);

  const inHorizon = (iso: string) => iso >= horizonStart && iso <= horizonEnd;

  // 1. Tomorrow (or day after scheduledDate if already in the future)
  const tomorrowIso = addDays(todayIso, 1);
  if (inHorizon(tomorrowIso) && !usedDates.has(tomorrowIso)) {
    const val = validateMove(occurrence, tomorrowIso, tasks, allOccurrences, settings, todayIso);
    options.push({
      id: 'tomorrow',
      label: 'Tomorrow',
      date: tomorrowIso,
      severity: val.severity,
      hardViolation: val.hardViolation,
      dayPoints: computeDayPoints(tomorrowIso, occurrence.occurrenceId, allOccurrences, taskMap),
    });
    usedDates.add(tomorrowIso);
  }

  // 2. Next light day: earliest valid non-conflicting day within 28 days with lowest load
  const scanStart = maxISO(
    horizonStart,
    maxISO(addDays(todayIso, 1), addDays(occurrence.scheduledDate, 1)),
  );
  let bestOptimal: { date: string; points: number } | null = null;
  let bestWarning: { date: string; points: number } | null = null;

  for (let offset = 0; offset < 28; offset++) {
    const candidate = addDays(scanStart, offset);
    if (candidate > horizonEnd) break;
    if (candidate === occurrence.scheduledDate) continue;

    const val = validateMove(occurrence, candidate, tasks, allOccurrences, settings, todayIso);
    if (val.hardViolation) continue;

    const pts = computeDayPoints(candidate, occurrence.occurrenceId, allOccurrences, taskMap);
    if (val.severity === 'optimal') {
      if (!bestOptimal || pts < bestOptimal.points) {
        bestOptimal = { date: candidate, points: pts };
        if (pts === 0) break; // Earliest completely open optimal day
      }
    } else if (!bestWarning || pts < bestWarning.points) {
      bestWarning = { date: candidate, points: pts };
    }
  }

  const chosenLight = bestOptimal ?? bestWarning;
  if (chosenLight && !usedDates.has(chosenLight.date)) {
    const val = validateMove(occurrence, chosenLight.date, tasks, allOccurrences, settings, todayIso);
    options.push({
      id: 'next_light_day',
      label: 'Next light day',
      date: chosenLight.date,
      severity: val.severity,
      hardViolation: val.hardViolation,
      dayPoints: chosenLight.points,
    });
    usedDates.add(chosenLight.date);
  }

  // 3. +1 Week from current scheduled date (or today if overdue)
  const baseForWeek = maxISO(occurrence.scheduledDate, todayIso);
  const nextWeekIso = addDays(baseForWeek, 7);
  if (inHorizon(nextWeekIso) && !usedDates.has(nextWeekIso)) {
    const val = validateMove(occurrence, nextWeekIso, tasks, allOccurrences, settings, todayIso);
    options.push({
      id: 'next_week',
      label: '+1 Week',
      date: nextWeekIso,
      severity: val.severity,
      hardViolation: val.hardViolation,
      dayPoints: computeDayPoints(nextWeekIso, occurrence.occurrenceId, allOccurrences, taskMap),
    });
    usedDates.add(nextWeekIso);
  }

  return options;
}
