import { BACKUP_FORMAT_ID, CURRENT_SCHEMA_VERSION } from '../constants/version';

export interface BundleMigrationResult {
  bundle: Record<string, unknown>;
  fromVersion: number;
  toVersion: number;
  migrated: boolean;
}

/**
 * Pure record-level normalizer shared by Dexie v1 -> v2 upgrades and JSON v1 -> v2 imports.
 */
export function upgradeOccurrenceRecordV1ToV2(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const scheduledDate = raw.scheduledDate;
  const originalDate =
    typeof raw.originalDate === 'string' && raw.originalDate
      ? raw.originalDate
      : scheduledDate;
  return {
    ...raw,
    originalDate,
    isPinned: Boolean(raw.isPinned),
  };
}

/**
 * Pure task-level normalizer shared by Dexie v2 -> v3 upgrades and JSON v2 -> v3 imports.
 * Ensures every task stores an explicit classCode so categories can be decoupled from id[0].
 */
export function upgradeTaskRecordV2ToV3(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const rawId = typeof raw.id === 'string' ? raw.id.trim().toUpperCase() : '';
  const rawClass =
    typeof raw.classCode === 'string'
      ? raw.classCode
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .replace(/_{2,}/g, '_')
          .replace(/^[_-]+|[_-]+$/g, '')
          .slice(0, 16)
      : '';
  const fallbackFromId = rawId.replace(/[^A-Z0-9]/g, '');
  const classCode =
    rawClass.length > 0 ? rawClass : fallbackFromId.length > 0 ? fallbackFromId[0] : '1';
  return {
    ...raw,
    classCode,
  };
}

function migrateV1ToV2(bundle: Record<string, unknown>): Record<string, unknown> {
  const rawSettings =
    bundle.settings && typeof bundle.settings === 'object' && !Array.isArray(bundle.settings)
      ? (bundle.settings as Record<string, unknown>)
      : bundle.settings;

  const upgradedSettings =
    rawSettings && typeof rawSettings === 'object' && !Array.isArray(rawSettings)
      ? {
          horizonDays: 365,
          weekStartsOn: 1,
          dailyCapacityPoints: 3,
          weeklyCapacityPoints: 15,
          ...rawSettings,
        }
      : rawSettings;

  const upgradedOccurrences = Array.isArray(bundle.occurrences)
    ? bundle.occurrences.map((entry) =>
        entry && typeof entry === 'object' && !Array.isArray(entry)
          ? upgradeOccurrenceRecordV1ToV2(entry as Record<string, unknown>)
          : entry,
      )
    : bundle.occurrences;

  return {
    ...bundle,
    format: typeof bundle.format === 'string' ? bundle.format : BACKUP_FORMAT_ID,
    schemaVersion: 2,
    settings: upgradedSettings,
    occurrences: upgradedOccurrences,
  };
}

function migrateV2ToV3(bundle: Record<string, unknown>): Record<string, unknown> {
  const upgradedTasks = Array.isArray(bundle.tasks)
    ? bundle.tasks.map((entry) =>
        entry && typeof entry === 'object' && !Array.isArray(entry)
          ? upgradeTaskRecordV2ToV3(entry as Record<string, unknown>)
          : entry,
      )
    : bundle.tasks;

  return {
    ...bundle,
    format: typeof bundle.format === 'string' ? bundle.format : BACKUP_FORMAT_ID,
    schemaVersion: 3,
    tasks: upgradedTasks,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const VALID_NTH = new Set([1, 2, 3, 4, -1]);

/**
 * Pure task-level normalizer shared by Dexie v3 -> v4 upgrades and JSON v3 -> v4 imports.
 * Normalizes recurrenceMode, nthWeekdayRule, and checklist (capped at 8 items).
 */
export function upgradeTaskRecordV3ToV4(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const recurrenceMode = raw.recurrenceMode === 'floating' ? 'floating' : 'fixed';

  let nthWeekdayRule: { nth: 1 | 2 | 3 | 4 | -1; weekday: number } | undefined;
  if (raw.nthWeekdayRule && typeof raw.nthWeekdayRule === 'object' && !Array.isArray(raw.nthWeekdayRule)) {
    const r = raw.nthWeekdayRule as Record<string, unknown>;
    const nth = Number(r.nth);
    const weekday = Number(r.weekday);
    if (VALID_NTH.has(nth) && Number.isInteger(weekday) && weekday >= 0 && weekday <= 6) {
      nthWeekdayRule = { nth: nth as 1 | 2 | 3 | 4 | -1, weekday };
    }
  }

  let checklist: Array<{ id: string; text: string }> | undefined;
  if (Array.isArray(raw.checklist)) {
    const cleaned = raw.checklist
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)))
      .map((entry, idx) => ({
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `step-${idx + 1}`,
        text: typeof entry.text === 'string' ? entry.text.trim() : '',
      }))
      .filter((entry) => entry.text.length > 0)
      .slice(0, 8);
    if (cleaned.length > 0) checklist = cleaned;
  }

  const next: Record<string, unknown> = {
    ...raw,
    recurrenceMode,
  };
  if (nthWeekdayRule) next.nthWeekdayRule = nthWeekdayRule;
  else delete next.nthWeekdayRule;

  if (checklist) next.checklist = checklist;
  else delete next.checklist;

  return next;
}

/**
 * Pure settings-level normalizer shared by Dexie v3 -> v4 upgrades and JSON v3 -> v4 imports.
 * Preserves valid blackoutWindows (where startDate <= endDate) and reminder settings.
 */
export function upgradeSettingsV3ToV4(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...raw };

  if (Array.isArray(raw.blackoutWindows)) {
    const cleaned = raw.blackoutWindows
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object' && !Array.isArray(entry)))
      .map((entry, idx) => {
        const startDate = typeof entry.startDate === 'string' ? entry.startDate.trim() : '';
        const endDate = typeof entry.endDate === 'string' ? entry.endDate.trim() : '';
        const label =
          typeof entry.label === 'string' && entry.label.trim()
            ? entry.label.trim()
            : 'Away';
        const id =
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim()
            : `blackout-${idx + 1}`;
        return { id, startDate, endDate, label };
      })
      .filter(
        (w) =>
          ISO_DATE_RE.test(w.startDate) &&
          ISO_DATE_RE.test(w.endDate) &&
          w.startDate <= w.endDate,
      );
    next.blackoutWindows = cleaned;
  }

  if (raw.reminders && typeof raw.reminders === 'object' && !Array.isArray(raw.reminders)) {
    const rem = raw.reminders as Record<string, unknown>;
    const time =
      typeof rem.time === 'string' && TIME_HHMM_RE.test(rem.time.trim())
        ? rem.time.trim()
        : '08:30';
    next.reminders = {
      enabled: Boolean(rem.enabled),
      time,
    };
  }

  return next;
}

function migrateV3ToV4(bundle: Record<string, unknown>): Record<string, unknown> {
  const upgradedTasks = Array.isArray(bundle.tasks)
    ? bundle.tasks.map((entry) =>
        entry && typeof entry === 'object' && !Array.isArray(entry)
          ? upgradeTaskRecordV3ToV4(entry as Record<string, unknown>)
          : entry,
      )
    : bundle.tasks;

  const upgradedSettings =
    bundle.settings && typeof bundle.settings === 'object' && !Array.isArray(bundle.settings)
      ? upgradeSettingsV3ToV4(bundle.settings as Record<string, unknown>)
      : bundle.settings;

  return {
    ...bundle,
    format: typeof bundle.format === 'string' ? bundle.format : BACKUP_FORMAT_ID,
    schemaVersion: 4,
    tasks: upgradedTasks,
    settings: upgradedSettings,
  };
}

type BundleMigrator = (bundle: Record<string, unknown>) => Record<string, unknown>;

/**
 * Ordered step-by-step schema migrators keyed by source version (v -> v + 1).
 * Add future migrations (e.g., `4: migrateV4ToV5`) here when bumping CURRENT_SCHEMA_VERSION.
 */
const BUNDLE_MIGRATORS: Record<number, BundleMigrator> = {
  1: migrateV1ToV2,
  2: migrateV2ToV3,
  3: migrateV3ToV4,
};

/**
 * Validates the backup's schemaVersion and sequentially migrates older JSON bundles
 * up to CURRENT_SCHEMA_VERSION. Rejects backups from newer app schemas so stale tabs
 * never silently drop fields.
 */
export function migrateExportBundle(raw: unknown): BundleMigrationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid JSON backup structure.');
  }

  const obj = raw as Record<string, unknown>;

  if (
    obj.format !== undefined &&
    typeof obj.format === 'string' &&
    obj.format !== BACKUP_FORMAT_ID
  ) {
    throw new Error(`Unsupported backup format "${obj.format}".`);
  }

  let version: number;
  if (obj.schemaVersion === undefined || obj.schemaVersion === null) {
    // Legacy v1 backups exported before schemaVersion was required
    version = 1;
  } else if (
    typeof obj.schemaVersion === 'number' &&
    Number.isInteger(obj.schemaVersion) &&
    obj.schemaVersion >= 1
  ) {
    version = obj.schemaVersion;
  } else {
    throw new Error('Backup has an invalid schemaVersion.');
  }

  if (version > CURRENT_SCHEMA_VERSION) {
    const appHint =
      typeof obj.appVersion === 'string' && obj.appVersion.trim()
        ? ` / app v${obj.appVersion.trim()}`
        : '';
    throw new Error(
      `This backup was created by a newer version of Recurring Schedule (schema v${version}${appHint}). Reload or update the app before importing.`,
    );
  }

  const fromVersion = version;
  let current: Record<string, unknown> = { ...obj };

  while (version < CURRENT_SCHEMA_VERSION) {
    const migrator = BUNDLE_MIGRATORS[version];
    if (!migrator) {
      throw new Error(
        `No migration path available from backup schema v${version} to v${CURRENT_SCHEMA_VERSION}.`,
      );
    }
    current = migrator(current);
    version += 1;
  }

  return {
    bundle: current,
    fromVersion,
    toVersion: CURRENT_SCHEMA_VERSION,
    migrated: fromVersion < CURRENT_SCHEMA_VERSION,
  };
}
