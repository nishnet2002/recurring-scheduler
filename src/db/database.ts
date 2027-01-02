import Dexie, { type Table } from 'dexie';
import {
  APP_VERSION,
  BACKUP_FORMAT_ID,
  CURRENT_SCHEMA_VERSION,
} from '../constants/version';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
  extractClassCode,
  getDefaultClassColor,
  normalizeClassCode,
} from '../data/seedData';
import { generateInitialSchedule } from '../engine/scheduler';
import type {
  BlackoutWindow,
  CadenceType,
  ChecklistItem,
  ClassMetadata,
  NthWeekdayRule,
  OccurrenceStatus,
  RecurrenceMode,
  ReminderSettings,
  ScheduleExportBundle,
  ScheduleSettings,
  SkipPolicy,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { formatUTCDateISO, getTodayISO, parseISODateUTC } from '../utils/dates';
import {
  isValidTaskCode,
  normalizeTaskCode,
  sanitizeDisplayText,
} from '../utils/textSafety';
import { normalizeAllowedWeekdays } from '../utils/weekdayRules';
import {
  migrateExportBundle,
  upgradeOccurrenceRecordV1ToV2,
  upgradeSettingsV3ToV4,
  upgradeTaskRecordV2ToV3,
  upgradeTaskRecordV3ToV4,
} from './migrations';

interface MetaRecord {
  key: string;
  value: unknown;
}

const VALID_CADENCES = new Set<CadenceType>([
  'every_n_days',
  'weekly',
  'biweekly',
  'every_4_weeks',
  'monthly',
  'quarterly',
  'semi_annual',
  'annual',
]);
const VALID_SKIP_POLICIES = new Set<SkipPolicy>(['skip_cycle', 'reschedule_soonest']);
const VALID_STATUSES = new Set<OccurrenceStatus>(['pending', 'completed', 'skipped']);
const VALID_NTH_VALUES = new Set([1, 2, 3, 4, -1]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isValidISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const ms = parseISODateUTC(value);
  if (!Number.isFinite(ms)) return false;
  return formatUTCDateISO(ms) === value;
}

function stringArraysEqual(a?: string[], b?: string[]): boolean {
  if (a === b) return true;
  const aa = a ?? [];
  const bb = b ?? [];
  if (aa.length !== bb.length) return false;
  for (let i = 0; i < aa.length; i++) {
    if (aa[i] !== bb[i]) return false;
  }
  return true;
}

function occurrenceChanged(a: TaskOccurrence, b: TaskOccurrence): boolean {
  return (
    a.taskId !== b.taskId ||
    a.scheduledDate !== b.scheduledDate ||
    a.originalDate !== b.originalDate ||
    a.status !== b.status ||
    a.isPinned !== b.isPinned ||
    a.completedAt !== b.completedAt ||
    a.skippedAt !== b.skippedAt ||
    a.note !== b.note ||
    a.updatedAt !== b.updatedAt ||
    !stringArraysEqual(a.completedChecklistIds, b.completedChecklistIds)
  );
}

function computeOccurrenceDelta(
  prevOccurrences: TaskOccurrence[],
  nextOccurrences: TaskOccurrence[],
): { toPut: TaskOccurrence[]; toDeleteIds: string[] } {
  const prevById = new Map(prevOccurrences.map((o) => [o.occurrenceId, o]));
  const nextIds = new Set<string>();
  const toPut: TaskOccurrence[] = [];

  for (const occ of nextOccurrences) {
    nextIds.add(occ.occurrenceId);
    const prev = prevById.get(occ.occurrenceId);
    if (!prev || occurrenceChanged(prev, occ)) {
      toPut.push(occ);
    }
  }

  const toDeleteIds: string[] = [];
  for (const prev of prevOccurrences) {
    if (!nextIds.has(prev.occurrenceId)) {
      toDeleteIds.push(prev.occurrenceId);
    }
  }

  return { toPut, toDeleteIds };
}

export type StartupErrorKind = 'version-mismatch' | 'blocked' | 'storage-error';

export interface StartupErrorInfo {
  kind: StartupErrorKind;
  message: string;
  technicalDetail?: string;
}

function extractErrorDetails(err: unknown): { name: string; message: string } {
  if (!err || typeof err !== 'object') {
    return { name: 'Error', message: typeof err === 'string' ? err : '' };
  }
  const obj = err as { name?: unknown; message?: unknown; inner?: unknown };
  const name = typeof obj.name === 'string' ? obj.name : 'Error';
  const message = typeof obj.message === 'string' ? obj.message : '';
  if (obj.inner && typeof obj.inner === 'object') {
    const inner = obj.inner as { name?: unknown; message?: unknown };
    const innerName = typeof inner.name === 'string' ? inner.name : '';
    const innerMsg = typeof inner.message === 'string' ? inner.message : '';
    if (innerName === 'VersionError' || /version/i.test(innerMsg)) {
      return { name: innerName || name, message: innerMsg || message };
    }
    if (!message && innerMsg) {
      return { name: innerName || name, message: innerMsg };
    }
  }
  return { name, message };
}

export function classifyStartupError(err: unknown): StartupErrorInfo {
  const { name, message } = extractErrorDetails(err);
  const technicalDetail =
    name || message ? `${name}${message ? `: ${message}` : ''}` : undefined;

  if (
    name === 'VersionError' ||
    /requested version.*less than.*existing version/i.test(message) ||
    /schema v\d+ is newer/i.test(message)
  ) {
    return {
      kind: 'version-mismatch',
      message:
        'This tab is running an older cached version of Recurring Schedule than your saved browser database. Update and reload to keep your tasks intact.',
      technicalDetail,
    };
  }

  if (/blocked/i.test(name) || /blocked/i.test(message)) {
    return {
      kind: 'blocked',
      message:
        'Another open tab is currently holding browser storage. Close other tabs for this site and tap Retry.',
      technicalDetail,
    };
  }

  return {
    kind: 'storage-error',
    message:
      'Browser storage could not be opened right now. This can happen after waking a mobile tab from the background or in restricted private-browsing modes.',
    technicalDetail,
  };
}

class RecurringSchedulerDB extends Dexie {
  classes!: Table<ClassMetadata, string>;
  tasks!: Table<TaskDefinition, string>;
  occurrences!: Table<TaskOccurrence, string>;
  archivedOccurrences!: Table<TaskOccurrence, string>;
  meta!: Table<MetaRecord, string>;

  private blockedListeners = new Set<() => void>();

  subscribeBlocked(listener: () => void): () => void {
    this.blockedListeners.add(listener);
    return () => {
      this.blockedListeners.delete(listener);
    };
  }

  constructor(dbName = 'recurring_scheduler_db') {
    super(dbName);
    this.on('versionchange', () => {
      this.close({ disableAutoOpen: false });
    });
    this.on('blocked', () => {
      for (const listener of this.blockedListeners) {
        listener();
      }
    });

    this.version(1).stores({
      classes: '&classCode',
      tasks: '&id, classCode, cadenceType, isActive',
      occurrences: '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
      meta: '&key',
    });
    this.version(2)
      .stores({
        classes: '&classCode',
        tasks: '&id, classCode, cadenceType, isActive',
        occurrences:
          '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate], [status+scheduledDate]',
        archivedOccurrences:
          '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
        meta: '&key',
      })
      .upgrade((tx) =>
        tx
          .table('occurrences')
          .toCollection()
          .modify((occ: Record<string, unknown>) => {
            const upgraded = upgradeOccurrenceRecordV1ToV2(occ);
            occ.originalDate = upgraded.originalDate;
            occ.isPinned = upgraded.isPinned;
          })
          .then(() => tx.table('meta').put({ key: 'schemaVersion', value: 2 })),
      );
    this.version(3)
      .stores({
        classes: '&classCode',
        tasks: '&id, classCode, cadenceType, isActive',
        occurrences:
          '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate], [status+scheduledDate]',
        archivedOccurrences:
          '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
        meta: '&key',
      })
      .upgrade((tx) =>
        tx
          .table('tasks')
          .toCollection()
          .modify((task: Record<string, unknown>) => {
            const upgraded = upgradeTaskRecordV2ToV3(task);
            task.classCode = upgraded.classCode;
          })
          .then(() => tx.table('meta').put({ key: 'schemaVersion', value: 3 })),
      );
    this.version(4)
      .stores({
        classes: '&classCode',
        tasks: '&id, classCode, cadenceType, isActive',
        occurrences:
          '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate], [status+scheduledDate]',
        archivedOccurrences:
          '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
        meta: '&key',
      })
      .upgrade((tx) =>
        tx
          .table('tasks')
          .toCollection()
          .modify((task: Record<string, unknown>) => {
            const upgraded = upgradeTaskRecordV3ToV4(task);
            task.recurrenceMode = upgraded.recurrenceMode;
            if (upgraded.nthWeekdayRule !== undefined) {
              task.nthWeekdayRule = upgraded.nthWeekdayRule;
            }
            if (upgraded.checklist !== undefined) {
              task.checklist = upgraded.checklist;
            }
          })
          .then(() => tx.table('meta').get('settings'))
          .then((rawRec: unknown) => {
            const settingsRec = rawRec as { key: string; value?: unknown } | undefined;
            if (
              settingsRec?.value &&
              typeof settingsRec.value === 'object' &&
              !Array.isArray(settingsRec.value)
            ) {
              const upgradedSettings = upgradeSettingsV3ToV4(
                settingsRec.value as Record<string, unknown>,
              );
              return tx.table('meta').put({ key: 'settings', value: upgradedSettings });
            }
            return undefined;
          })
          .then(() => tx.table('meta').put({ key: 'schemaVersion', value: 4 })),
      );
  }
}

export const db = new RecurringSchedulerDB();

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (db.isOpen()) {
      db.close({ disableAutoOpen: false });
    }
  });
}

export async function ensureDatabaseReady(
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  try {
    await targetDb.open();
  } catch (err) {
    const info = classifyStartupError(err);
    if (info.kind === 'version-mismatch') {
      throw err;
    }
    targetDb.close({ disableAutoOpen: false });
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 300);
    });
    await targetDb.open();
  }

  const schemaRec = await targetDb.meta.get('schemaVersion');
  if (
    typeof schemaRec?.value === 'number' &&
    Number.isInteger(schemaRec.value) &&
    schemaRec.value > CURRENT_SCHEMA_VERSION
  ) {
    targetDb.close({ disableAutoOpen: false });
    const versionErr = new Error(
      `Database schema v${schemaRec.value} is newer than this app build (schema v${CURRENT_SCHEMA_VERSION}).`,
    );
    versionErr.name = 'VersionError';
    throw versionErr;
  }
}

export async function deleteAndRecreateDatabase(
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  targetDb.close({ disableAutoOpen: false });
  await targetDb.delete();
  await targetDb.open();
}

export { CURRENT_SCHEMA_VERSION };

export interface LoadedAppState {
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings;
}

export async function initializeOrLoadState(
  targetDb: RecurringSchedulerDB = db,
): Promise<LoadedAppState> {
  const [existingTasks, settingsMeta, initializedMeta] = await Promise.all([
    targetDb.tasks.toArray(),
    targetDb.meta.get('settings'),
    targetDb.meta.get('initialized'),
  ]);

  if (
    settingsMeta?.value &&
    (existingTasks.length > 0 || initializedMeta?.value === true)
  ) {
    const [classes, occurrences] = await Promise.all([
      targetDb.classes.toArray(),
      targetDb.occurrences.toArray(),
    ]);
    occurrences.sort((a, b) =>
      a.scheduledDate === b.scheduledDate
        ? a.taskId.localeCompare(b.taskId)
        : a.scheduledDate.localeCompare(b.scheduledDate),
    );
    return {
      classes,
      tasks: existingTasks,
      occurrences,
      settings: settingsMeta.value as ScheduleSettings,
    };
  }

  return resetToSeedState(getTodayISO(), targetDb);
}

export async function getOnboardingCompleted(
  targetDb: RecurringSchedulerDB = db,
): Promise<boolean> {
  const record = await targetDb.meta.get('onboardingCompleted');
  return record?.value === true;
}

export async function setOnboardingCompleted(
  completed: boolean,
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.meta.put({ key: 'onboardingCompleted', value: completed });
}

export async function getLastBackupAt(
  targetDb: RecurringSchedulerDB = db,
): Promise<string | null> {
  const record = await targetDb.meta.get('lastBackupAt');
  return typeof record?.value === 'string' ? record.value : null;
}

export async function setLastBackupAt(
  isoTimestamp: string,
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.meta.put({ key: 'lastBackupAt', value: isoTimestamp });
}

export async function getChangesSinceBackup(
  targetDb: RecurringSchedulerDB = db,
): Promise<number> {
  const record = await targetDb.meta.get('changesSinceBackup');
  return typeof record?.value === 'number' && Number.isFinite(record.value)
    ? Math.max(0, Math.floor(record.value))
    : 0;
}

export async function incrementChangesSinceBackup(
  delta = 1,
  targetDb: RecurringSchedulerDB = db,
): Promise<number> {
  let next = 0;
  await targetDb.transaction('rw', targetDb.meta, async () => {
    const cur = await targetDb.meta.get('changesSinceBackup');
    const prev =
      typeof cur?.value === 'number' && Number.isFinite(cur.value)
        ? Math.max(0, Math.floor(cur.value))
        : 0;
    next = prev + Math.max(1, Math.floor(delta));
    await targetDb.meta.put({ key: 'changesSinceBackup', value: next });
  });
  return next;
}

export async function resetChangesSinceBackup(
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.meta.put({ key: 'changesSinceBackup', value: 0 });
}

export async function getAutoBackupFileHandle(
  targetDb: RecurringSchedulerDB = db,
): Promise<FileSystemFileHandle | null> {
  const record = await targetDb.meta.get('autoBackupFileHandle');
  return record?.value ? (record.value as FileSystemFileHandle) : null;
}

export async function saveAutoBackupFileHandle(
  handle: FileSystemFileHandle,
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.meta.put({ key: 'autoBackupFileHandle', value: handle });
}

export async function clearAutoBackupFileHandle(
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.meta.delete('autoBackupFileHandle');
}

/**
 * Pure helper that toggles a single mini-checklist step on an occurrence without
 * mutating the input record or arrays.
 */
export function applyChecklistItemToggle(
  occurrence: TaskOccurrence,
  itemId: string,
  updatedAt: string,
): TaskOccurrence {
  const currentIds = occurrence.completedChecklistIds ?? [];
  const exists = currentIds.includes(itemId);
  const nextIds = exists
    ? currentIds.filter((id) => id !== itemId)
    : [...currentIds, itemId];
  return {
    ...occurrence,
    completedChecklistIds: nextIds.length > 0 ? nextIds : undefined,
    updatedAt,
  };
}

/**
 * Granular single-row update for Done/Pin/Note toggles without clearing tables.
 */
export async function updateOccurrenceRecord(
  occurrence: TaskOccurrence,
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.transaction('rw', targetDb.occurrences, targetDb.meta, async () => {
    await targetDb.occurrences.put(occurrence);
    await targetDb.meta.put({ key: 'lastSavedAt', value: new Date().toISOString() });
  });
}

/**
 * Atomic read-modify-write toggle for a single mini-checklist step inside one
 * IndexedDB transaction so rapid concurrent toggles cannot overwrite each other.
 */
export async function toggleOccurrenceChecklistItem(
  occurrenceId: string,
  itemId: string,
  updatedAt = new Date().toISOString(),
  targetDb: RecurringSchedulerDB = db,
  options?: { incrementChanges?: boolean },
): Promise<{ occurrence: TaskOccurrence | null; changesSinceBackup?: number }> {
  let updated: TaskOccurrence | null = null;
  let changesSinceBackup: number | undefined;
  await targetDb.transaction('rw', targetDb.occurrences, targetDb.meta, async () => {
    const existing = await targetDb.occurrences.get(occurrenceId);
    if (!existing) return;
    updated = applyChecklistItemToggle(existing, itemId, updatedAt);
    await targetDb.occurrences.put(updated);
    await targetDb.meta.put({ key: 'lastSavedAt', value: updatedAt });
    if (options?.incrementChanges) {
      const cur = await targetDb.meta.get('changesSinceBackup');
      const prev =
        typeof cur?.value === 'number' && Number.isFinite(cur.value)
          ? Math.max(0, Math.floor(cur.value))
          : 0;
      changesSinceBackup = prev + 1;
      await targetDb.meta.put({ key: 'changesSinceBackup', value: changesSinceBackup });
    }
  });
  return { occurrence: updated, changesSinceBackup };
}

/**
 * Atomic read-modify-write patch for single-occurrence fields (status, pin, note,
 * scheduledDate) so concurrent updates to unrelated fields such as
 * completedChecklistIds are never clobbered by stale closures.
 */
export async function patchOccurrenceRecord(
  occurrenceId: string,
  patch: Partial<Omit<TaskOccurrence, 'occurrenceId'>>,
  targetDb: RecurringSchedulerDB = db,
): Promise<TaskOccurrence | null> {
  let updated: TaskOccurrence | null = null;
  const savedAt = patch.updatedAt ?? new Date().toISOString();
  await targetDb.transaction('rw', targetDb.occurrences, targetDb.meta, async () => {
    const existing = await targetDb.occurrences.get(occurrenceId);
    if (!existing) return;
    updated = {
      ...existing,
      ...patch,
      updatedAt: savedAt,
    };
    await targetDb.occurrences.put(updated);
    await targetDb.meta.put({ key: 'lastSavedAt', value: savedAt });
  });
  return updated;
}

export type OccurrenceWriteOp =
  | {
      kind: 'toggle-checklist';
      occurrenceId: string;
      itemId: string;
      updatedAt: string;
    }
  | {
      kind: 'patch';
      occurrenceId: string;
      patch: Partial<Omit<TaskOccurrence, 'occurrenceId'>> & { updatedAt: string };
    };

/**
 * Applies a batch of single-occurrence mutations (checklist toggles and field
 * patches) atomically in a single IndexedDB readwrite transaction, preserving
 * exact operation order, never resurrecting deleted rows, and incrementing
 * changesSinceBackup once by the number of applied operations.
 */
export async function applyOccurrenceWriteBatch(
  ops: ReadonlyArray<OccurrenceWriteOp>,
  targetDb: RecurringSchedulerDB = db,
  options?: { incrementChanges?: boolean },
): Promise<{ appliedCount: number; changesSinceBackup?: number }> {
  if (ops.length === 0) return { appliedCount: 0 };

  let appliedCount = 0;
  let changesSinceBackup: number | undefined;

  await targetDb.transaction('rw', targetDb.occurrences, targetDb.meta, async () => {
    const uniqueIds = Array.from(new Set(ops.map((op) => op.occurrenceId)));
    const existingRows = await targetDb.occurrences.bulkGet(uniqueIds);
    const byId = new Map<string, TaskOccurrence>();
    for (let i = 0; i < uniqueIds.length; i++) {
      const row = existingRows[i];
      if (row) byId.set(uniqueIds[i], row);
    }

    const dirtyIds = new Set<string>();
    let latestUpdatedAt = '';

    for (const op of ops) {
      const current = byId.get(op.occurrenceId);
      if (!current) continue;

      let next: TaskOccurrence;
      let opUpdatedAt: string;
      if (op.kind === 'toggle-checklist') {
        opUpdatedAt = op.updatedAt;
        next = applyChecklistItemToggle(current, op.itemId, op.updatedAt);
      } else {
        opUpdatedAt = op.patch.updatedAt;
        next = {
          ...current,
          ...op.patch,
          updatedAt: opUpdatedAt,
        };
      }

      byId.set(op.occurrenceId, next);
      dirtyIds.add(op.occurrenceId);
      appliedCount += 1;
      if (opUpdatedAt > latestUpdatedAt) latestUpdatedAt = opUpdatedAt;
    }

    if (dirtyIds.size === 0) return;

    const rowsToPut: TaskOccurrence[] = [];
    for (const id of dirtyIds) {
      const row = byId.get(id);
      if (row) rowsToPut.push(row);
    }

    await targetDb.occurrences.bulkPut(rowsToPut);
    await targetDb.meta.put({
      key: 'lastSavedAt',
      value: latestUpdatedAt || new Date().toISOString(),
    });

    if (options?.incrementChanges && appliedCount > 0) {
      const cur = await targetDb.meta.get('changesSinceBackup');
      const prev =
        typeof cur?.value === 'number' && Number.isFinite(cur.value)
          ? Math.max(0, Math.floor(cur.value))
          : 0;
      changesSinceBackup = prev + appliedCount;
      await targetDb.meta.put({ key: 'changesSinceBackup', value: changesSinceBackup });
    }
  });

  return { appliedCount, changesSinceBackup };
}

/**
 * Incremental occurrence delta write (and optional settings update) for moves, skips,
 * rebalances, and rolling horizon extensions.
 */
export async function saveOccurrenceDelta(
  prevOccurrences: TaskOccurrence[],
  nextOccurrences: TaskOccurrence[],
  nextSettings?: ScheduleSettings,
  targetDb: RecurringSchedulerDB = db,
): Promise<{ putCount: number; deletedCount: number }> {
  const { toPut, toDeleteIds } = computeOccurrenceDelta(prevOccurrences, nextOccurrences);
  await targetDb.transaction('rw', targetDb.occurrences, targetDb.meta, async () => {
    if (toDeleteIds.length > 0) await targetDb.occurrences.bulkDelete(toDeleteIds);
    if (toPut.length > 0) await targetDb.occurrences.bulkPut(toPut);
    if (nextSettings) {
      await targetDb.meta.put({ key: 'settings', value: nextSettings });
    }
    await targetDb.meta.put({ key: 'initialized', value: true });
    await targetDb.meta.put({ key: 'schemaVersion', value: CURRENT_SCHEMA_VERSION });
    await targetDb.meta.put({ key: 'lastSavedAt', value: new Date().toISOString() });
  });
  return { putCount: toPut.length, deletedCount: toDeleteIds.length };
}

/**
 * Incremental class metadata update without touching tasks or occurrences.
 */
export async function saveClassesMetadata(
  classes: ClassMetadata[],
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.transaction('rw', targetDb.classes, targetDb.meta, async () => {
    const existing = await targetDb.classes.toArray();
    const nextCodes = new Set(classes.map((c) => c.classCode));
    const removed = existing
      .filter((c) => !nextCodes.has(c.classCode))
      .map((c) => c.classCode);
    if (removed.length > 0) await targetDb.classes.bulkDelete(removed);
    if (classes.length > 0) await targetDb.classes.bulkPut(classes);
    await targetDb.meta.put({ key: 'lastSavedAt', value: new Date().toISOString() });
  });
}

/**
 * Incremental task add/edit + occurrence delta write.
 */
export async function saveTaskAndDelta(
  task: TaskDefinition,
  classes: ClassMetadata[],
  prevOccurrences: TaskOccurrence[],
  nextOccurrences: TaskOccurrence[],
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  const { toPut, toDeleteIds } = computeOccurrenceDelta(prevOccurrences, nextOccurrences);
  await targetDb.transaction(
    'rw',
    targetDb.classes,
    targetDb.tasks,
    targetDb.occurrences,
    targetDb.meta,
    async () => {
      await targetDb.tasks.put(task);
      if (classes.length > 0) await targetDb.classes.bulkPut(classes);
      if (toDeleteIds.length > 0) await targetDb.occurrences.bulkDelete(toDeleteIds);
      if (toPut.length > 0) await targetDb.occurrences.bulkPut(toPut);
      await targetDb.meta.put({ key: 'initialized', value: true });
      await targetDb.meta.put({ key: 'lastSavedAt', value: new Date().toISOString() });
    },
  );
}

/**
 * Incremental task deletion + occurrence delta write.
 */
export async function deleteTaskAndDelta(
  taskId: string,
  prevOccurrences: TaskOccurrence[],
  nextOccurrences: TaskOccurrence[],
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  const { toPut, toDeleteIds } = computeOccurrenceDelta(prevOccurrences, nextOccurrences);
  await targetDb.transaction(
    'rw',
    targetDb.tasks,
    targetDb.occurrences,
    targetDb.meta,
    async () => {
      await targetDb.tasks.delete(taskId);
      if (toDeleteIds.length > 0) await targetDb.occurrences.bulkDelete(toDeleteIds);
      if (toPut.length > 0) await targetDb.occurrences.bulkPut(toPut);
      await targetDb.meta.put({ key: 'lastSavedAt', value: new Date().toISOString() });
    },
  );
}

/**
 * Indexed date-range query against occurrences.scheduledDate (Dexie v2).
 */
export async function loadOccurrencesInRange(
  fromIso: string,
  toIso: string,
  targetDb: RecurringSchedulerDB = db,
): Promise<TaskOccurrence[]> {
  return targetDb.occurrences
    .where('scheduledDate')
    .between(fromIso, toIso, true, true)
    .toArray();
}

/**
 * Moves completed/skipped occurrences strictly older than cutoffIso into the
 * archivedOccurrences table while leaving pending items untouched.
 */
export async function archiveOccurrencesBefore(
  cutoffIso: string,
  targetDb: RecurringSchedulerDB = db,
): Promise<number> {
  const candidates = await targetDb.occurrences
    .where('scheduledDate')
    .below(cutoffIso)
    .filter((o) => o.status === 'completed' || o.status === 'skipped')
    .toArray();

  if (candidates.length === 0) return 0;

  await targetDb.transaction(
    'rw',
    targetDb.occurrences,
    targetDb.archivedOccurrences,
    targetDb.meta,
    async () => {
      await targetDb.archivedOccurrences.bulkPut(candidates);
      await targetDb.occurrences.bulkDelete(candidates.map((o) => o.occurrenceId));
      await targetDb.meta.put({ key: 'lastArchivedAt', value: new Date().toISOString() });
    },
  );

  return candidates.length;
}

export async function loadArchivedOccurrences(
  taskId?: string,
  targetDb: RecurringSchedulerDB = db,
): Promise<TaskOccurrence[]> {
  const rows = taskId
    ? await targetDb.archivedOccurrences.where('taskId').equals(taskId).toArray()
    : await targetDb.archivedOccurrences.toArray();
  return rows.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
}

export async function saveFullState(
  state: LoadedAppState,
  targetDb: RecurringSchedulerDB = db,
  options?: { clearArchive?: boolean },
): Promise<void> {
  const clearArchive = options?.clearArchive === true;
  await targetDb.transaction(
    'rw',
    [
      targetDb.classes,
      targetDb.tasks,
      targetDb.occurrences,
      targetDb.archivedOccurrences,
      targetDb.meta,
    ],
    async () => {
      await targetDb.classes.clear();
      await targetDb.tasks.clear();
      await targetDb.occurrences.clear();
      if (clearArchive) {
        await targetDb.archivedOccurrences.clear();
      }

      if (state.classes.length > 0) await targetDb.classes.bulkPut(state.classes);
      if (state.tasks.length > 0) await targetDb.tasks.bulkPut(state.tasks);
      if (state.occurrences.length > 0) {
        await targetDb.occurrences.bulkPut(state.occurrences);
      }

      await targetDb.meta.put({ key: 'initialized', value: true });
      await targetDb.meta.put({ key: 'settings', value: state.settings });
      await targetDb.meta.put({ key: 'schemaVersion', value: CURRENT_SCHEMA_VERSION });
      await targetDb.meta.put({ key: 'lastSavedAt', value: new Date().toISOString() });
    },
  );
}

export async function resetToSeedState(
  startDate = getTodayISO(),
  targetDb: RecurringSchedulerDB = db,
): Promise<LoadedAppState> {
  const classes = createSeedClasses();
  const tasks = createSeedTasks(startDate);
  const settings = createSeedSettings(startDate);
  const { occurrences } = generateInitialSchedule(tasks, settings);

  const state: LoadedAppState = { classes, tasks, occurrences, settings };
  await saveFullState(state, targetDb, { clearArchive: true });
  return state;
}

export function createExportBundle(state: LoadedAppState): ScheduleExportBundle {
  return {
    format: BACKUP_FORMAT_ID,
    appVersion: APP_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    classes: state.classes,
    tasks: state.tasks,
    occurrences: state.occurrences,
    settings: state.settings,
  };
}

/**
 * Creates a complete JSON export bundle combining in-memory active state with any
 * historical occurrences previously moved to the Dexie v2 archivedOccurrences table.
 */
export async function createFullExportBundle(
  state: LoadedAppState,
  targetDb: RecurringSchedulerDB = db,
): Promise<ScheduleExportBundle> {
  const archivedOccs = await targetDb.archivedOccurrences
    .toArray()
    .catch(() => [] as TaskOccurrence[]);
  const activeIds = new Set(state.occurrences.map((o) => o.occurrenceId));
  const mergedOccurrences = [
    ...archivedOccs.filter((o) => !activeIds.has(o.occurrenceId)),
    ...state.occurrences,
  ].sort((a, b) =>
    a.scheduledDate === b.scheduledDate
      ? a.taskId.localeCompare(b.taskId)
      : a.scheduledDate.localeCompare(b.scheduledDate),
  );
  return createExportBundle({
    ...state,
    occurrences: mergedOccurrences,
  });
}

/**
 * Direct IndexedDB export used by AppErrorBoundary for emergency recovery backups
 * even if React UI state fails to render.
 */
export async function exportCurrentDatabaseBundle(
  targetDb: RecurringSchedulerDB = db,
): Promise<ScheduleExportBundle> {
  const [classes, tasks, activeOccs, archivedOccs, settingsMeta] = await Promise.all([
    targetDb.classes.toArray(),
    targetDb.tasks.toArray(),
    targetDb.occurrences.toArray(),
    targetDb.archivedOccurrences.toArray().catch(() => [] as TaskOccurrence[]),
    targetDb.meta.get('settings'),
  ]);
  const settings =
    (settingsMeta?.value as ScheduleSettings | undefined) ?? createSeedSettings();
  const activeIds = new Set(activeOccs.map((o) => o.occurrenceId));
  const mergedOccs = [
    ...archivedOccs.filter((o) => !activeIds.has(o.occurrenceId)),
    ...activeOccs,
  ];
  return createExportBundle({ classes, tasks, occurrences: mergedOccs, settings });
}

export interface ParsedImportBundleResult {
  state: LoadedAppState;
  fromVersion: number;
  toVersion: number;
  migrated: boolean;
}

export function parseAndMigrateImportBundle(raw: unknown): ParsedImportBundleResult {
  const migration = migrateExportBundle(raw);
  const state = validateNormalizedBundle(migration.bundle);
  return {
    state,
    fromVersion: migration.fromVersion,
    toVersion: migration.toVersion,
    migrated: migration.migrated,
  };
}

export function validateImportBundle(raw: unknown): LoadedAppState {
  return parseAndMigrateImportBundle(raw).state;
}

function validateNormalizedBundle(obj: Record<string, unknown>): LoadedAppState {
  if (
    !Array.isArray(obj.tasks) ||
    !Array.isArray(obj.occurrences) ||
    !obj.settings ||
    typeof obj.settings !== 'object' ||
    Array.isArray(obj.settings)
  ) {
    throw new Error('Backup must contain tasks, occurrences, and settings.');
  }

  const rawSettings = obj.settings as Record<string, unknown>;
  if (!isValidISODate(rawSettings.horizonStartDate)) {
    throw new Error('Backup settings must include a valid horizonStartDate (YYYY-MM-DD).');
  }
  const rawHorizonDays = Number(rawSettings.horizonDays);
  const rawWeekStartsOn = Number(rawSettings.weekStartsOn);
  const rawDaily = Number(rawSettings.dailyCapacityPoints);
  const rawWeekly = Number(rawSettings.weeklyCapacityPoints);

  let blackoutWindows: BlackoutWindow[] | undefined;
  if (Array.isArray(rawSettings.blackoutWindows)) {
    const cleaned = rawSettings.blackoutWindows
      .filter((entry): entry is Record<string, unknown> =>
        Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)),
      )
      .map((entry, idx) => ({
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `blackout-${idx + 1}`,
        startDate: typeof entry.startDate === 'string' ? entry.startDate.trim() : '',
        endDate: typeof entry.endDate === 'string' ? entry.endDate.trim() : '',
        label:
          typeof entry.label === 'string' && sanitizeDisplayText(entry.label)
            ? sanitizeDisplayText(entry.label)
            : 'Away',
      }))
      .filter(
        (w) =>
          isValidISODate(w.startDate) &&
          isValidISODate(w.endDate) &&
          w.startDate <= w.endDate,
      );
    blackoutWindows = cleaned;
  }

  let reminders: ReminderSettings | undefined;
  if (
    rawSettings.reminders &&
    typeof rawSettings.reminders === 'object' &&
    !Array.isArray(rawSettings.reminders)
  ) {
    const rem = rawSettings.reminders as Record<string, unknown>;
    const time =
      typeof rem.time === 'string' && TIME_HHMM_RE.test(rem.time.trim())
        ? rem.time.trim()
        : '08:30';
    reminders = { enabled: Boolean(rem.enabled), time };
  }

  const settings: ScheduleSettings = {
    horizonStartDate: rawSettings.horizonStartDate,
    horizonDays: Number.isFinite(rawHorizonDays)
      ? Math.min(3650, Math.max(30, Math.round(rawHorizonDays)))
      : 365,
    weekStartsOn: rawWeekStartsOn === 0 ? 0 : 1,
    dailyCapacityPoints: Number.isFinite(rawDaily)
      ? Math.min(20, Math.max(1, Math.round(rawDaily)))
      : 3,
    weeklyCapacityPoints: Number.isFinite(rawWeekly)
      ? Math.min(80, Math.max(3, Math.round(rawWeekly)))
      : 15,
    ...(blackoutWindows !== undefined ? { blackoutWindows } : {}),
    ...(reminders !== undefined ? { reminders } : {}),
  };

  const seenTaskIds = new Set<string>();
  const taskIdRemap = new Map<string, string>();
  const normalizedTasks: TaskDefinition[] = obj.tasks.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Invalid task entry at index ${idx}.`);
    }
    const t = entry as Record<string, unknown>;
    const rawId = typeof t.id === 'string' ? t.id.trim().toUpperCase() : '';
    if (!rawId) {
      throw new Error(`Task at index ${idx} is missing a valid id.`);
    }

    const rawClassCode =
      typeof t.classCode === 'string' && t.classCode.trim()
        ? normalizeClassCode(t.classCode, extractClassCode(rawId))
        : extractClassCode(rawId);

    let id: string;
    if (isValidTaskCode(rawId)) {
      id = rawId;
      if (seenTaskIds.has(id)) {
        throw new Error(`Duplicate task id "${id}" in backup.`);
      }
    } else {
      if (taskIdRemap.has(rawId)) {
        throw new Error(`Duplicate task id "${rawId}" in backup.`);
      }
      const base = normalizeTaskCode(rawId, `${rawClassCode}${idx + 1}`);
      id = base;
      let suffix = 2;
      while (seenTaskIds.has(id)) {
        id = `${base.slice(0, Math.max(1, 16 - String(suffix).length))}${suffix}`;
        suffix++;
      }
      taskIdRemap.set(rawId, id);
    }
    seenTaskIds.add(id);

    const cadenceType = t.cadenceType as CadenceType;
    if (!VALID_CADENCES.has(cadenceType)) {
      throw new Error(`Task "${id}" has an invalid cadenceType.`);
    }

    const skipPolicy: SkipPolicy = VALID_SKIP_POLICIES.has(t.skipPolicy as SkipPolicy)
      ? (t.skipPolicy as SkipPolicy)
      : 'skip_cycle';

    const startDate = isValidISODate(t.startDate)
      ? t.startDate
      : settings.horizonStartDate;

    const rawEffort = Number(t.effortWeight);
    const rawInterval = Number(t.intervalDays);

    const recurrenceMode: RecurrenceMode =
      t.recurrenceMode === 'floating' ? 'floating' : 'fixed';

    let nthWeekdayRule: NthWeekdayRule | undefined;
    if (
      t.nthWeekdayRule &&
      typeof t.nthWeekdayRule === 'object' &&
      !Array.isArray(t.nthWeekdayRule)
    ) {
      const r = t.nthWeekdayRule as Record<string, unknown>;
      const nth = Number(r.nth);
      const weekday = Number(r.weekday);
      if (
        VALID_NTH_VALUES.has(nth) &&
        Number.isInteger(weekday) &&
        weekday >= 0 &&
        weekday <= 6
      ) {
        nthWeekdayRule = { nth: nth as NthWeekdayRule['nth'], weekday };
      }
    }

    let checklist: ChecklistItem[] | undefined;
    if (Array.isArray(t.checklist)) {
      const cleaned = t.checklist
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object' && !Array.isArray(item)),
        )
        .map((item, i) => ({
          id:
            typeof item.id === 'string' && sanitizeDisplayText(item.id)
              ? sanitizeDisplayText(item.id)
              : `step-${i + 1}`,
          text: typeof item.text === 'string' ? sanitizeDisplayText(item.text) : '',
        }))
        .filter((item) => item.text.length > 0)
        .slice(0, 8);
      if (cleaned.length > 0) checklist = cleaned;
    }

    const cleanLabel =
      typeof t.label === 'string' ? sanitizeDisplayText(t.label) : '';
    const cleanNotes =
      typeof t.notes === 'string'
        ? sanitizeDisplayText(t.notes, { multiline: true, trim: false })
        : '';

    return {
      id,
      classCode: rawClassCode,
      label: cleanLabel || `Task ${id}`,
      notes: cleanNotes,
      cadenceType,
      intervalDays: Number.isFinite(rawInterval)
        ? Math.min(365, Math.max(1, Math.round(rawInterval)))
        : 7,
      effortWeight: Number.isFinite(rawEffort)
        ? Math.min(5, Math.max(1, Math.round(rawEffort)))
        : 1,
      skipPolicy,
      allowedWeekdays: Array.isArray(t.allowedWeekdays)
        ? normalizeAllowedWeekdays(t.allowedWeekdays.map(Number))
        : undefined,
      recurrenceMode,
      ...(nthWeekdayRule ? { nthWeekdayRule } : {}),
      ...(checklist ? { checklist } : {}),
      startDate,
      isActive: typeof t.isActive === 'boolean' ? t.isActive : true,
      createdAt:
        typeof t.createdAt === 'string' && t.createdAt
          ? t.createdAt
          : new Date().toISOString(),
      ...(typeof t.updatedAt === 'string' && t.updatedAt
        ? { updatedAt: t.updatedAt }
        : {}),
    };
  });

  const seenOccIds = new Set<string>();
  const normalizedOccurrences: TaskOccurrence[] = obj.occurrences.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Invalid occurrence entry at index ${idx}.`);
    }
    const o = entry as Record<string, unknown>;
    const rawOccurrenceId =
      typeof o.occurrenceId === 'string' ? o.occurrenceId.trim() : '';
    if (!rawOccurrenceId) {
      throw new Error(`Occurrence at index ${idx} is missing a valid occurrenceId.`);
    }

    const rawTaskId = typeof o.taskId === 'string' ? o.taskId.trim().toUpperCase() : '';
    const wasRemapped = taskIdRemap.has(rawTaskId);
    const taskId = taskIdRemap.get(rawTaskId) ?? rawTaskId;
    if (!taskId || !seenTaskIds.has(taskId)) {
      throw new Error(
        `Occurrence "${rawOccurrenceId}" references unknown taskId "${rawTaskId || '(empty)'}".`,
      );
    }

    if (!isValidISODate(o.scheduledDate)) {
      throw new Error(
        `Occurrence "${rawOccurrenceId}" has an invalid scheduledDate.`,
      );
    }

    const status = o.status as OccurrenceStatus;
    if (!VALID_STATUSES.has(status)) {
      throw new Error(`Occurrence "${rawOccurrenceId}" has an invalid status.`);
    }

    const cleanOccId = sanitizeDisplayText(rawOccurrenceId);
    const hasInvalidOccChars = cleanOccId !== rawOccurrenceId || !cleanOccId;
    let occurrenceId: string;
    if (!wasRemapped && !hasInvalidOccChars) {
      occurrenceId = rawOccurrenceId;
      if (seenOccIds.has(occurrenceId)) {
        throw new Error(`Duplicate occurrenceId "${occurrenceId}" in backup.`);
      }
    } else {
      let seq = idx + 1;
      occurrenceId = `${taskId}__${o.scheduledDate}__${seq}`;
      while (seenOccIds.has(occurrenceId)) {
        seq++;
        occurrenceId = `${taskId}__${o.scheduledDate}__${seq}`;
      }
    }
    seenOccIds.add(occurrenceId);

    const originalDate = isValidISODate(o.originalDate)
      ? o.originalDate
      : o.scheduledDate;

    const completedChecklistIds = Array.isArray(o.completedChecklistIds)
      ? Array.from(
          new Set(
            o.completedChecklistIds
              .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
              .map((v) => sanitizeDisplayText(v))
              .filter(Boolean),
          ),
        )
      : undefined;

    const cleanNote =
      typeof o.note === 'string'
        ? sanitizeDisplayText(o.note, { multiline: true })
        : undefined;

    return {
      occurrenceId,
      taskId,
      scheduledDate: o.scheduledDate,
      originalDate,
      status,
      isPinned: Boolean(o.isPinned),
      completedAt: typeof o.completedAt === 'string' ? o.completedAt : undefined,
      skippedAt: typeof o.skippedAt === 'string' ? o.skippedAt : undefined,
      note: cleanNote !== undefined && cleanNote.length > 0 ? cleanNote : undefined,
      ...(completedChecklistIds && completedChecklistIds.length > 0
        ? { completedChecklistIds }
        : {}),
      ...(typeof o.updatedAt === 'string' && o.updatedAt
        ? { updatedAt: o.updatedAt }
        : {}),
    };
  });

  let classes: ClassMetadata[];
  if (Array.isArray(obj.classes)) {
    const byCode = new Map<string, ClassMetadata>();
    for (const entry of obj.classes) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const c = entry as Record<string, unknown>;
      const code =
        typeof c.classCode === 'string' && c.classCode.trim()
          ? normalizeClassCode(c.classCode, '')
          : '';
      if (!code) continue;
      const cleanName = typeof c.name === 'string' ? sanitizeDisplayText(c.name) : '';
      const cleanDesc =
        typeof c.description === 'string'
          ? sanitizeDisplayText(c.description, { multiline: true })
          : '';
      byCode.set(code, {
        classCode: code,
        name: cleanName || `Category ${code}`,
        colorHex:
          typeof c.colorHex === 'string' && HEX_COLOR_RE.test(c.colorHex.trim())
            ? c.colorHex.trim()
            : getDefaultClassColor(code),
        description: cleanDesc,
      });
    }
    classes = byCode.size > 0 ? Array.from(byCode.values()) : createSeedClasses();
  } else {
    classes = createSeedClasses();
  }

  return {
    classes,
    tasks: normalizedTasks,
    occurrences: normalizedOccurrences,
    settings,
  };
}

export { RecurringSchedulerDB };
