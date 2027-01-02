import type { LoadedAppState } from '../db/database';
import type {
  BlackoutWindow,
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { normalizeCompareKey } from './textSafety';

function getTaskTimestamp(task: TaskDefinition): number {
  const iso = task.updatedAt ?? task.createdAt ?? '';
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function getOccTimestamp(occ: TaskOccurrence): number {
  const iso = occ.updatedAt ?? occ.completedAt ?? occ.skippedAt ?? '';
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function mergeBlackoutWindows(
  local: BlackoutWindow[] = [],
  remote: BlackoutWindow[] = [],
): BlackoutWindow[] {
  const map = new Map<string, BlackoutWindow>();
  for (const w of [...local, ...remote]) {
    const key = `${w.startDate}__${w.endDate}__${normalizeCompareKey(w.label)}`;
    if (!map.has(key)) map.set(key, w);
  }
  return Array.from(map.values()).toSorted((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
}

/**
 * Pure deterministic conflict-merging between two device states.
 * Unites classes, tasks (newest updatedAt/createdAt wins), occurrences (newest
 * updatedAt/completedAt/skippedAt wins, preserving completions and notes), and blackouts.
 */
export function mergeScheduleStates(
  local: LoadedAppState,
  remote: LoadedAppState,
): LoadedAppState {
  const classMap = new Map<string, ClassMetadata>();
  for (const c of local.classes) classMap.set(c.classCode, c);
  for (const c of remote.classes) {
    if (!classMap.has(c.classCode)) classMap.set(c.classCode, c);
  }

  const taskMap = new Map<string, TaskDefinition>();
  for (const t of local.tasks) taskMap.set(t.id, t);
  for (const r of remote.tasks) {
    const l = taskMap.get(r.id);
    if (!l || getTaskTimestamp(r) > getTaskTimestamp(l)) {
      taskMap.set(r.id, r);
    }
  }

  const occMap = new Map<string, TaskOccurrence>();
  for (const o of local.occurrences) occMap.set(o.occurrenceId, o);
  for (const r of remote.occurrences) {
    const l = occMap.get(r.occurrenceId);
    if (!l) {
      occMap.set(r.occurrenceId, r);
      continue;
    }
    const rTs = getOccTimestamp(r);
    const lTs = getOccTimestamp(l);
    let winner: TaskOccurrence;
    if (rTs > lTs) {
      winner = r;
    } else if (lTs > rTs) {
      winner = l;
    } else if (r.status !== 'pending' && l.status === 'pending') {
      winner = r;
    } else if (l.status !== 'pending' && r.status === 'pending') {
      winner = l;
    } else {
      winner = l;
    }

    const mergedChecklistIds = Array.from(
      new Set([
        ...(l.completedChecklistIds ?? []),
        ...(r.completedChecklistIds ?? []),
      ]),
    );
    const mergedNote = winner.note ?? (winner === l ? r.note : l.note);

    occMap.set(r.occurrenceId, {
      ...winner,
      ...(mergedNote ? { note: mergedNote } : {}),
      ...(mergedChecklistIds.length > 0
        ? { completedChecklistIds: mergedChecklistIds }
        : {}),
    });
  }

  const blackoutWindows = mergeBlackoutWindows(
    local.settings.blackoutWindows,
    remote.settings.blackoutWindows,
  );

  const settings: ScheduleSettings = {
    ...local.settings,
    horizonStartDate:
      local.settings.horizonStartDate <= remote.settings.horizonStartDate
        ? local.settings.horizonStartDate
        : remote.settings.horizonStartDate,
    horizonDays: Math.max(local.settings.horizonDays, remote.settings.horizonDays),
    ...(blackoutWindows.length > 0 ? { blackoutWindows } : { blackoutWindows: [] }),
    reminders: local.settings.reminders ?? remote.settings.reminders,
  };

  const mergedOccurrences = Array.from(occMap.values()).toSorted((a, b) =>
    a.scheduledDate === b.scheduledDate
      ? a.taskId.localeCompare(b.taskId)
      : a.scheduledDate.localeCompare(b.scheduledDate),
  );

  return {
    classes: Array.from(classMap.values()).toSorted((a, b) =>
      a.classCode.localeCompare(b.classCode),
    ),
    tasks: Array.from(taskMap.values()).toSorted((a, b) => a.id.localeCompare(b.id)),
    occurrences: mergedOccurrences,
    settings,
  };
}
