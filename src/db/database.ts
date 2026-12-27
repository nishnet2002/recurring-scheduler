import Dexie, { type Table } from 'dexie';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
  extractClassCode,
} from '../data/seedData';
import { generateInitialSchedule } from '../engine/scheduler';
import type {
  ClassMetadata,
  ScheduleExportBundle,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { getTodayISO } from '../utils/dates';
import { normalizeAllowedWeekdays } from '../utils/weekdayRules';

interface MetaRecord {
  key: string;
  value: unknown;
}

class RecurringSchedulerDB extends Dexie {
  classes!: Table<ClassMetadata, string>;
  tasks!: Table<TaskDefinition, string>;
  occurrences!: Table<TaskOccurrence, string>;
  meta!: Table<MetaRecord, string>;

  constructor(dbName = 'recurring_scheduler_db') {
    super(dbName);
    this.version(1).stores({
      classes: '&classCode',
      tasks: '&id, classCode, cadenceType, isActive',
      occurrences: '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
      meta: '&key',
    });
  }
}

export const db = new RecurringSchedulerDB();

export const CURRENT_SCHEMA_VERSION = 1;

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

export async function saveFullState(
  state: LoadedAppState,
  targetDb: RecurringSchedulerDB = db,
): Promise<void> {
  await targetDb.transaction(
    'rw',
    targetDb.classes,
    targetDb.tasks,
    targetDb.occurrences,
    targetDb.meta,
    async () => {
      await targetDb.classes.clear();
      await targetDb.tasks.clear();
      await targetDb.occurrences.clear();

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
  await saveFullState(state, targetDb);
  return state;
}

export function createExportBundle(state: LoadedAppState): ScheduleExportBundle {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    classes: state.classes,
    tasks: state.tasks,
    occurrences: state.occurrences,
    settings: state.settings,
  };
}

export function validateImportBundle(raw: unknown): LoadedAppState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON backup structure.');
  }
  const obj = raw as Partial<ScheduleExportBundle>;
  if (!Array.isArray(obj.tasks) || !Array.isArray(obj.occurrences) || !obj.settings) {
    throw new Error('Backup must contain tasks, occurrences, and settings.');
  }

  const normalizedTasks: TaskDefinition[] = obj.tasks.map((t) => ({
    ...t,
    id: String(t.id).trim().toUpperCase(),
    classCode: extractClassCode(String(t.id)),
    effortWeight: Number(t.effortWeight) || 1,
    intervalDays: Number(t.intervalDays) || 7,
    allowedWeekdays: Array.isArray(t.allowedWeekdays)
      ? normalizeAllowedWeekdays(t.allowedWeekdays.map(Number))
      : undefined,
    isActive: t.isActive ?? true,
  }));

  const classes: ClassMetadata[] = Array.isArray(obj.classes)
    ? obj.classes
    : createSeedClasses();

  return {
    classes,
    tasks: normalizedTasks,
    occurrences: obj.occurrences,
    settings: obj.settings,
  };
}

export { RecurringSchedulerDB };
