import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createSeedClasses, createSeedSettings, createSeedTasks } from '../../data/seedData';
import type { TaskOccurrence } from '../../types/schedule';
import { AddTaskModal } from '../AddTaskModal';
import { MonthCalendar } from '../MonthCalendar';
import { MoveOccurrenceModal } from '../MoveOccurrenceModal';
import { SettingsBackupModal } from '../SettingsBackupModal';
import { SkipConfirmModal } from '../SkipConfirmModal';
import { TaskCatalogDrawer } from '../TaskCatalogDrawer';
import { WeeklyCalendar } from '../WeeklyCalendar';

const START_DATE = '2026-12-14';
const tasks = createSeedTasks(START_DATE);
const classes = createSeedClasses();
const settings = createSeedSettings(START_DATE);

const sampleOccurrences: TaskOccurrence[] = [
  {
    occurrenceId: 'occ-1',
    taskId: '2A',
    scheduledDate: '2026-12-17',
    originalDate: '2026-12-17',
    status: 'pending',
    isPinned: false,
  },
  {
    occurrenceId: 'occ-2',
    taskId: '1E1',
    scheduledDate: '2026-12-18',
    originalDate: '2026-12-18',
    status: 'pending',
    isPinned: false,
  },
];

describe('UI fixes regression checks', () => {
  it('renders WeeklyCalendar days in chronological Mon-Sun order with wrapping task actions', () => {
    const html = renderToStaticMarkup(
      <WeeklyCalendar
        weekStart="2026-12-14"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        onToggleComplete={vi.fn()}
        onRequestSkip={vi.fn()}
        onTogglePin={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onDropMove={vi.fn()}
      />,
    );

    const dayOrder = Array.from(html.matchAll(/uppercase tracking-wide text-slate-700">([^<]+)<\/span>/g)).map(
      (m) => m[1],
    );
    expect(dayOrder).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(html).not.toContain('order-1');
    expect(html).toContain('overflow-hidden rounded-lg');
    expect(html).toContain('flex-wrap items-center justify-between');
    expect(html).toContain('aria-label="Skip 2A on 2026-12-17"');
  });

  it('renders MonthCalendar grouped into distinct week rows with task actions', () => {
    const html = renderToStaticMarkup(
      <MonthCalendar
        monthStart="2026-12-01"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        onToggleComplete={vi.fn()}
        onRequestSkip={vi.fn()}
        onTogglePin={vi.fn()}
        onOpenMoveModal={vi.fn()}
      />,
    );

    expect(html).toContain('Week 1');
    expect(html).toContain('Week 5');
    expect(html).toContain('aria-label="Mark 2A done"');
    expect(html).toContain('aria-label="Move 2A"');
    expect(html).toContain('aria-label="Skip 2A"');
  });

  it('uses consistent Category nomenclature and mobile-scrollable containers across overlays', () => {
    const addHtml = renderToStaticMarkup(
      <AddTaskModal
        isOpen
        onClose={vi.fn()}
        existingTasks={tasks}
        classes={classes}
        horizonStartDate={START_DATE}
        onAddTask={vi.fn()}
      />,
    );
    const drawerHtml = renderToStaticMarkup(
      <TaskCatalogDrawer
        isOpen
        onClose={vi.fn()}
        tasks={tasks}
        classes={classes}
        onSaveTask={vi.fn()}
        onDeleteTask={vi.fn()}
        onSaveClasses={vi.fn()}
        onOpenAddTask={vi.fn()}
      />,
    );
    const moveHtml = renderToStaticMarkup(
      <MoveOccurrenceModal
        occurrence={sampleOccurrences[0]}
        onClose={vi.fn()}
        tasks={tasks}
        allOccurrences={sampleOccurrences}
        settings={settings}
        onConfirmMove={vi.fn()}
      />,
    );
    const skipHtml = renderToStaticMarkup(
      <SkipConfirmModal
        occurrence={sampleOccurrences[0]}
        task={tasks.find((t) => t.id === '2A') ?? null}
        onClose={vi.fn()}
        onConfirmSkip={vi.fn()}
      />,
    );
    const settingsHtml = renderToStaticMarkup(
      <SettingsBackupModal
        isOpen
        onClose={vi.fn()}
        settings={settings}
        onUpdateSettings={vi.fn()}
        onExportJson={vi.fn()}
        onImportJson={vi.fn()}
        onResetSeed={vi.fn()}
      />,
    );

    expect(addHtml).toContain('First char = Category');
    expect(addHtml).toContain('Category 1');
    expect(drawerHtml).toContain('Task Labels &amp; Categories');
    expect(drawerHtml).toContain('Categories (2)');
    expect(drawerHtml).toContain('h-dvh');

    for (const modalHtml of [addHtml, moveHtml, skipHtml, settingsHtml]) {
      expect(modalHtml).toContain('max-h-[calc(100dvh-1rem)]');
      expect(modalHtml).toContain('overflow-y-auto');
    }
  });
});
