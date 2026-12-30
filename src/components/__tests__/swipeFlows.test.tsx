import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
} from '../../data/seedData';
import type { TaskOccurrence } from '../../types/schedule';
import {
  runDirectionalViewTransition,
  supportsDirectionalViewTransitions,
} from '../../utils/viewTransitions';
import { MonthPeriodPreview, WeekPeriodPreview } from '../CalendarPeriodPreview';
import { MobilePageShell } from '../MobilePageShell';
import { SwipeActionRow } from '../SwipeActionRow';
import { SwipePeriodPager } from '../SwipePeriodPager';

const START_DATE = '2026-12-14';
const tasks = createSeedTasks(START_DATE);
const classes = createSeedClasses();
const settings = createSeedSettings(START_DATE);

const sampleOccurrences: TaskOccurrence[] = [
  {
    occurrenceId: 'occ-1',
    taskId: '2A',
    scheduledDate: '2026-12-15',
    originalDate: '2026-12-15',
    status: 'pending',
    isPinned: false,
  },
  {
    occurrenceId: 'occ-2',
    taskId: '1E1',
    scheduledDate: '2026-12-18',
    originalDate: '2026-12-18',
    status: 'completed',
    isPinned: false,
  },
];

describe('native swipe flows', () => {
  it('renders MobilePageShell without custom swipe drag overlays or inline transforms', () => {
    const html = renderToStaticMarkup(
      <MobilePageShell title="Task Details" ariaLabel="Task details page" onBack={vi.fn()}>
        <p>Page body</p>
      </MobilePageShell>,
    );

    expect(html).toContain('aria-label="Go back"');
    expect(html).toContain('mobile-page-enter');
    expect(html).not.toContain('fixed inset-0 z-');
    expect(html).not.toContain('translate3d(');
    expect(html).not.toContain('from-black/15');
    expect(html).not.toContain('pointer-events-none fixed top-1/2');
  });

  it('runs directional View Transitions safely in SSR and invokes startViewTransition and afterFlush when supported', () => {
    const ssrUpdate = vi.fn();
    const ssrAfterFlush = vi.fn();
    expect(supportsDirectionalViewTransitions()).toBe(false);
    runDirectionalViewTransition('drill-in', ssrUpdate, ssrAfterFlush);
    expect(ssrUpdate).toHaveBeenCalledTimes(1);
    expect(ssrAfterFlush).toHaveBeenCalledTimes(1);

    const startViewTransition = vi.fn((opts: { update: () => void; types: string[] }) => {
      opts.update();
      return { finished: Promise.resolve() };
    });

    vi.stubGlobal('document', {
      visibilityState: 'visible',
      startViewTransition,
    });
    vi.stubGlobal('CSS', {
      supports: (query: string) => query.includes(':active-view-transition-type'),
    });
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false }),
    });

    try {
      expect(supportsDirectionalViewTransitions()).toBe(true);
      const order: string[] = [];
      runDirectionalViewTransition(
        'drill-in',
        () => order.push('update'),
        () => order.push('afterFlush'),
      );
      expect(startViewTransition).toHaveBeenCalledTimes(1);
      expect(startViewTransition.mock.calls[0][0].types).toEqual(['drill-in']);
      expect(order).toEqual(['update', 'afterFlush']);

      vi.stubGlobal('window', {
        matchMedia: () => ({ matches: true }),
      });
      expect(supportsDirectionalViewTransitions()).toBe(false);
      const reducedUpdate = vi.fn();
      const reducedAfter = vi.fn();
      runDirectionalViewTransition('drill-out', reducedUpdate, reducedAfter);
      expect(startViewTransition).toHaveBeenCalledTimes(1);
      expect(reducedUpdate).toHaveBeenCalledTimes(1);
      expect(reducedAfter).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders SwipeActionRow directly when disabled and with leading/trailing lanes when enabled', () => {
    const disabledHtml = renderToStaticMarkup(
      <SwipeActionRow
        enabled={false}
        leadingAction={{
          label: 'Done',
          tone: 'success',
          icon: <span>check</span>,
          onCommit: vi.fn(),
        }}
        trailingActions={[
          {
            id: 'move',
            label: 'Move',
            ariaLabel: 'Move task',
            icon: <span>move</span>,
            tone: 'accent',
            onClick: vi.fn(),
          },
        ]}
      >
        {({ swipeEnabled }) => <div>{swipeEnabled ? 'swipe-on' : 'swipe-off'}</div>}
      </SwipeActionRow>,
    );
    expect(disabledHtml).toContain('swipe-off');
    expect(disabledHtml).not.toContain('rs-swipe-track');

    const enabledHtml = renderToStaticMarkup(
      <SwipeActionRow
        enabled
        leadingAction={{
          label: 'Done',
          tone: 'success',
          icon: <span>check</span>,
          onCommit: vi.fn(),
        }}
        trailingActions={[
          {
            id: 'move',
            label: 'Move',
            ariaLabel: 'Move task',
            icon: <span>move</span>,
            tone: 'accent',
            onClick: vi.fn(),
          },
          {
            id: 'skip',
            label: 'Skip',
            ariaLabel: 'Skip task',
            icon: <span>skip</span>,
            tone: 'warning',
            onClick: vi.fn(),
          },
        ]}
      >
        {({ swipeEnabled }) => <div>{swipeEnabled ? 'swipe-on' : 'swipe-off'}</div>}
      </SwipeActionRow>,
    );
    expect(enabledHtml).toContain('swipe-on');
    expect(enabledHtml).toContain('rs-swipe-track');
    expect(enabledHtml).toContain('data-has-leading="true"');
    expect(enabledHtml).toContain('data-has-trailing="true"');
    expect(enabledHtml).toContain('inert=""');
    expect(enabledHtml).toContain('aria-label="Move task"');
    expect(enabledHtml).toContain('aria-label="Skip task"');
  });

  it('renders SwipePeriodPager children directly when disabled or in SSR', () => {
    const disabledHtml = renderToStaticMarkup(
      <SwipePeriodPager
        periodKey="2026-12-01"
        enabled={false}
        canPrev
        canNext
        onPrev={vi.fn()}
        onNext={vi.fn()}
        prevPreview={<div>Prev preview</div>}
        nextPreview={<div>Next preview</div>}
      >
        <div>Current period</div>
      </SwipePeriodPager>,
    );
    expect(disabledHtml).toContain('Current period');
    expect(disabledHtml).not.toContain('data-period-pager');
    expect(disabledHtml).not.toContain('Prev preview');

    const ssrEnabledHtml = renderToStaticMarkup(
      <SwipePeriodPager
        periodKey="2026-12-01"
        enabled
        canPrev
        canNext
        onPrev={vi.fn()}
        onNext={vi.fn()}
        prevPreview={<div>Prev preview</div>}
        nextPreview={<div>Next preview</div>}
      >
        <div>Current period</div>
      </SwipePeriodPager>,
    );
    expect(ssrEnabledHtml).toContain('Current period');
    expect(ssrEnabledHtml).not.toContain('data-period-pager');
  });

  it('renders non-interactive WeekPeriodPreview and MonthPeriodPreview matching calendar layout without buttons or test hooks', () => {
    const weekHtml = renderToStaticMarkup(
      <WeekPeriodPreview
        weekStart={START_DATE}
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        todayIso="2026-12-15"
      />,
    );
    expect(weekHtml).toContain(tasks.find((t) => t.id === '2A')!.label);
    expect(weekHtml).toContain('min-h-[260px]');
    expect(weekHtml).toContain('rs-week-card');
    expect(weekHtml).toContain('rs-meter-segment');
    expect(weekHtml).not.toContain('role="meter"');
    expect(weekHtml).not.toContain('<button');
    expect(weekHtml).not.toContain('data-today-cell');
    expect(weekHtml).not.toContain('data-month-task-row');
    expect(weekHtml).not.toContain('data-month-week-header');

    const monthHtml = renderToStaticMarkup(
      <MonthPeriodPreview
        monthStart="2026-12-01"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        todayIso="2026-12-15"
      />,
    );
    expect(monthHtml).toContain('Week 1');
    expect(monthHtml).toContain(tasks.find((t) => t.id === '1E1')!.label);
    expect(monthHtml).toContain('min-h-28');
    expect(monthHtml).toContain('pt');
    expect(monthHtml).not.toContain('<button');
    expect(monthHtml).not.toContain('<section');
    expect(monthHtml).not.toContain('data-today-cell');
    expect(monthHtml).not.toContain('data-month-task-row');
    expect(monthHtml).not.toContain('data-month-week-header');
  });
});
