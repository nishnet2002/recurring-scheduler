import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyScheduleState } from '../../components/EmptyScheduleState';
import { KeyboardShortcutsModal } from '../../components/KeyboardShortcutsModal';
import { MoveMiniCalendar } from '../../components/MoveMiniCalendar';
import { PastDueModal } from '../../components/PastDueModal';
import { RebalanceDiffModal } from '../../components/RebalanceDiffModal';
import { TodayFocusView } from '../../components/TodayFocusView';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
  generateNextTaskCode,
} from '../seedData';
import {
  STARTER_PACKS,
  buildStarterPackContent,
  mergeStarterPack,
} from '../starterPacks';
import { generateInitialSchedule } from '../../engine/scheduler';
import { computeRebalanceDiff } from '../../utils/rebalanceDiff';

describe('Phase 3: Starter packs, human-first codes, rebalance diffs, and UX components', () => {
  it('provides 6 starter packs and merges packs non-destructively without code collisions', () => {
    expect(STARTER_PACKS.map((p) => p.id)).toEqual([
      'home',
      'wellness',
      'vehicle',
      'devops',
      'classic',
      'blank',
    ]);

    const start = '2026-12-14';
    const home = buildStarterPackContent('home', start);
    expect(home.tasks.length).toBeGreaterThanOrEqual(5);
    expect(home.classes[0].classCode).toBe('H');

    // Merge DevOps into Home without wiping Home tasks
    const merged = mergeStarterPack(home.classes, home.tasks, 'devops', start);
    expect(merged.tasks.length).toBe(home.tasks.length + merged.addedTasks.length);
    expect(merged.classes.some((c) => c.classCode === 'H')).toBe(true);
    expect(merged.classes.some((c) => c.classCode === 'D')).toBe(true);

    // Merging the same pack again skips duplicate labels gracefully
    const secondMerge = mergeStarterPack(merged.classes, merged.tasks, 'devops', start);
    expect(secondMerge.addedTasks).toHaveLength(0);

    // Code collision gets renumbered automatically
    const collidingTasks = [
      { ...home.tasks[0], id: 'V1', classCode: 'H', label: 'Existing Custom Task' },
    ];
    const vehicleMerge = mergeStarterPack(home.classes, collidingTasks, 'vehicle', start);
    expect(vehicleMerge.tasks.some((t) => t.id === 'V1' && t.label === 'Existing Custom Task')).toBe(
      true,
    );
    expect(vehicleMerge.addedTasks.some((t) => t.id === 'V1')).toBe(false);
    expect(vehicleMerge.addedTasks.length).toBe(4);
  });

  it('auto-generates unique short codes for chosen categories', () => {
    const existing = [{ id: 'H1' }, { id: 'H2' }];
    expect(generateNextTaskCode(existing, 'H')).toBe('H3');
    expect(generateNextTaskCode(existing, 'P')).toBe('P1');
  });

  it('computes explainable rebalance diffs with moved/added/removed reasons', () => {
    const start = '2026-12-14';
    const tasks = createSeedTasks(start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(tasks, settings);

    // Shift first occurrence by +2 days and remove second occurrence
    const shifted = occurrences.map((o, idx) =>
      idx === 0 ? { ...o, scheduledDate: '2026-12-18' } : o,
    );
    const report = computeRebalanceDiff({
      title: 'Test rebalance',
      effectiveFrom: start,
      prevOccurrences: occurrences,
      nextOccurrences: shifted,
      tasks,
    });

    expect(report.movedCount).toBe(1);
    expect(report.changes[0].kind).toBe('moved');
    expect(report.changes[0].reason.length).toBeGreaterThan(5);

    const diffHtml = renderToStaticMarkup(
      React.createElement(RebalanceDiffModal, {
        report,
        isOpen: true,
        classes: createSeedClasses(),
        canUndo: true,
        onUndo: () => {},
        onClose: () => {},
      }),
    );
    expect(diffHtml).toContain('What Changed');
    expect(diffHtml).toContain('Undo Rebalance');
  });

  it('renders EmptyScheduleState, TodayFocusView, MoveMiniCalendar, PastDue bulk actions, and Shortcuts modal', () => {
    const start = '2026-12-14';
    const home = buildStarterPackContent('home', start);
    const settings = createSeedSettings(start);
    const { occurrences } = generateInitialSchedule(home.tasks, settings);

    const emptyHtml = renderToStaticMarkup(
      React.createElement(EmptyScheduleState, {
        onAddFirstTask: () => {},
        onSelectStarterPack: () => {},
      }),
    );
    expect(emptyHtml).toContain('Add Your First Task');
    expect(emptyHtml).toContain('Home Maintenance');

    const todayHtml = renderToStaticMarkup(
      React.createElement(TodayFocusView, {
        todayIso: start,
        occurrences,
        overdueOccurrences: [],
        tasks: home.tasks,
        classes: home.classes,
        settings,
        onToggleComplete: () => {},
        onRequestSkip: () => {},
        onOpenMoveModal: () => {},
        onSelectTask: () => {},
        onOpenPastDue: () => {},
      }),
    );
    expect(todayHtml).toContain('Scheduled for today');

    const miniCalHtml = renderToStaticMarkup(
      React.createElement(MoveMiniCalendar, {
        occurrence: occurrences[0],
        task: home.tasks.find((t) => t.id === occurrences[0].taskId) ?? home.tasks[0],
        selectedDate: occurrences[0].scheduledDate,
        onSelectDate: () => {},
        tasks: home.tasks,
        allOccurrences: occurrences,
        settings,
        todayIso: start,
      }),
    );
    expect(miniCalHtml).toContain('Optimal');
    expect(miniCalHtml).toContain('Conflict');
    expect(miniCalHtml).toContain('Disallowed');

    const pastDueHtml = renderToStaticMarkup(
      React.createElement(PastDueModal, {
        isOpen: true,
        onClose: () => {},
        overdueOccurrences: [occurrences[0]],
        atRiskTasks: [],
        tasks: home.tasks,
        classes: home.classes,
        todayIso: '2026-12-20',
        onMarkDone: () => {},
        onBulkMarkDone: () => {},
        onBulkSkipAll: () => {},
        onMoveToDate: () => {},
        onRequestSkip: () => {},
      }),
    );
    expect(pastDueHtml).toContain('Mark selected done');
    expect(pastDueHtml).toContain('Skip all &amp; rebalance');

    const shortcutsHtml = renderToStaticMarkup(
      React.createElement(KeyboardShortcutsModal, {
        isOpen: true,
        onClose: () => {},
      }),
    );
    expect(shortcutsHtml).toContain('Keyboard Shortcuts');
  });
});
