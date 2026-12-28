import { describe, expect, it } from 'vitest';
import {
  createSeedClasses,
  createSeedSettings,
  formatCadenceLabel,
} from '../../data/seedData';
import {
  generateInitialSchedule,
  rebalanceSchedule,
  validateMove,
} from '../../engine/scheduler';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../../types/schedule';
import { analyzeScheduleBottlenecks } from '../bottleneckAdvisor';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
} from '../cryptoBackup';
import { diffDays } from '../dates';
import {
  buildGoogleCalendarUrl,
  escapeIcsText,
  foldIcsLine,
  generateIcsCalendar,
  generateSingleEventIcs,
} from '../icsExport';
import { buildDailyDigestSummary } from '../reminders';
import { computeOverviewTrends } from '../scheduleInsights';
import {
  buildSanitizedRoutinePack,
  buildStateFromRoutinePack,
  decodeSharePackFromString,
  encodeSharePackToParam,
  encodeSharePackToUrl,
  mergeSanitizedRoutinePack,
} from '../sharePack';
import { mergeScheduleStates } from '../stateMerge';
import {
  decodeSyncCode,
  encodeQrMatrix,
  encodeSyncCode,
  renderQrCodeSvg,
  SYNC_PREFIX_COMPACT,
  SYNC_PREFIX_ENCRYPTED,
  SYNC_PREFIX_FULL,
} from '../syncCode';
import { computeTaskAttentionMap, getOverdueOccurrences } from '../taskAttention';
import {
  formatNthWeekdayRule,
  getNthWeekdayOfMonth,
  isDateInBlackout,
  matchesNthWeekdayRule,
} from '../weekdayRules';

const START = '2026-01-05'; // Monday

function makeTask(overrides: Partial<TaskDefinition> = {}): TaskDefinition {
  return {
    id: 'T1',
    classCode: '1',
    label: 'Sample Task',
    cadenceType: 'weekly',
    intervalDays: 7,
    effortWeight: 2,
    notes: 'Private note',
    startDate: START,
    isActive: true,
    skipPolicy: 'skip_cycle',
    createdAt: `${START}T00:00:00.000Z`,
    ...overrides,
  };
}

describe('Phase 4 features', () => {
  describe('Floating (completion-anchored) recurrence (#20)', () => {
    it('shifts future pending occurrences relative to completedAt for floating tasks only', () => {
      const settings: ScheduleSettings = {
        ...createSeedSettings(START),
        horizonDays: 90,
      };
      const floatingTask = makeTask({
        id: 'F1',
        label: 'Water Plants',
        cadenceType: 'weekly',
        intervalDays: 7,
        recurrenceMode: 'floating',
      });
      const fixedTask = makeTask({
        id: 'X1',
        label: 'Weekly Review',
        cadenceType: 'weekly',
        intervalDays: 7,
        recurrenceMode: 'fixed',
      });

      const initial = generateInitialSchedule([floatingTask, fixedTask], settings).occurrences;
      const fFirst = initial.find((o) => o.taskId === 'F1')!;
      const xFirst = initial.find((o) => o.taskId === 'X1')!;
      const delayedCompletedDate = '2026-01-09'; // completed 4 days after Jan 5 start

      const withCompleted: TaskOccurrence[] = initial.map((o) => {
        if (o.occurrenceId === fFirst.occurrenceId) {
          return {
            ...o,
            status: 'completed',
            completedAt: `${delayedCompletedDate}T14:00:00.000Z`,
          };
        }
        if (o.occurrenceId === xFirst.occurrenceId) {
          return {
            ...o,
            status: 'completed',
            completedAt: `${delayedCompletedDate}T14:00:00.000Z`,
          };
        }
        return o;
      });

      const rebalanced = rebalanceSchedule({
        tasks: [floatingTask, fixedTask],
        existingOccurrences: withCompleted,
        settings,
        effectiveFrom: '2026-01-10',
      }).occurrences;

      const nextFloating = rebalanced
        .filter((o) => o.taskId === 'F1' && o.status === 'pending')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
      const nextFixed = rebalanced
        .filter((o) => o.taskId === 'X1' && o.status === 'pending')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];

      // Floating task next occurrence shifts to >= 7 days after Jan 9 completion (Jan 16+)
      expect(diffDays(delayedCompletedDate, nextFloating.scheduledDate)).toBeGreaterThanOrEqual(7);
      // Fixed task remains anchored to its original week (not shifted to Jan 16+ from completedAt)
      expect(diffDays(delayedCompletedDate, nextFixed.scheduledDate)).toBeLessThan(5);
    });
  });

  describe('Quarterly/Semi-Annual/Annual cadences & Nth-weekday rules (#20)', () => {
    it('computes Nth weekdays of month accurately including Last weekday and Feb clamping', () => {
      // January 2026: 1st Saturday is Jan 3; Last Friday is Jan 30
      expect(getNthWeekdayOfMonth(2026, 1, 1, 6)).toBe('2026-01-03');
      expect(getNthWeekdayOfMonth(2026, 1, -1, 5)).toBe('2026-01-30');
      // February 2026 (non-leap): Last Friday is Feb 27; 4th Saturday is Feb 28
      expect(getNthWeekdayOfMonth(2026, 2, -1, 5)).toBe('2026-02-27');
      expect(getNthWeekdayOfMonth(2026, 2, 4, 6)).toBe('2026-02-28');

      expect(matchesNthWeekdayRule('2026-01-03', { nth: 1, weekday: 6 })).toBe(true);
      expect(matchesNthWeekdayRule('2026-01-10', { nth: 1, weekday: 6 })).toBe(false);
      expect(formatNthWeekdayRule({ nth: 1, weekday: 6 })).toBe('1st Sat of month');
      expect(formatNthWeekdayRule({ nth: -1, weekday: 5 })).toBe('Last Fri of month');

      expect(
        formatCadenceLabel('monthly', 30, { nth: 1, weekday: 6 }, 'floating'),
      ).toMatch(/1st Sat.*floating/i);
      expect(formatCadenceLabel('quarterly', 90)).toMatch(/Quarterly/i);
      expect(formatCadenceLabel('semi_annual', 180)).toMatch(/Semi-Annual/i);
      expect(formatCadenceLabel('annual', 365)).toMatch(/Annual/i);
    });

    it('schedules quarterly, semi-annual, annual, and monthly Nth-weekday tasks cleanly', () => {
      const settings: ScheduleSettings = {
        ...createSeedSettings('2026-01-01'),
        horizonDays: 365,
      };
      const tasks: TaskDefinition[] = [
        makeTask({
          id: 'Q1',
          label: 'HVAC Filter',
          cadenceType: 'quarterly',
          intervalDays: 90,
          startDate: '2026-01-01',
        }),
        makeTask({
          id: 'S1',
          label: 'Roof Gutter Check',
          cadenceType: 'semi_annual',
          intervalDays: 180,
          startDate: '2026-01-01',
        }),
        makeTask({
          id: 'A1',
          label: 'Annual Insurance Audit',
          cadenceType: 'annual',
          intervalDays: 365,
          startDate: '2026-01-01',
        }),
        makeTask({
          id: 'M1',
          label: 'Monthly Budget',
          cadenceType: 'monthly',
          intervalDays: 30,
          startDate: '2026-01-01',
          nthWeekdayRule: { nth: 1, weekday: 6 },
        }),
      ];

      const { occurrences } = generateInitialSchedule(tasks, settings);
      const qOccs = occurrences.filter((o) => o.taskId === 'Q1');
      const sOccs = occurrences.filter((o) => o.taskId === 'S1');
      const aOccs = occurrences.filter((o) => o.taskId === 'A1');
      const mOccs = occurrences.filter((o) => o.taskId === 'M1');

      expect(qOccs.length).toBeGreaterThanOrEqual(3);
      expect(qOccs.length).toBeLessThanOrEqual(5);
      expect(sOccs.length).toBeGreaterThanOrEqual(2);
      expect(sOccs.length).toBeLessThanOrEqual(3);
      expect(aOccs.length).toBe(1);
      expect(mOccs.length).toBeGreaterThanOrEqual(11);
      for (const occ of mOccs) {
        expect(matchesNthWeekdayRule(occ.scheduledDate, { nth: 1, weekday: 6 })).toBe(true);
      }
    });
  });

  describe('Vacation / Blackout Windows (#20)', () => {
    const blackouts = [
      { id: 'bw1', startDate: '2026-01-12', endDate: '2026-01-18', label: 'Ski Trip' },
    ];

    it('skips blackout dates in scheduler, blocks direct move, and excludes from missed streaks', () => {
      expect(isDateInBlackout('2026-01-15', blackouts)?.label).toBe('Ski Trip');
      expect(isDateInBlackout('2026-01-19', blackouts)).toBeUndefined();

      const settings: ScheduleSettings = {
        ...createSeedSettings(START),
        horizonDays: 60,
        blackoutWindows: blackouts,
      };
      const task = makeTask({
        id: 'B1',
        label: 'Laundry',
        cadenceType: 'weekly',
        intervalDays: 7,
      });

      const { occurrences } = generateInitialSchedule([task], settings);
      expect(
        occurrences.some((o) => Boolean(isDateInBlackout(o.scheduledDate, blackouts))),
      ).toBe(false);

      const moveCheck = validateMove(
        occurrences[0],
        '2026-01-14',
        [task],
        occurrences,
        settings,
      );
      expect(moveCheck.hardViolation).toBe(true);

      // Overdue & attention exclude blackout dates
      const syntheticOccs: TaskOccurrence[] = [
        {
          occurrenceId: 'o1',
          taskId: 'B1',
          scheduledDate: '2026-01-13', // inside blackout
          originalDate: '2026-01-13',
          status: 'pending',
          isPinned: false,
        },
        {
          occurrenceId: 'o2',
          taskId: 'B1',
          scheduledDate: '2026-01-14', // inside blackout
          originalDate: '2026-01-14',
          status: 'skipped',
          isPinned: false,
        },
        {
          occurrenceId: 'o3',
          taskId: 'B1',
          scheduledDate: '2026-01-20', // outside blackout
          originalDate: '2026-01-20',
          status: 'pending',
          isPinned: false,
        },
      ];
      const overdue = getOverdueOccurrences(syntheticOccs, '2026-01-25', blackouts);
      expect(overdue.map((o) => o.occurrenceId)).toEqual(['o3']);

      const attention = computeTaskAttentionMap(
        [task],
        syntheticOccs,
        '2026-01-25',
        blackouts,
      );
      expect(attention.get('B1')?.consecutiveMisses).toBe(1);
      expect(attention.get('B1')?.isAtRisk).toBe(false);
    });
  });

  describe('RFC 5545 .ics export & Daily Digest reminders (#18)', () => {
    it('escapes, folds long lines, filters ranges, handles VALARM, and builds Google Calendar links', () => {
      expect(escapeIcsText('Line 1, two; three\\four\nfive')).toBe(
        'Line 1\\, two\\; three\\\\four\\nfive',
      );
      const longLine = `DESCRIPTION:${'A'.repeat(120)}`;
      const folded = foldIcsLine(longLine);
      expect(folded).toContain('\r\n ');
      for (const segment of folded.split('\r\n')) {
        expect(segment.length).toBeLessThanOrEqual(75);
      }

      const classes: ClassMetadata[] = createSeedClasses();
      const task = makeTask({
        id: 'C1',
        label: 'Filter, Check; Clean',
        notes: 'Check airflow',
        checklist: [{ id: 's1', text: 'Turn off fan' }],
      });
      const occNear: TaskOccurrence = {
        occurrenceId: 'c1-near',
        taskId: 'C1',
        scheduledDate: '2026-01-10',
        originalDate: '2026-01-10',
        status: 'pending',
        isPinned: false,
      };
      const occFar: TaskOccurrence = {
        occurrenceId: 'c1-far',
        taskId: 'C1',
        scheduledDate: '2026-06-15',
        originalDate: '2026-06-15',
        status: 'pending',
        isPinned: false,
      };

      const ics30 = generateIcsCalendar({
        occurrences: [occNear, occFar],
        tasks: [task],
        classes,
        fromDate: '2026-01-01',
        rangeDays: 30,
        includeAlarm: true,
        alarmTime: '09:00',
      });
      expect(ics30).toContain('BEGIN:VCALENDAR\r\n');
      expect(ics30).toContain('BEGIN:VEVENT\r\n');
      expect(ics30).toContain('BEGIN:VALARM\r\n');
      expect(ics30).toContain('DTSTART;VALUE=DATE:20260110');
      expect(ics30).not.toContain('DTSTART;VALUE=DATE:20260615');

      const icsNoAlarm = generateIcsCalendar({
        occurrences: [occNear, occFar],
        tasks: [task],
        classes,
        fromDate: '2026-01-01',
        rangeDays: 365,
        includeAlarm: false,
      });
      expect(icsNoAlarm).not.toContain('BEGIN:VALARM');
      expect(icsNoAlarm).toContain('DTSTART;VALUE=DATE:20260615');

      const single = generateSingleEventIcs(occNear, task, classes[0], true, '08:00');
      expect(single).toContain('BEGIN:VALARM');
      expect(single).toContain('Filter\\, Check\\; Clean');

      const gcal = buildGoogleCalendarUrl(occNear, task, classes[0]);
      const parsed = new URL(gcal);
      expect(parsed.hostname).toBe('calendar.google.com');
      expect(parsed.searchParams.get('dates')).toBe('20260110/20260111');
      expect(parsed.searchParams.get('text')).toContain('Filter, Check; Clean');

      const digest = buildDailyDigestSummary('2026-01-10', [task], [occNear], 2);
      expect(digest.pendingCount).toBe(1);
      expect(digest.totalPoints).toBe(2);
      expect(digest.overdueCount).toBe(2);
      expect(digest.body).toContain('2 overdue');
    });
  });

  describe('Encrypted backups, state merge, sync codes & QR (#19)', () => {
    it('encrypts/decrypts with AES-256-GCM and rejects wrong passphrases', async () => {
      const secret = { hello: 'world', count: 42 };
      const envelope = await encryptJsonWithPassphrase(secret, 'correct horse');
      expect(envelope.cipher).toBe('AES-GCM-256');

      const decrypted = await decryptJsonWithPassphrase<typeof secret>(
        envelope,
        'correct horse',
      );
      expect(decrypted).toEqual(secret);

      await expect(
        decryptJsonWithPassphrase(envelope, 'wrong passphrase'),
      ).rejects.toThrow();
    });

    it('merges states preferring newer updatedAt and unioning checklist progress and blackouts', () => {
      const baseSettings = createSeedSettings(START);
      const tOld = makeTask({
        id: 'M1',
        label: 'Old Label',
        updatedAt: '2026-01-01T00:00:00.000Z',
      });
      const tNew = makeTask({
        id: 'M1',
        label: 'New Label',
        updatedAt: '2026-01-05T00:00:00.000Z',
      });
      const localState = {
        classes: [createSeedClasses()[0]],
        tasks: [tOld],
        occurrences: [
          {
            occurrenceId: 'occ-1',
            taskId: 'M1',
            scheduledDate: '2026-01-05',
            originalDate: '2026-01-05',
            status: 'pending' as const,
            isPinned: false,
            completedChecklistIds: ['s1'],
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
        settings: {
          ...baseSettings,
          blackoutWindows: [
            { id: 'b1', startDate: '2026-02-01', endDate: '2026-02-03', label: 'A' },
          ],
        },
      };
      const remoteState = {
        classes: [
          { classCode: '9', name: 'Remote Cat', colorHex: '#0F766E', description: '' },
        ],
        tasks: [tNew, makeTask({ id: 'M2', classCode: '9', label: 'Remote Task' })],
        occurrences: [
          {
            occurrenceId: 'occ-1',
            taskId: 'M1',
            scheduledDate: '2026-01-05',
            originalDate: '2026-01-05',
            status: 'completed' as const,
            isPinned: false,
            completedChecklistIds: ['s2'],
            updatedAt: '2026-01-06T00:00:00.000Z',
          },
        ],
        settings: {
          ...baseSettings,
          blackoutWindows: [
            { id: 'b2', startDate: '2026-03-01', endDate: '2026-03-04', label: 'B' },
          ],
        },
      };

      const merged = mergeScheduleStates(localState, remoteState);
      expect(merged.classes.map((c) => c.classCode)).toEqual(['1', '9']);
      expect(merged.tasks.find((t) => t.id === 'M1')?.label).toBe('New Label');
      expect(merged.tasks.some((t) => t.id === 'M2')).toBe(true);
      const occ = merged.occurrences.find((o) => o.occurrenceId === 'occ-1')!;
      expect(occ.status).toBe('completed');
      expect(occ.completedChecklistIds?.sort()).toEqual(['s1', 's2']);
      expect(merged.settings.blackoutWindows?.length).toBe(2);
    });

    it('round-trips compact, full, and encrypted sync codes and enforces QR size limit', async () => {
      const settings = { ...createSeedSettings(START), horizonDays: 30 };
      const task = makeTask({ id: 'Z1', label: 'Sync Test' });
      const occs = generateInitialSchedule([task], settings).occurrences;
      const appState = {
        classes: [createSeedClasses()[0]],
        tasks: [task],
        occurrences: occs,
        settings,
      };

      const compact = await encodeSyncCode(appState, { compact: true });
      expect(compact.startsWith(SYNC_PREFIX_COMPACT)).toBe(true);
      const decCompact = await decodeSyncCode(compact);
      expect(decCompact.isCompact).toBe(true);
      expect(decCompact.state.tasks[0].label).toBe('Sync Test');
      expect(decCompact.state.occurrences.length).toBeGreaterThan(0);

      const full = await encodeSyncCode(appState, { compact: false });
      expect(full.startsWith(SYNC_PREFIX_FULL)).toBe(true);
      const decFull = await decodeSyncCode(full);
      expect(decFull.isCompact).toBe(false);
      expect(decFull.state.occurrences.length).toBe(occs.length);

      const encrypted = await encodeSyncCode(appState, {
        compact: true,
        passphrase: 'sync-secret',
      });
      expect(encrypted.startsWith(SYNC_PREFIX_ENCRYPTED)).toBe(true);
      const decEnc = await decodeSyncCode(encrypted, 'sync-secret');
      expect(decEnc.isEncrypted).toBe(true);
      expect(decEnc.state.tasks[0].id).toBe('Z1');

      expect(encodeQrMatrix(compact)).not.toBeNull();
      expect(renderQrCodeSvg(compact)).toContain('<svg');
      expect(encodeQrMatrix('x'.repeat(1801))).toBeNull();
      expect(renderQrCodeSvg('x'.repeat(1801))).toBeNull();
    });
  });

  describe('Smart Bottleneck Advisor, Overview Trends & Shareable Routine Packs (#21)', () => {
    it('detects weekday bottlenecks and computes 6-month + 7-weekday trends', () => {
      const settings: ScheduleSettings = {
        ...createSeedSettings('2026-01-01'),
        dailyCapacityPoints: 3,
      };
      const task = makeTask({
        id: 'R1',
        label: 'Deep Clean',
        effortWeight: 4,
      });
      // Two skipped Mondays in the past + one completed
      const occurrences: TaskOccurrence[] = [
        {
          occurrenceId: 'r-1',
          taskId: 'R1',
          scheduledDate: '2026-01-05', // Monday
          originalDate: '2026-01-05',
          status: 'skipped',
          isPinned: false,
        },
        {
          occurrenceId: 'r-2',
          taskId: 'R1',
          scheduledDate: '2026-01-12', // Monday
          originalDate: '2026-01-12',
          status: 'skipped',
          isPinned: false,
        },
        {
          occurrenceId: 'r-3',
          taskId: 'R1',
          scheduledDate: '2026-01-19', // Monday
          originalDate: '2026-01-19',
          status: 'pending',
          isPinned: false,
        },
      ];

      const suggestions = analyzeScheduleBottlenecks({
        tasks: [task],
        occurrences,
        settings,
        todayIso: '2026-01-25',
      });
      const weekdayHint = suggestions.find((s) => s.type === 'exclude_weekday');
      expect(weekdayHint?.applyPatch?.taskId).toBe('R1');
      expect(weekdayHint?.applyPatch?.allowedWeekdays).not.toContain(1);
      expect(suggestions.some((s) => s.type === 'lower_effort')).toBe(true);
      expect(suggestions.some((s) => s.type === 'at_risk_streak')).toBe(true);

      const trends = computeOverviewTrends({
        tasks: [task],
        occurrences,
        settings,
        todayIso: '2026-01-25',
      });
      expect(trends.months).toHaveLength(6);
      expect(trends.weekdays).toHaveLength(7);
      expect(trends.months[trends.months.length - 1].skipped).toBe(2);
    });

    it('sanitizes share packs without personal history and supports URL/param/JSON round-trip & merge', () => {
      const settings: ScheduleSettings = {
        ...createSeedSettings(START),
        blackoutWindows: [
          { id: 'secret', startDate: '2026-07-01', endDate: '2026-07-14', label: 'Private Vacation' },
        ],
      };
      const classes: ClassMetadata[] = [
        { classCode: 'H', name: 'Home', colorHex: '#0F766E', description: '' },
        { classCode: 'U', name: 'Unused', colorHex: '#4F46E5', description: '' },
      ];
      const activeTask = makeTask({
        id: 'H1',
        classCode: 'H',
        label: 'Test Smoke Alarms',
        cadenceType: 'quarterly',
        intervalDays: 90,
        recurrenceMode: 'floating',
        checklist: [{ id: 's1', text: 'Press test button' }],
      });
      const inactiveTask = makeTask({
        id: 'U1',
        classCode: 'U',
        label: 'Archived Secret Task',
        isActive: false,
      });

      const pack = buildSanitizedRoutinePack({
        name: 'Home Safety Pack',
        description: 'Essential quarterly checks',
        classes,
        tasks: [activeTask, inactiveTask],
        settings,
      });

      const serialized = JSON.stringify(pack);
      expect(serialized).not.toContain('Private Vacation');
      expect(serialized).not.toContain('blackoutWindows');
      expect(serialized).not.toContain('occurrences');
      expect(serialized).not.toContain('Archived Secret Task');
      expect(pack.classes.map((c) => c.classCode)).toEqual(['H']);
      expect(pack.tasks).toHaveLength(1);

      const url = encodeSharePackToUrl(pack, 'https://example.com/app/');
      expect(url).toContain('#/import-pack?pack=');
      expect(decodeSharePackFromString(url).name).toBe('Home Safety Pack');
      expect(decodeSharePackFromString(encodeSharePackToParam(pack)).tasks[0].id).toBe('H1');
      expect(decodeSharePackFromString(serialized).tasks[0].recurrenceMode).toBe('floating');

      const merged = mergeSanitizedRoutinePack(
        [{ classCode: 'E', name: 'Existing', colorHex: '#2563EB', description: '' }],
        [makeTask({ id: 'E1', classCode: 'E', label: 'Keep Me' })],
        pack,
        START,
      );
      expect(merged.tasks.map((t) => t.id)).toContain('E1');
      expect(merged.addedTasks.map((t) => t.label)).toEqual(['Test Smoke Alarms']);

      const fresh = buildStateFromRoutinePack(pack, START);
      expect(fresh.classes.map((c) => c.classCode)).toEqual(['H']);
      expect(fresh.tasks).toHaveLength(1);
    });
  });
});
