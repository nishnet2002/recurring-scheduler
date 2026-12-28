import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
} from '../../data/seedData';
import {
  RecurringSchedulerDB,
  archiveOccurrencesBefore,
  createExportBundle,
  createFullExportBundle,
  deleteTaskAndDelta,
  exportCurrentDatabaseBundle,
  getLastBackupAt,
  initializeOrLoadState,
  isValidISODate,
  loadArchivedOccurrences,
  loadOccurrencesInRange,
  resetToSeedState,
  saveClassesMetadata,
  saveFullState,
  saveOccurrenceDelta,
  saveTaskAndDelta,
  setLastBackupAt,
  updateOccurrenceRecord,
  validateImportBundle,
} from '../database';
import { rebalanceScheduleAsync, shouldUseWorker } from '../../engine/rebalanceAsync';
import { extendRollingHorizonIfNeeded, generateInitialSchedule } from '../../engine/scheduler';
import type { TaskDefinition } from '../../types/schedule';
import { addDays, diffDays } from '../../utils/dates';

describe('Phase 2 persistence, rolling horizon, validation & worker fallback', () => {
  it('automatically extends rolling 365-day horizon when fewer than 300 days remain while preserving past occurrences', () => {
    const start = '2026-01-01';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const initial = generateInitialSchedule(tasks, settings);

    // Day 30: 335 days remain -> should NOT extend
    const noOp = extendRollingHorizonIfNeeded(
      tasks,
      initial.occurrences,
      settings,
      addDays(start, 30),
    );
    expect(noOp.extended).toBe(false);
    expect(noOp.settings.horizonDays).toBe(365);

    // Day 100: only 264 days remain (< 300) -> extends to today + 365 days
    const today = addDays(start, 100);
    const extended = extendRollingHorizonIfNeeded(
      tasks,
      initial.occurrences,
      settings,
      today,
    );
    expect(extended.extended).toBe(true);
    const newEnd = addDays(
      extended.settings.horizonStartDate,
      extended.settings.horizonDays - 1,
    );
    expect(diffDays(today, newEnd)).toBe(365);

    // All occurrences inside the original 365-day window must remain 100% identical
    const oldEnd = addDays(start, settings.horizonDays - 1);
    const originalSnap = initial.occurrences
      .map((o) => `${o.taskId}@${o.scheduledDate}`)
      .sort();
    const preservedSnap = extended.occurrences
      .filter((o) => o.scheduledDate <= oldEnd)
      .map((o) => `${o.taskId}@${o.scheduledDate}`)
      .sort();
    expect(preservedSnap).toEqual(originalSnap);
    expect(extended.occurrences.some((o) => o.scheduledDate > oldEnd)).toBe(true);
  });

  it('supports granular Dexie v2 writes, date-range queries, archiving, and emergency DB export', async () => {
    const testDb = new RecurringSchedulerDB('test_phase2_db_' + Date.now());
    const initial = await initializeOrLoadState(testDb);

    // Single-row update without wiping tables
    const target = {
      ...initial.occurrences[0],
      status: 'completed' as const,
      completedAt: '2026-12-20T10:00:00.000Z',
    };
    await updateOccurrenceRecord(target, testDb);
    const stored = await testDb.occurrences.get(target.occurrenceId);
    expect(stored?.status).toBe('completed');

    // Delta write adds/deletes only changed rows
    const trimmed = initial.occurrences.slice(1);
    const deltaRes = await saveOccurrenceDelta(
      initial.occurrences,
      trimmed,
      initial.settings,
      testDb,
    );
    expect(deltaRes.deletedCount).toBe(1);
    expect(await testDb.occurrences.count()).toBe(trimmed.length);

    // Indexed date-range query
    const rangeStart = initial.settings.horizonStartDate;
    const rangeEnd = addDays(rangeStart, 14);
    const inRange = await loadOccurrencesInRange(rangeStart, rangeEnd, testDb);
    expect(inRange.length).toBeGreaterThan(0);
    expect(
      inRange.every((o) => o.scheduledDate >= rangeStart && o.scheduledDate <= rangeEnd),
    ).toBe(true);

    // Task add/edit & delete incremental helpers + class metadata update
    const extraTask: TaskDefinition = {
      id: '3Z1',
      classCode: '3',
      label: 'Quarterly Audit',
      notes: '',
      cadenceType: 'every_4_weeks',
      intervalDays: 28,
      effortWeight: 2,
      skipPolicy: 'skip_cycle',
      startDate: rangeStart,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    const nextClasses = [
      ...initial.classes,
      { classCode: '3', name: 'Category 3', colorHex: '#D97706', description: 'Extra' },
    ];
    await saveTaskAndDelta(extraTask, nextClasses, trimmed, trimmed, testDb);
    expect((await testDb.tasks.get('3Z1'))?.label).toBe('Quarterly Audit');
    await saveClassesMetadata(createSeedClasses(), testDb);
    expect(await testDb.classes.count()).toBe(2);
    await deleteTaskAndDelta('3Z1', trimmed, trimmed, testDb);
    expect(await testDb.tasks.get('3Z1')).toBeUndefined();

    // Archiving moves completed/skipped occurrences older than cutoff, keeps pending
    const oldCompleted = {
      ...trimmed[0],
      occurrenceId: 'old-done-1',
      scheduledDate: '2025-01-10',
      originalDate: '2025-01-10',
      status: 'completed' as const,
    };
    const oldPending = {
      ...trimmed[0],
      occurrenceId: 'old-pending-1',
      scheduledDate: '2025-01-11',
      originalDate: '2025-01-11',
      status: 'pending' as const,
    };
    await testDb.occurrences.bulkPut([oldCompleted, oldPending]);

    const archivedCount = await archiveOccurrencesBefore('2025-06-01', testDb);
    expect(archivedCount).toBe(1);
    expect(await testDb.occurrences.get('old-done-1')).toBeUndefined();
    expect(await testDb.occurrences.get('old-pending-1')).toBeDefined();

    const archivedRows = await loadArchivedOccurrences(undefined, testDb);
    expect(archivedRows.map((o) => o.occurrenceId)).toEqual(['old-done-1']);

    // Last backup timestamp & emergency full DB export (includes archived rows)
    expect(await getLastBackupAt(testDb)).toBeNull();
    await setLastBackupAt('2026-12-28T12:00:00.000Z', testDb);
    expect(await getLastBackupAt(testDb)).toBe('2026-12-28T12:00:00.000Z');

    const emergencyBundle = await exportCurrentDatabaseBundle(testDb);
    expect(emergencyBundle.occurrences.some((o) => o.occurrenceId === 'old-done-1')).toBe(
      true,
    );

    // Normal Settings JSON export (createFullExportBundle) also includes archived rows
    // and produces a valid deduplicated import bundle
    const activeAfterArchive = await testDb.occurrences.toArray();
    const fullExport = await createFullExportBundle(
      {
        classes: await testDb.classes.toArray(),
        tasks: await testDb.tasks.toArray(),
        occurrences: activeAfterArchive,
        settings: initial.settings,
      },
      testDb,
    );
    expect(fullExport.occurrences.some((o) => o.occurrenceId === 'old-done-1')).toBe(true);
    expect(() => validateImportBundle(fullExport)).not.toThrow();

    // Default saveFullState (used by Undo) preserves archivedOccurrences
    await saveFullState(
      {
        classes: await testDb.classes.toArray(),
        tasks: await testDb.tasks.toArray(),
        occurrences: activeAfterArchive,
        settings: initial.settings,
      },
      testDb,
    );
    expect(await loadArchivedOccurrences(undefined, testDb)).toHaveLength(1);

    // resetToSeedState clears archivedOccurrences so old data does not leak into fresh backups
    await resetToSeedState(initial.settings.horizonStartDate, testDb);
    expect(await loadArchivedOccurrences(undefined, testDb)).toHaveLength(0);
  });

  it('strictly validates imported JSON bundles and rejects corrupt dates, enums, or orphan tasks', () => {
    expect(isValidISODate('2026-12-28')).toBe(true);
    expect(isValidISODate('2026-02-31')).toBe(false);
    expect(isValidISODate('not-a-date')).toBe(false);

    const start = '2026-12-14';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(tasks, settings);
    const validBundle = createExportBundle({
      classes: createSeedClasses(),
      tasks,
      occurrences,
      settings,
    });

    const parsed = validateImportBundle(validBundle);
    expect(parsed.tasks).toHaveLength(15);

    // Invalid horizon date
    expect(() =>
      validateImportBundle({
        ...validBundle,
        settings: { ...validBundle.settings, horizonStartDate: '2026-02-30' },
      }),
    ).toThrow(/horizonStartDate/);

    // Invalid cadenceType
    expect(() =>
      validateImportBundle({
        ...validBundle,
        tasks: [{ ...tasks[0], cadenceType: 'hourly' }],
      }),
    ).toThrow(/cadenceType/);

    // Duplicate task IDs
    expect(() =>
      validateImportBundle({
        ...validBundle,
        tasks: [tasks[0], tasks[0]],
      }),
    ).toThrow(/Duplicate task id/);

    // Orphan occurrence referencing missing taskId
    expect(() =>
      validateImportBundle({
        ...validBundle,
        occurrences: [{ ...occurrences[0], taskId: 'NOPE' }],
      }),
    ).toThrow(/unknown taskId/);

    // Invalid occurrence status
    expect(() =>
      validateImportBundle({
        ...validBundle,
        occurrences: [{ ...occurrences[0], status: 'deleted' }],
      }),
    ).toThrow(/invalid status/);

    // Clamps out-of-range numeric settings safely
    const clamped = validateImportBundle({
      ...validBundle,
      settings: {
        ...validBundle.settings,
        dailyCapacityPoints: 999,
        weeklyCapacityPoints: 1,
        horizonDays: 99999,
      },
    });
    expect(clamped.settings.dailyCapacityPoints).toBe(20);
    expect(clamped.settings.weeklyCapacityPoints).toBe(3);
    expect(clamped.settings.horizonDays).toBe(3650);
  });

  it('determines Web Worker threshold (>30 active tasks) and falls back cleanly in Node/Vitest', async () => {
    const start = '2026-12-14';
    const seed = createSeedTasks(start);
    expect(shouldUseWorker(seed)).toBe(false);

    const manyTasks: TaskDefinition[] = Array.from({ length: 31 }, (_, i) => ({
      ...seed[0],
      id: `T${i + 1}`,
      classCode: 'T',
      label: `Task ${i + 1}`,
    }));
    expect(shouldUseWorker(manyTasks)).toBe(true);

    const settings = createSeedSettings(start);
    const res = await rebalanceScheduleAsync({
      tasks: seed,
      existingOccurrences: [],
      settings,
      effectiveFrom: start,
    });
    expect(res.occurrences.length).toBeGreaterThan(400);
  });
});
