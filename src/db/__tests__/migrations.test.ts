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
import { createExportBundle, parseAndMigrateImportBundle } from '../database';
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

    const decodedBugUrl = decodeURIComponent(GITHUB_BUG_REPORT_URL);
    expect(decodedBugUrl).toContain(`v${APP_VERSION}`);
    expect(decodedBugUrl).toContain(`Data Schema: v${CURRENT_SCHEMA_VERSION}`);
  });

  it('migrates legacy v1 backups (with or without schemaVersion) cleanly to v2', () => {
    const start = '2026-12-14';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(tasks, settings);

    // Strip v2-era fields to simulate a minimal legacy v1 export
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
    expect(explicitResult.toVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(explicitResult.state.settings.horizonDays).toBe(365);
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
    expect(implicitResult.toVersion).toBe(CURRENT_SCHEMA_VERSION);

    // v2 -> v3 migration preserves explicit decoupled classCode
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
    expect(v2Result.toVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(v2Result.state.tasks[0].classCode).toBe('H');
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
});
