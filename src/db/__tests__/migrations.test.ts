import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { GITHUB_BUG_REPORT_URL } from '../../constants/links';
import {
  APP_VERSION,
  BACKUP_FORMAT_ID,
  CURRENT_SCHEMA_VERSION,
} from '../../constants/version';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
} from '../../data/seedData';
import { generateInitialSchedule } from '../../engine/scheduler';
import {
  RecurringSchedulerDB,
  classifyStartupError,
  createExportBundle,
  ensureDatabaseReady,
  getChangesSinceBackup,
  incrementChangesSinceBackup,
  initializeOrLoadState,
  parseAndMigrateImportBundle,
  resetChangesSinceBackup,
  saveFullState,
} from '../database';
import { migrateExportBundle } from '../migrations';

describe('JSON schema versioning, migrations, and build metadata', () => {
  it('stamps format, appVersion, and schemaVersion into exported bundles and bug report links', () => {
    const start = '2026-12-14';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(tasks, settings);

    const bundle = createExportBundle({
      classes: createSeedClasses(),
      tasks,
      occurrences,
      settings,
    });

    expect(bundle.format).toBe(BACKUP_FORMAT_ID);
    expect(bundle.appVersion).toBe(APP_VERSION);
    expect(bundle.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(CURRENT_SCHEMA_VERSION).toBe(4);

    const decodedBugUrl = decodeURIComponent(GITHUB_BUG_REPORT_URL);
    expect(decodedBugUrl).toContain(`v${APP_VERSION}`);
    expect(decodedBugUrl).toContain(`Data Schema: v${CURRENT_SCHEMA_VERSION}`);
  });

  it('migrates legacy v1, v2, and v3 backups cleanly to v4', () => {
    const start = '2026-12-14';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(tasks, settings);

    // v1 -> v4 (explicit schemaVersion)
    const legacyV1Explicit = {
      schemaVersion: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      classes: createSeedClasses(),
      tasks,
      occurrences: occurrences.map((occ) => ({
        occurrenceId: occ.occurrenceId,
        taskId: occ.taskId,
        scheduledDate: occ.scheduledDate,
        status: occ.status,
      })),
      settings: {
        horizonStartDate: settings.horizonStartDate,
      },
    };

    const explicitResult = parseAndMigrateImportBundle(legacyV1Explicit);
    expect(explicitResult.migrated).toBe(true);
    expect(explicitResult.fromVersion).toBe(1);
    expect(explicitResult.toVersion).toBe(4);
    expect(explicitResult.state.settings.horizonDays).toBe(365);
    expect(explicitResult.state.settings.blackoutWindows).toBeUndefined();
    expect(explicitResult.state.occurrences[0].originalDate).toBe(
      explicitResult.state.occurrences[0].scheduledDate,
    );
    expect(explicitResult.state.occurrences[0].isPinned).toBe(false);

    // Also support legacy exports that omitted schemaVersion altogether
    const { schemaVersion: _omitted, ...legacyNoVersion } = legacyV1Explicit;
    void _omitted;
    const implicitResult = parseAndMigrateImportBundle(legacyNoVersion);
    expect(implicitResult.migrated).toBe(true);
    expect(implicitResult.fromVersion).toBe(1);
    expect(implicitResult.toVersion).toBe(4);

    // v2 -> v4 preserves explicit decoupled classCode
    const v2Bundle = {
      schemaVersion: 2,
      exportedAt: '2026-06-01T00:00:00.000Z',
      classes: [
        ...createSeedClasses(),
        { classCode: 'H', name: 'Home Care', colorHex: '#0F766E', description: '' },
      ],
      tasks: [
        {
          ...tasks[0],
          id: '1A1',
          classCode: 'H',
          label: 'Replace HVAC Air Filter',
        },
      ],
      occurrences: occurrences.filter((o) => o.taskId === tasks[0].id),
      settings,
    };
    const v2Result = parseAndMigrateImportBundle(v2Bundle);
    expect(v2Result.migrated).toBe(true);
    expect(v2Result.fromVersion).toBe(2);
    expect(v2Result.toVersion).toBe(4);
    expect(v2Result.state.tasks[0].classCode).toBe('H');
    expect(v2Result.state.tasks[0].recurrenceMode).toBe('fixed');

    // v3 -> v4 upgrades tasks & settings with v4 defaults
    const v3Bundle = {
      schemaVersion: 3,
      exportedAt: '2026-10-01T00:00:00.000Z',
      classes: createSeedClasses(),
      tasks: [tasks[0]],
      occurrences: occurrences.filter((o) => o.taskId === tasks[0].id),
      settings: {
        horizonStartDate: settings.horizonStartDate,
        horizonDays: 365,
        weekStartsOn: 1,
        dailyCapacityPoints: 3,
        weeklyCapacityPoints: 12,
      },
    };
    const v3Result = parseAndMigrateImportBundle(v3Bundle);
    expect(v3Result.migrated).toBe(true);
    expect(v3Result.fromVersion).toBe(3);
    expect(v3Result.toVersion).toBe(4);
    expect(v3Result.state.tasks[0].recurrenceMode).toBe('fixed');
    expect(v3Result.state.settings.blackoutWindows).toBeUndefined();
  });

  it('persists v4 fields and backup change counter in Dexie v4', async () => {
    const testDb = new RecurringSchedulerDB(`test_v4_db_${Date.now()}`);
    try {
      const start = '2026-12-14';
      const classes = createSeedClasses();
      const tasks = [
        {
          id: 'Q1',
          classCode: '1',
          label: 'Smoke Alarm Check',
          cadenceType: 'quarterly' as const,
          intervalDays: 90,
          effortWeight: 2,
          notes: 'Check all floors',
          startDate: start,
          isActive: true,
          skipPolicy: 'skip_cycle' as const,
          recurrenceMode: 'floating' as const,
          nthWeekdayRule: { nth: 1 as const, weekday: 6 },
          checklist: [{ id: 's1', text: 'Test kitchen alarm' }],
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
      ];
      const settings = {
        ...createSeedSettings(start),
        blackoutWindows: [
          { id: 'bw1', startDate: '2026-12-24', endDate: '2026-12-28', label: 'Holiday' },
        ],
        reminders: { enabled: true, time: '08:15' },
      };
      const occurrences = [
        {
          occurrenceId: 'Q1-1',
          taskId: 'Q1',
          scheduledDate: '2027-01-02',
          originalDate: '2027-01-02',
          status: 'pending' as const,
          isPinned: false,
          completedChecklistIds: ['s1'],
          updatedAt: '2026-12-14T10:05:00.000Z',
        },
      ];

      await saveFullState({ classes, tasks, occurrences, settings }, testDb);
      const loaded = await initializeOrLoadState(testDb);
      expect(loaded.tasks[0].recurrenceMode).toBe('floating');
      expect(loaded.tasks[0].nthWeekdayRule).toEqual({ nth: 1, weekday: 6 });
      expect(loaded.tasks[0].checklist).toEqual([{ id: 's1', text: 'Test kitchen alarm' }]);
      expect(loaded.occurrences[0].completedChecklistIds).toEqual(['s1']);
      expect(loaded.settings.blackoutWindows).toHaveLength(1);
      expect(loaded.settings.reminders).toEqual({ enabled: true, time: '08:15' });

      expect(await getChangesSinceBackup(testDb)).toBe(0);
      expect(await incrementChangesSinceBackup(1, testDb)).toBe(1);
      expect(await incrementChangesSinceBackup(19, testDb)).toBe(20);
      expect(await getChangesSinceBackup(testDb)).toBe(20);
      await resetChangesSinceBackup(testDb);
      expect(await getChangesSinceBackup(testDb)).toBe(0);
    } finally {
      await testDb.delete();
    }
  });

  it('does not mark current-schema bundles as migrated', () => {
    const start = '2026-12-14';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(tasks, settings);
    const currentBundle = createExportBundle({
      classes: createSeedClasses(),
      tasks,
      occurrences,
      settings,
    });

    const parsed = parseAndMigrateImportBundle(currentBundle);
    expect(parsed.migrated).toBe(false);
    expect(parsed.fromVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(parsed.toVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('rejects backups from newer schemas with an upgrade message and blocks invalid versions/formats', () => {
    expect(() =>
      migrateExportBundle({
        schemaVersion: 99,
        appVersion: '3.0.0',
        tasks: [],
        occurrences: [],
        settings: { horizonStartDate: '2026-12-14' },
      }),
    ).toThrow(/newer version of Recurring Schedule \(schema v99 \/ app v3\.0\.0\)/);

    expect(() =>
      migrateExportBundle({
        schemaVersion: 0,
        tasks: [],
        occurrences: [],
        settings: {},
      }),
    ).toThrow(/invalid schemaVersion/);

    expect(() =>
      migrateExportBundle({
        schemaVersion: '2',
        tasks: [],
        occurrences: [],
        settings: {},
      }),
    ).toThrow(/invalid schemaVersion/);

    expect(() =>
      migrateExportBundle({
        format: 'unrelated-app-backup',
        schemaVersion: 2,
        tasks: [],
        occurrences: [],
        settings: {},
      }),
    ).toThrow(/Unsupported backup format/);
  });

  it('upgrades a live Dexie v3 database cleanly to v4 via non-async .then() chains', async () => {
    const dbName = `test_live_v3_to_v4_${Date.now()}`;
    const v3Db = new Dexie(dbName);
    v3Db.version(1).stores({
      classes: '&classCode',
      tasks: '&id, classCode, cadenceType, isActive',
      occurrences: '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
      meta: '&key',
    });
    v3Db.version(2).stores({
      classes: '&classCode',
      tasks: '&id, classCode, cadenceType, isActive',
      occurrences:
        '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate], [status+scheduledDate]',
      archivedOccurrences:
        '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
      meta: '&key',
    });
    v3Db.version(3).stores({
      classes: '&classCode',
      tasks: '&id, classCode, cadenceType, isActive',
      occurrences:
        '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate], [status+scheduledDate]',
      archivedOccurrences:
        '&occurrenceId, taskId, scheduledDate, status, [taskId+scheduledDate]',
      meta: '&key',
    });
    await v3Db.open();
    await v3Db.table('classes').put({
      classCode: '1',
      name: 'Class 1',
      colorHex: '#2563EB',
      description: '',
    });
    await v3Db.table('tasks').put({
      id: '1A1',
      classCode: '1',
      label: 'Legacy v3 Routine',
      cadenceType: 'weekly',
      intervalDays: 7,
      effortWeight: 2,
      notes: '',
      startDate: '2026-12-01',
      isActive: true,
      skipPolicy: 'skip_cycle',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    await v3Db.table('occurrences').put({
      occurrenceId: 'occ-1',
      taskId: '1A1',
      scheduledDate: '2026-12-28',
      originalDate: '2026-12-28',
      status: 'pending',
      isPinned: false,
    });
    await v3Db.table('meta').put({
      key: 'settings',
      value: {
        horizonStartDate: '2026-12-01',
        horizonDays: 365,
        weekStartsOn: 1,
        dailyCapacityPoints: 3,
        weeklyCapacityPoints: 12,
      },
    });
    await v3Db.table('meta').put({ key: 'initialized', value: true });
    await v3Db.table('meta').put({ key: 'schemaVersion', value: 3 });
    v3Db.close();

    const upgradedDb = new RecurringSchedulerDB(dbName);
    try {
      await upgradedDb.open();
      const loaded = await initializeOrLoadState(upgradedDb);
      expect(loaded.tasks).toHaveLength(1);
      expect(loaded.tasks[0].label).toBe('Legacy v3 Routine');
      expect(loaded.tasks[0].recurrenceMode).toBe('fixed');
      expect(loaded.settings.horizonDays).toBe(365);
      const schemaRec = await upgradedDb.meta.get('schemaVersion');
      expect(schemaRec?.value).toBe(4);
    } finally {
      await upgradedDb.delete();
    }
  });

  it('classifies startup errors accurately for VersionError, blocked, and generic storage errors', () => {
    const versionErr = Object.assign(
      new Error('The requested version (40) is less than the existing version (990).'),
      { name: 'VersionError' },
    );
    expect(classifyStartupError(versionErr).kind).toBe('version-mismatch');

    const wrappedDexieErr = {
      name: 'OpenFailedError',
      message: 'Failed to open DB',
      inner: {
        name: 'VersionError',
        message: 'The requested version (40) is less than the existing version (50).',
      },
    };
    expect(classifyStartupError(wrappedDexieErr).kind).toBe('version-mismatch');

    const blockedErr = new Error('Upgrade blocked by another connection');
    expect(classifyStartupError(blockedErr).kind).toBe('blocked');

    const unknownErr = Object.assign(new Error('Internal WebKit error'), {
      name: 'UnknownError',
    });
    const info = classifyStartupError(unknownErr);
    expect(info.kind).toBe('storage-error');
    expect(info.technicalDetail).toContain('UnknownError');
  });

  it('rejects opening a database whose meta.schemaVersion is newer than CURRENT_SCHEMA_VERSION', async () => {
    const dbName = `test_future_schema_${Date.now()}`;
    const testDb = new RecurringSchedulerDB(dbName);
    try {
      await testDb.open();
      await testDb.meta.put({ key: 'schemaVersion', value: 99 });
      testDb.close({ disableAutoOpen: false });

      let caught: unknown;
      try {
        await ensureDatabaseReady(testDb);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeTruthy();
      expect(classifyStartupError(caught).kind).toBe('version-mismatch');
      expect(testDb.isOpen()).toBe(false);
    } finally {
      await testDb.delete();
    }
  });
});
