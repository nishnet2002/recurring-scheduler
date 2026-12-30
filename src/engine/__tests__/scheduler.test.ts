import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
} from '../../data/seedData';
import {
  RecurringSchedulerDB,
  getOnboardingCompleted,
  initializeOrLoadState,
  saveFullState,
  setOnboardingCompleted,
} from '../../db/database';
import type { TaskDefinition } from '../../types/schedule';
import { addDays, diffDays } from '../../utils/dates';
import {
  computeScheduleMetrics,
  generateInitialSchedule,
  rebalanceSchedule,
  validateMove,
} from '../scheduler';

const START_DATE = '2026-12-10';

describe('Recurring Scheduler Engine', () => {
  it('generates 1-year schedule for all 15 seed tasks with zero 4-week overlaps or <28-day duplicates', () => {
    const tasks = createSeedTasks(START_DATE);
    const settings = createSeedSettings(START_DATE);

    expect(tasks).toHaveLength(15);

    const t0 = performance.now();
    const { occurrences, summary } = generateInitialSchedule(tasks, settings);
    const elapsed = performance.now() - t0;

    expect(elapsed).toBeLessThan(100);
    expect(summary.fourWeekOverlaps).toBe(0);
    expect(summary.cooldownViolations).toBe(0);

    const metrics = computeScheduleMetrics(occurrences, tasks);
    expect(metrics.fourWeekOverlaps).toBe(0);
    expect(metrics.cooldownViolations).toBe(0);
    expect(metrics.fourWeekWithAnyOverlap).toBe(0);
    expect(metrics.peakDailyTasks).toBeLessThanOrEqual(3);

    // Every 4-week task has ~13 occurrences over 365 days, each >= 28 days apart
    const fourWeekTasks = tasks.filter((t) => t.cadenceType === 'every_4_weeks');
    for (const fw of fourWeekTasks) {
      const dates = occurrences
        .filter((o) => o.taskId === fw.id)
        .map((o) => o.scheduledDate)
        .sort();
      expect(dates.length).toBeGreaterThanOrEqual(12);
      for (let i = 1; i < dates.length; i++) {
        expect(diffDays(dates[i - 1], dates[i])).toBeGreaterThanOrEqual(28);
      }
    }

    // 2A occurs every 2 days (~183 times)
    const twoA = occurrences.filter((o) => o.taskId === '2A');
    expect(twoA.length).toBe(183);
  });

  it('dynamically rebalances future tasks when a new biweekly task is added while preserving earlier dates', () => {
    const tasks = createSeedTasks(START_DATE);
    const settings = createSeedSettings(START_DATE);
    const initial = generateInitialSchedule(tasks, settings);

    const effectiveStart = addDays(START_DATE, 14);
    const beforeSnapshot = initial.occurrences
      .filter((o) => o.scheduledDate < effectiveStart)
      .map((o) => `${o.taskId}@${o.scheduledDate}`);

    const newTask: TaskDefinition = {
      id: '1F1',
      classCode: '1',
      label: 'Biweekly System Audit',
      notes: '',
      cadenceType: 'biweekly',
      intervalDays: 14,
      effortWeight: 2,
      skipPolicy: 'skip_cycle',
      startDate: effectiveStart,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    const updatedTasks = [...tasks, newTask];
    const rebalanced = rebalanceSchedule({
      tasks: updatedTasks,
      existingOccurrences: initial.occurrences,
      settings,
      effectiveFrom: effectiveStart,
    });

    // Dates before effectiveStart must be 100% untouched
    const afterBeforeSnapshot = rebalanced.occurrences
      .filter((o) => o.scheduledDate < effectiveStart)
      .map((o) => `${o.taskId}@${o.scheduledDate}`);
    expect(afterBeforeSnapshot).toEqual(beforeSnapshot);

    // New biweekly task has ~25 occurrences from effectiveStart onward
    const newOccs = rebalanced.occurrences.filter((o) => o.taskId === '1F1');
    expect(newOccs.length).toBeGreaterThanOrEqual(24);
    expect(newOccs[0].scheduledDate >= effectiveStart).toBe(true);

    // Still zero 4-week overlaps or cooldown breaches
    expect(rebalanced.summary.fourWeekOverlaps).toBe(0);
    expect(rebalanced.summary.cooldownViolations).toBe(0);
  });

  it('supports skip-triggered rebalancing for both skip_cycle and reschedule_soonest policies', () => {
    const tasks = createSeedTasks(START_DATE);
    const settings = createSeedSettings(START_DATE);
    const initial = generateInitialSchedule(tasks, settings);

    const first1A1 = initial.occurrences.find((o) => o.taskId === '1A1')!;
    expect(first1A1).toBeTruthy();

    // Case A: reschedule_soonest
    const markedSkip = initial.occurrences.map((o) =>
      o.occurrenceId === first1A1.occurrenceId
        ? { ...o, status: 'skipped' as const, skippedAt: new Date().toISOString() }
        : o,
    );
    const recovered = rebalanceSchedule({
      tasks,
      existingOccurrences: markedSkip,
      settings,
      effectiveFrom: addDays(first1A1.scheduledDate, 1),
      forceRecoveryTaskId: '1A1',
    });

    const nextPending1A1 = recovered.occurrences.find(
      (o) =>
        o.taskId === '1A1' &&
        o.status === 'pending' &&
        o.scheduledDate > first1A1.scheduledDate,
    )!;
    expect(nextPending1A1).toBeTruthy();
    expect(diffDays(first1A1.scheduledDate, nextPending1A1.scheduledDate)).toBeLessThan(28);
    expect(recovered.summary.fourWeekOverlaps).toBe(0);

    // Case B: skip_cycle
    const skippedCycle = rebalanceSchedule({
      tasks,
      existingOccurrences: markedSkip,
      settings,
      effectiveFrom: addDays(first1A1.scheduledDate, 1),
    });
    const nextCycle1A1 = skippedCycle.occurrences.find(
      (o) =>
        o.taskId === '1A1' &&
        o.status === 'pending' &&
        o.scheduledDate > first1A1.scheduledDate,
    )!;
    expect(diffDays(first1A1.scheduledDate, nextCycle1A1.scheduledDate)).toBeGreaterThanOrEqual(28);
    expect(skippedCycle.summary.fourWeekOverlaps).toBe(0);
  });

  it('detects 4-week cooldown violations and overlaps during manual move validation', () => {
    const tasks = createSeedTasks(START_DATE);
    const settings = createSeedSettings(START_DATE);
    const initial = generateInitialSchedule(tasks, settings);

    const occ1A1List = initial.occurrences.filter((o) => o.taskId === '1A1');
    const second1A1 = occ1A1List[1];
    const first1B1 = initial.occurrences.find((o) => o.taskId === '1B1')!;

    // Moving second 1A1 within <28 days of first 1A1 triggers hard cooldown error
    const tooCloseDate = addDays(occ1A1List[0].scheduledDate, 10);
    const cooldownCheck = validateMove(
      second1A1,
      tooCloseDate,
      tasks,
      initial.occurrences,
      settings,
    );
    expect(cooldownCheck.hardViolation).toBe(true);
    expect(cooldownCheck.severity).toBe('error');

    // Moving a 4-week task onto another 4-week task's day triggers hard overlap error
    const overlapCheck = validateMove(
      second1A1,
      first1B1.scheduledDate,
      tasks,
      initial.occurrences,
      settings,
    );
    expect(overlapCheck.hardViolation).toBe(true);
    expect(overlapCheck.reasons.some((r) => r.includes('4-week overlap'))).toBe(true);

    // Moving strictly before todayIso triggers past-date hardViolation warning
    const todayIso = addDays(START_DATE, 5);
    const pastTarget = addDays(todayIso, -2);
    const pastCheck = validateMove(
      second1A1,
      pastTarget,
      tasks,
      initial.occurrences,
      settings,
      todayIso,
    );
    expect(pastCheck.hardViolation).toBe(true);
    expect(pastCheck.severity).toBe('error');
    expect(pastCheck.isPastDate).toBe(true);
    expect(pastCheck.reasons.some((r) => r.includes('Past date'))).toBe(true);

    // Moving onto todayIso itself is allowed (no past-date flag)
    const todayCheck = validateMove(
      second1A1,
      todayIso,
      tasks,
      initial.occurrences,
      settings,
      todayIso,
    );
    expect(todayCheck.isPastDate).toBeUndefined();
  });

  it('persists accomplished tasks and custom labels in Chrome IndexedDB', async () => {
    const testDb = new RecurringSchedulerDB('test_scheduler_db_' + Date.now());
    const state = await initializeOrLoadState(testDb);
    expect(state.tasks).toHaveLength(15);
    expect(state.classes).toEqual(createSeedClasses());

    // Mark first task completed & rename label
    const updatedTasks = state.tasks.map((t) =>
      t.id === '1A1' ? { ...t, label: 'HVAC Filter Inspection' } : t,
    );
    const updatedOccs = state.occurrences.map((o, idx) =>
      idx === 0
        ? { ...o, status: 'completed' as const, completedAt: '2026-12-10T12:00:00.000Z' }
        : o,
    );

    await saveFullState(
      { ...state, tasks: updatedTasks, occurrences: updatedOccs },
      testDb,
    );

    const reloaded = await initializeOrLoadState(testDb);
    expect(reloaded.tasks.find((t) => t.id === '1A1')?.label).toBe(
      'HVAC Filter Inspection',
    );
    expect(reloaded.occurrences[0].status).toBe('completed');
    expect(reloaded.occurrences[0].completedAt).toBe('2026-12-10T12:00:00.000Z');
  });

  it('persists onboarding completion state and preserves an intentionally empty clean-slate workspace', async () => {
    const testDb = new RecurringSchedulerDB('test_onboarding_db_' + Date.now());
    expect(await getOnboardingCompleted(testDb)).toBe(false);

    const initial = await initializeOrLoadState(testDb);
    expect(initial.tasks).toHaveLength(15);

    await setOnboardingCompleted(true, testDb);
    expect(await getOnboardingCompleted(testDb)).toBe(true);

    // User chooses "Start with a clean slate"
    await saveFullState(
      { classes: initial.classes, tasks: [], occurrences: [], settings: initial.settings },
      testDb,
    );

    const reloaded = await initializeOrLoadState(testDb);
    expect(reloaded.tasks).toHaveLength(0);
    expect(reloaded.occurrences).toHaveLength(0);
    expect(await getOnboardingCompleted(testDb)).toBe(true);
  });
});
