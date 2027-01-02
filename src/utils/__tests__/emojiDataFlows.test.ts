import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  extractClassCode,
  generateClassCodeFromName,
  generateNextTaskCode,
  normalizeClassCode,
} from '../../data/seedData';
import {
  RecurringSchedulerDB,
  archiveOccurrencesBefore,
  createFullExportBundle,
  initializeOrLoadState,
  parseAndMigrateImportBundle,
  saveFullState,
  saveOccurrenceDelta,
  saveTaskAndDelta,
} from '../../db/database';
import { upgradeTaskRecordV2ToV3 } from '../../db/migrations';
import { generateInitialSchedule } from '../../engine/scheduler';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../../types/schedule';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
} from '../cryptoBackup';
import {
  buildGoogleCalendarUrl,
  foldIcsLine,
  generateIcsCalendar,
  generateSingleEventIcs,
} from '../icsExport';
import { parseRouteHash, serializeRouteHash } from '../mobileRoute';
import { buildDailyDigestSummary } from '../reminders';
import {
  buildSanitizedRoutinePack,
  decodeSharePackFromString,
  encodeSharePackToUrl,
  mergeSanitizedRoutinePack,
} from '../sharePack';
import { mergeScheduleStates } from '../stateMerge';
import { decodeSyncCode, encodeQrMatrix, encodeSyncCode } from '../syncCode';
import {
  graphemeLength,
  isValidTaskCode,
  normalizeCompareKey,
  normalizeTaskCode,
  safeFilenamePart,
  sanitizeDisplayText,
  segmentGraphemes,
  sliceGraphemes,
} from '../textSafety';

const COMPLEX_EMOJI_SAMPLE = '🧹 Clean 🏠 👨‍👩‍👧‍👦 🇮🇳 👍🏽 ☀️ 🏃‍♀️';
const LONE_HIGH_SURROGATE = '\uD83D';
const LONE_LOW_SURROGATE = '\uDC00';

function hasLoneSurrogate(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) return true;
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

describe('Emoji, Unicode & Primary-Key Safety Across All Data Flows', () => {
  it('handles grapheme clusters, NFC normalization, and lone surrogates cleanly', () => {
    expect(sanitizeDisplayText(`  ${COMPLEX_EMOJI_SAMPLE}${LONE_HIGH_SURROGATE}ok${LONE_LOW_SURROGATE}  `)).toBe(
      `${COMPLEX_EMOJI_SAMPLE}ok`,
    );
    expect(hasLoneSurrogate(sanitizeDisplayText(`${LONE_HIGH_SURROGATE}bad`))).toBe(false);

    // NFD vs NFC compare key equivalence
    expect(normalizeCompareKey('Cafe\u0301 🏠')).toBe(normalizeCompareKey('Caf\u00E9 🏠'));
    expect(normalizeCompareKey('🏃‍♀️ Run')).toBe('🏃‍♀️ run');

    // Grapheme-aware length & slicing keep multi-codepoint emojis intact
    expect(graphemeLength('👨‍👩‍👧‍👦')).toBe(1);
    expect(graphemeLength('🇮🇳')).toBe(1);
    expect(graphemeLength('👍🏽')).toBe(1);
    expect(graphemeLength('☀️')).toBe(1);
    expect(segmentGraphemes('👨‍👩‍👧‍👦🇮🇳👍🏽')).toEqual(['👨‍👩‍👧‍👦', '🇮🇳', '👍🏽']);
    expect(sliceGraphemes('👨‍👩‍👧‍👦🇮🇳👍🏽', 2)).toBe('👨‍👩‍👧‍👦🇮🇳');
    expect(hasLoneSurrogate(sliceGraphemes('🧹1A', 1))).toBe(false);
  });

  it('keeps primary/unique keys ASCII-safe and never produces lone surrogates', () => {
    expect(isValidTaskCode('H1')).toBe(true);
    expect(isValidTaskCode('HOME_2-A')).toBe(true);
    expect(isValidTaskCode('🧹1')).toBe(false);
    expect(isValidTaskCode('A__B')).toBe(false);
    expect(isValidTaskCode('A B')).toBe(false);
    expect(isValidTaskCode('A/B')).toBe(false);

    expect(normalizeTaskCode('🧹__1', 'H1')).toBe('1');
    expect(normalizeTaskCode('👨‍👩‍👧‍👦', 'CAT1')).toBe('CAT1');
    expect(normalizeTaskCode('my task__2', 'T1')).toBe('MY_TASK_2');
    expect(normalizeClassCode('🏠__HOME', 'CAT')).toBe('HOME');

    // Emoji-prefixed strings never return a lone high surrogate from extractClassCode or migrations
    expect(extractClassCode('🧹1')).toBe('1');
    expect(extractClassCode('👨‍👩‍👧‍👦')).toBe('1');
    expect(hasLoneSurrogate(extractClassCode('🧹'))).toBe(false);
    expect(upgradeTaskRecordV2ToV3({ id: '🧹2A' }).classCode).toBe('2');

    // Emoji-only category names produce distinct ASCII unique keys
    const existing = new Set<string>();
    const code1 = generateClassCodeFromName('🏠🌿', existing);
    existing.add(code1);
    const code2 = generateClassCodeFromName('👨‍👩‍👧‍👦', existing);
    expect(code1).toBe('CAT');
    expect(code2).toBe('CAT2');
    expect(safeFilenamePart('🧹🏠', 'task')).toBe('task');
    expect(safeFilenamePart('H1/test 🧹', 'task')).toBe('h1-test');
  });

  it('round-trips complex emojis through Dexie IndexedDB (save, load, delta, archive)', async () => {
    const db = new RecurringSchedulerDB(`emoji_test_${Date.now()}`);
    const classes: ClassMetadata[] = [
      {
        classCode: generateClassCodeFromName('🏠🌿', []),
        name: '🏠 Home & 🌿 Garden',
        colorHex: '#2F6F5E',
        description: 'Upkeep with 👨‍👩‍👧‍👦 family & ☀️ sun',
      },
    ];
    const start = '2026-12-01';
    const settings: ScheduleSettings = {
      horizonStartDate: start,
      horizonDays: 60,
      weekStartsOn: 1,
      dailyCapacityPoints: 3,
      weeklyCapacityPoints: 15,
      blackoutWindows: [
        {
          id: 'bw-1',
          startDate: '2026-12-24',
          endDate: '2026-12-26',
          label: '🎄 Holiday Trip 🇮🇳',
        },
      ],
    };
    const taskId = generateNextTaskCode([], classes[0].classCode);
    const tasks: TaskDefinition[] = [
      {
        id: taskId,
        classCode: classes[0].classCode,
        label: COMPLEX_EMOJI_SAMPLE,
        notes: 'Line 1 ☀️\nLine 2 👍🏽',
        cadenceType: 'weekly',
        intervalDays: 7,
        effortWeight: 2,
        skipPolicy: 'skip_cycle',
        checklist: [
          { id: 's1', text: '🧽 Wipe counters' },
          { id: 's2', text: '🇮🇳 Check mail' },
        ],
        startDate: start,
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const initial = generateInitialSchedule(tasks, settings).occurrences;
    initial[0] = {
      ...initial[0],
      status: 'completed',
      completedAt: '2026-12-01T12:00:00.000Z',
      note: 'Finished fast! 🏃‍♀️👍🏽',
      completedChecklistIds: ['s1'],
    };

    await saveFullState({ classes, tasks, occurrences: initial, settings }, db);
    const loaded = await initializeOrLoadState(db);
    expect(loaded).not.toBeNull();
    expect(loaded.classes[0].name).toBe('🏠 Home & 🌿 Garden');
    expect(loaded.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);
    expect(loaded.tasks[0].checklist?.[0].text).toBe('🧽 Wipe counters');
    expect(loaded.occurrences[0].note).toBe('Finished fast! 🏃‍♀️👍🏽');
    expect(loaded.settings.blackoutWindows?.[0].label).toBe('🎄 Holiday Trip 🇮🇳');

    // Delta update with emojis
    const updatedTask = { ...tasks[0], label: `${COMPLEX_EMOJI_SAMPLE} ✨` };
    await saveTaskAndDelta(updatedTask, classes, initial, initial, db);
    const updatedOccs = initial.map((o, idx) =>
      idx === 0 ? { ...o, note: 'Updated note 📝👨‍👩‍👧‍👦' } : o,
    );
    await saveOccurrenceDelta(initial, updatedOccs, undefined, db);
    const archived = await archiveOccurrencesBefore('2026-12-05', db);
    expect(archived).toBeGreaterThanOrEqual(1);
    const afterDelta = await initializeOrLoadState(db);
    expect(afterDelta.tasks[0].label).toBe(`${COMPLEX_EMOJI_SAMPLE} ✨`);
    const archivedRows = await db.archivedOccurrences.toArray();
    expect(archivedRows.some((r) => r.note === 'Updated note 📝👨‍👩‍👧‍👦')).toBe(true);
    await db.delete();
  });

  it('remaps invalid legacy emoji task IDs cleanly on JSON import while keeping occurrence links intact', async () => {
    const start = '2026-12-01';
    const legacyBundle = {
      format: 'recurring-scheduler-backup',
      schemaVersion: 4,
      exportedAt: '2026-12-01T00:00:00.000Z',
      settings: {
        horizonStartDate: start,
        horizonDays: 30,
        weekStartsOn: 1,
        dailyCapacityPoints: 3,
        weeklyCapacityPoints: 15,
        blackoutWindows: [
          {
            id: 'bw-1',
            startDate: '2026-12-10',
            endDate: '2026-12-12',
            label: `🏖️ Trip${LONE_HIGH_SURROGATE}`,
          },
        ],
      },
      classes: [
        {
          classCode: 'HOME',
          name: '🏠 Home',
          colorHex: '#2F6F5E',
          description: 'Care\u0301 🌿',
        },
      ],
      tasks: [
        {
          id: '🧹__1',
          classCode: 'HOME',
          label: COMPLEX_EMOJI_SAMPLE,
          notes: `Notes ${LONE_LOW_SURROGATE}ok\nSecond ☀️`,
          cadenceType: 'weekly',
          intervalDays: 7,
          effortWeight: 1,
          skipPolicy: 'skip_cycle',
          checklist: [{ id: 'c1', text: '👍🏽 Step 1' }],
          startDate: start,
          isActive: true,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      occurrences: [
        {
          occurrenceId: '🧹__1__2026-12-01__1',
          taskId: '🧹__1',
          scheduledDate: '2026-12-01',
          originalDate: '2026-12-01',
          status: 'pending',
          isPinned: false,
          note: 'Occ note 🇮🇳',
        },
      ],
    };

    const { state } = parseAndMigrateImportBundle(JSON.parse(JSON.stringify(legacyBundle)));
    expect(isValidTaskCode(state.tasks[0].id)).toBe(true);
    expect(state.tasks[0].id).toBe('1');
    expect(state.occurrences[0].taskId).toBe(state.tasks[0].id);
    expect(state.occurrences[0].occurrenceId).toBe('1__2026-12-01__1');
    expect(state.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);
    expect(state.tasks[0].notes).toBe('Notes ok\nSecond ☀️');
    expect(hasLoneSurrogate(state.tasks[0].notes)).toBe(false);
    expect(state.settings.blackoutWindows?.[0].label).toBe('🏖️ Trip');
    expect(state.classes[0].description).toBe('Car\u00E9 🌿');

    // Full export -> parse round-trip preserves valid emoji fields
    const exported = await createFullExportBundle(state);
    const reimported = parseAndMigrateImportBundle(JSON.parse(JSON.stringify(exported))).state;
    expect(reimported.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);
    expect(reimported.occurrences[0].note).toBe('Occ note 🇮🇳');
  });

  it('round-trips emojis through sync codes, QR matrices, encrypted backups, share packs, and state merge', async () => {
    const start = '2026-12-01';
    const settings: ScheduleSettings = {
      horizonStartDate: start,
      horizonDays: 30,
      weekStartsOn: 1,
      dailyCapacityPoints: 3,
      weeklyCapacityPoints: 15,
    };
    const classes: ClassMetadata[] = [
      {
        classCode: 'CAT',
        name: '🏠 Home',
        colorHex: '#2F6F5E',
        description: 'Emoji pack 🌿',
      },
    ];
    const tasks: TaskDefinition[] = [
      {
        id: 'CA1',
        classCode: 'CAT',
        label: COMPLEX_EMOJI_SAMPLE,
        notes: 'Notes with 👍🏽',
        cadenceType: 'weekly',
        intervalDays: 7,
        effortWeight: 1,
        skipPolicy: 'skip_cycle',
        checklist: [{ id: 's1', text: '☀️ Done' }],
        startDate: start,
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];
    const occurrences: TaskOccurrence[] = generateInitialSchedule(tasks, settings).occurrences;
    occurrences[0] = { ...occurrences[0], note: 'Logged 🏃‍♀️' };
    const state = { classes, tasks, occurrences, settings };

    // Sync codes (compact, full, encrypted) + QR
    const compactCode = await encodeSyncCode(state, { compact: true });
    expect(compactCode.startsWith('RS4Q.')).toBe(true);
    expect(encodeQrMatrix(compactCode)).not.toBeNull();
    const decodedCompact = await decodeSyncCode(compactCode);
    expect(decodedCompact.state.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);

    const fullCode = await encodeSyncCode(state, { compact: false });
    expect(fullCode.startsWith('RS4F.')).toBe(true);
    const decodedFull = await decodeSyncCode(fullCode);
    expect(decodedFull.state.occurrences[0].note).toBe('Logged 🏃‍♀️');

    // Passphrase length checked by grapheme count: 2 emojis rejected, 4 emojis accepted
    await expect(encryptJsonWithPassphrase(state, '🔐🏠')).rejects.toThrow(
      /at least 4 characters/i,
    );
    const emojiPassphrase = '🔐🏠🌿✨';
    const encEnvelope = await encryptJsonWithPassphrase(state, emojiPassphrase);
    const decrypted = await decryptJsonWithPassphrase<typeof state>(
      encEnvelope,
      emojiPassphrase,
    );
    expect(decrypted.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);

    const encSync = await encodeSyncCode(state, {
      compact: true,
      passphrase: emojiPassphrase,
    });
    expect(encSync.startsWith('RS4E.')).toBe(true);
    const decodedEnc = await decodeSyncCode(encSync, emojiPassphrase);
    expect(decodedEnc.state.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);

    // Share Pack URL & JSON merge with NFC dedup
    const pack = buildSanitizedRoutinePack({
      name: '🏠 Family Pack 👨‍👩‍👧‍👦',
      description: 'Shared 🇮🇳 pack',
      classes,
      tasks,
      settings,
    });
    const shareUrl = encodeSharePackToUrl(pack, 'https://example.com/');
    const decodedPack = decodeSharePackFromString(shareUrl);
    expect(decodedPack.name).toBe('🏠 Family Pack 👨‍👩‍👧‍👦');
    expect(decodedPack.tasks[0].label).toBe(COMPLEX_EMOJI_SAMPLE);

    const merged = mergeSanitizedRoutinePack(classes, tasks, decodedPack, start);
    expect(merged.addedTasks).toHaveLength(0);

    // State merge preserves emoji blackout dedup across NFC/NFD
    const mergedState = mergeScheduleStates(
      {
        ...state,
        settings: {
          ...settings,
          blackoutWindows: [
            { id: 'b1', startDate: '2026-12-20', endDate: '2026-12-22', label: 'Cafe\u0301 🏠' },
          ],
        },
      },
      {
        ...state,
        settings: {
          ...settings,
          blackoutWindows: [
            { id: 'b2', startDate: '2026-12-20', endDate: '2026-12-22', label: 'Caf\u00E9 🏠' },
          ],
        },
      },
    );
    expect(mergedState.settings.blackoutWindows).toHaveLength(1);
  });

  it('never splits multi-codepoint emoji grapheme clusters in RFC 5545 ICS folding, URLs, reminders, or routes', () => {
    const repeated = `SUMMARY:${'👨‍👩‍👧‍👦🇮🇳👍🏽☀️🏃‍♀️'.repeat(8)}`;
    const folded = foldIcsLine(repeated);
    const encoder = new TextEncoder();

    for (const line of folded.split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
      expect(hasLoneSurrogate(line)).toBe(false);
    }
    const unfolded = folded.replace(/\r\n /g, '');
    expect(unfolded).toBe(repeated);

    const classes: ClassMetadata[] = [
      { classCode: 'H', name: '🏠 Home', colorHex: '#2F6F5E', description: '' },
    ];
    const task: TaskDefinition = {
      id: 'H1',
      classCode: 'H',
      label: COMPLEX_EMOJI_SAMPLE,
      notes: 'Note 👨‍👩‍👧‍👦 with 🇮🇳 flag and 👍🏽 skin tone and ☀️ sun!',
      cadenceType: 'weekly',
      intervalDays: 7,
      effortWeight: 2,
      skipPolicy: 'skip_cycle',
      checklist: [{ id: 's1', text: '🧹 Sweep 🏃‍♀️' }],
      startDate: '2026-12-01',
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const occ: TaskOccurrence = {
      occurrenceId: 'H1__2026-12-01__1',
      taskId: 'H1',
      scheduledDate: '2026-12-01',
      originalDate: '2026-12-01',
      status: 'pending',
      isPinned: false,
      note: 'Bring ☀️ gloves 👍🏽',
    };

    const ics = generateIcsCalendar({
      occurrences: [occ],
      tasks: [task],
      classes,
      fromDate: '2026-12-01',
      rangeDays: 30,
      includeAlarm: true,
    });
    expect(hasLoneSurrogate(ics)).toBe(false);
    const icsUnfolded = ics.replace(/\r\n /g, '');
    expect(icsUnfolded).toContain('👨‍👩‍👧‍👦');
    expect(icsUnfolded).toContain('🇮🇳');
    expect(icsUnfolded).toContain('👍🏽');
    expect(icsUnfolded).toContain('☀️');
    expect(icsUnfolded).toContain('🏃‍♀️');

    const single = generateSingleEventIcs(occ, task, classes[0]);
    expect(single.replace(/\r\n /g, '')).toContain('👨‍👩‍👧‍👦');

    const gcalUrl = buildGoogleCalendarUrl(occ, task, classes[0]);
    expect(decodeURIComponent(gcalUrl.replace(/\+/g, ' '))).toContain('👨‍👩‍👧‍👦');

    const digest = buildDailyDigestSummary('2026-12-01', [task], [occ], 0);
    expect(digest.body).toBe('1 task scheduled today (2 pts)');

    const routeHash = serializeRouteHash({
      kind: 'task',
      taskId: task.id,
      occurrenceId: occ.occurrenceId,
    });
    expect(parseRouteHash(routeHash)).toEqual({
      kind: 'task',
      taskId: task.id,
      occurrenceId: occ.occurrenceId,
    });
  });
});
