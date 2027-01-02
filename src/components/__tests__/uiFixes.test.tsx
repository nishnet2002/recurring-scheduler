import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
  formatCategoryShortName,
  generateClassCodeFromName,
  normalizeClassCode,
  pickNextCategoryColor,
} from '../../data/seedData';
import type { TaskOccurrence } from '../../types/schedule';
import {
  GITHUB_BUG_REPORT_URL,
  GITHUB_FEATURE_REQUEST_URL,
  GITHUB_ISSUES_URL,
  GITHUB_REPO_URL,
} from '../../constants/links';
import { AboutModal } from '../AboutModal';
import { AddTaskModal } from '../AddTaskModal';
import { CategoryBadge, CategoryCircle, TaskCodeTag } from '../CategoryBadge';
import { CategoryQuickCreate } from '../CategoryQuickCreate';
import { MonthCalendar } from '../MonthCalendar';
import { MoveMiniCalendar } from '../MoveMiniCalendar';
import { MoveOccurrenceModal } from '../MoveOccurrenceModal';
import { OnboardingModal } from '../OnboardingModal';
import { PastDueModal } from '../PastDueModal';
import { PeriodNavBar } from '../PeriodNavBar';
import { PeriodSnapshotStrip } from '../PeriodSnapshotStrip';
import { SettingsBackupModal } from '../SettingsBackupModal';
import { SkipConfirmModal } from '../SkipConfirmModal';
import { TaskCatalogDrawer } from '../TaskCatalogDrawer';
import { TaskDetailDrawer } from '../TaskDetailDrawer';
import { TaskEditForm } from '../TaskEditForm';
import { TasksOverviewPanel } from '../TasksOverviewPanel';
import { TodayFocusView } from '../TodayFocusView';
import { WeeklyCalendar } from '../WeeklyCalendar';
import { YearHeatmap } from '../YearHeatmap';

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
  it('renders WeeklyCalendar days in chronological Mon-Sun order with date-aware single-row actions', () => {
    const html = renderToStaticMarkup(
      <WeeklyCalendar
        weekStart="2026-12-14"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        todayIso="2026-12-17"
        onToggleComplete={vi.fn()}
        onRequestSkip={vi.fn()}
        onTogglePin={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onDropMove={vi.fn()}
      />,
    );

    const dayOrder = Array.from(html.matchAll(/data-weekday="true"[^>]*>([^<]+)<\/span>/g)).map(
      (m) => m[1],
    );
    expect(dayOrder).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(html).not.toContain('order-1');
    expect(html).toContain('overflow-hidden rounded-lg');
    // Today (2026-12-17) shows Done, Move, Skip inline
    expect(html).toContain('aria-label="Mark Water Indoor Plants done on 2026-12-17"');
    expect(html).toContain('aria-label="Move Water Indoor Plants from 2026-12-17"');
    expect(html).toContain('aria-label="Skip Water Indoor Plants on 2026-12-17"');
    // Future (2026-12-18) shows Move + Pin inline instead of Done/ellipsis menu
    expect(html).toContain('aria-label="Move Deep Clean Bathroom Tile from 2026-12-18"');
    expect(html).toContain('aria-label="Pin Deep Clean Bathroom Tile on 2026-12-18"');
    expect(html).not.toContain('aria-label="More actions for 2A"');
    expect(html).not.toContain('aria-label="More actions for 1E1"');
  });

  it('renders MonthCalendar grouped into distinct week rows with compact one-liner task rows', () => {
    const html = renderToStaticMarkup(
      <MonthCalendar
        monthStart="2026-12-01"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        todayIso="2026-12-17"
        onSelectTask={vi.fn()}
      />,
    );

    expect(html).toContain('Week 1');
    expect(html).toContain('Week 5');
    expect(html).toContain('data-month-task-row="true"');
    expect(html).toContain('aria-label="Open Water Indoor Plants (2A) on 2026-12-17"');
    expect(html).not.toContain('aria-label="More actions for 2A"');
  });

  it('renders YearHeatmap as compact GitHub-style activity tiles', () => {
    const html = renderToStaticMarkup(
      <YearHeatmap
        occurrences={sampleOccurrences}
        tasks={tasks}
        settings={settings}
        selectedWeekStart="2026-12-14"
        onSelectWeek={vi.fn()}
      />,
    );

    expect(html).toContain('aria-label="Year activity tiles"');
    expect(html).toContain('h-3 w-3');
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
        onSaveClasses={vi.fn()}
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

    expect(addHtml).toContain('Task Name');
    expect(addHtml).toContain('aria-label="Task category"');
    expect(addHtml).toContain('Home &amp; Maintenance');
    expect(addHtml).toContain('Short Code');
    expect(addHtml).toContain('Allowed days');
    expect(addHtml).toContain('Any day');
    expect(drawerHtml).toContain('Categories (2)');
    expect(drawerHtml).not.toContain('Tasks &amp; Categories');
    expect(drawerHtml).not.toContain('Tasks (15)');
    expect(drawerHtml).toContain('h-dvh');

    for (const modalHtml of [addHtml, moveHtml, skipHtml, settingsHtml]) {
      expect(modalHtml).toContain('max-h-[calc(100dvh-1rem)]');
      expect(modalHtml).toContain('overflow-y-auto');
    }
  });

  it('renders PastDueModal with overdue tasks and 3+ consecutive miss streak badge', () => {
    const task = tasks.find((t) => t.id === '2A')!;
    const html = renderToStaticMarkup(
      <PastDueModal
        isOpen
        onClose={vi.fn()}
        overdueOccurrences={[sampleOccurrences[0]]}
        atRiskTasks={[
          {
            task,
            attention: {
              taskId: task.id,
              overdueCount: 1,
              consecutiveSkips: 2,
              consecutiveMisses: 3,
              isAtRisk: true,
              lastCompletedDate: '2026-12-01',
            },
          },
        ]}
        tasks={tasks}
        classes={classes}
        todayIso="2026-12-18"
        onMarkDone={vi.fn()}
        onMoveToDate={vi.fn()}
        onRequestSkip={vi.fn()}
      />,
    );

    expect(html).toContain('Catch-Up &amp; Missed Streaks');
    expect(html).toContain('3× missed in a row');
    expect(html).toContain('Past-due pending tasks (1)');
    expect(html).toContain('max-h-[calc(100dvh-1rem)]');
  });

  it('renders PeriodNavBar, PeriodSnapshotStrip, and TaskDetailDrawer with history, Edit, and Add to calendar menu', () => {
    const navHtml = renderToStaticMarkup(
      <PeriodNavBar
        mode="month"
        label="January 2027"
        disablePrev={false}
        disableNext={false}
        onPrev={vi.fn()}
        onToday={vi.fn()}
        onNext={vi.fn()}
        compact
      />,
    );
    expect(navHtml).toContain('aria-label="Previous month"');
    expect(navHtml).toContain('aria-label="Next month"');
    expect(navHtml).toContain('January 2027');

    const snapHtml = renderToStaticMarkup(
      <PeriodSnapshotStrip
        mode="month"
        metrics={{
          total: 10,
          completed: 4,
          pending: 6,
          skipped: 1,
          overdue: 2,
          points: 20,
          completedPoints: 8,
          remainingPoints: 12,
          targetPoints: 30,
          fourWeekTotal: 3,
          fourWeekCompleted: 1,
          peakDayPoints: 5,
          peakDayDate: '2026-12-17',
          completionRate: 40,
        }}
      />,
    );
    expect(snapHtml).toContain('Month snapshot metrics');
    expect(snapHtml).toContain('4/10');
    expect(snapHtml).toContain('(40%)');
    expect(snapHtml).toContain('5 pts');

    const task = tasks.find((t) => t.id === '2A')!;
    const detailHtml = renderToStaticMarkup(
      <TaskDetailDrawer
        task={task}
        tasks={tasks}
        classes={classes}
        classMeta={classes.find((c) => c.classCode === task.classCode)}
        occurrences={[
          {
            occurrenceId: 'done-1',
            taskId: task.id,
            scheduledDate: '2026-12-10',
            originalDate: '2026-12-10',
            status: 'completed',
            isPinned: false,
            completedAt: '2026-12-10T09:00:00.000Z',
          },
          {
            occurrenceId: 'next-1',
            taskId: task.id,
            scheduledDate: '2026-12-24',
            originalDate: '2026-12-24',
            status: 'pending',
            isPinned: false,
          },
        ]}
        todayIso="2026-12-19"
        onClose={vi.fn()}
        onToggleComplete={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onSaveTask={vi.fn()}
        onDeleteTask={vi.fn()}
      />,
    );
    expect(detailHtml).toContain('Next Scheduled');
    expect(detailHtml).toContain('Dec 24');
    expect(detailHtml).toContain('Last Done');
    expect(detailHtml).toContain('Dec 10');
    expect(detailHtml).toContain('Completed (1)');
    expect(detailHtml).toContain('Add to calendar');
    expect(detailHtml).toContain('>Edit</button>');
  });

  it('enables drag-and-drop and week drill-in on MonthCalendar and renders TasksOverviewPanel', () => {
    const monthHtml = renderToStaticMarkup(
      <MonthCalendar
        monthStart="2026-12-01"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        todayIso="2026-12-17"
        onSelectTask={vi.fn()}
        onDropMove={vi.fn()}
        onSelectWeek={vi.fn()}
      />,
    );
    expect(monthHtml).toContain('draggable="true"');
    expect(monthHtml).toContain('Open Week 1 in Week view');

    const overviewHtml = renderToStaticMarkup(
      <TasksOverviewPanel
        tasks={tasks}
        classes={classes}
        occurrences={sampleOccurrences}
        todayIso="2026-12-16"
        taskAttentionMap={new Map()}
        searchQuery=""
        classFilter="ALL"
        onSelectTask={vi.fn()}
        onToggleComplete={vi.fn()}
      />,
    );
    expect(overviewHtml).toContain('15 tasks');
    expect(overviewHtml).not.toContain('All Tasks (15)');
    expect(overviewHtml).toContain('Next');
    expect(overviewHtml).toContain('Last');
    expect(overviewHtml).toContain('Open details for');
    expect(overviewHtml).not.toContain('>History</button>');
    expect(overviewHtml).not.toContain('>Add Task</button>');
    expect(overviewHtml).not.toContain('>Categories</button>');
  });

  it('renders 1-5 point options in top-aligned AddTaskModal and Categories-only TaskCatalogDrawer', () => {
    const addHtml = renderToStaticMarkup(
      <AddTaskModal
        isOpen
        onClose={vi.fn()}
        existingTasks={tasks}
        classes={classes}
        horizonStartDate={START_DATE}
        onAddTask={vi.fn()}
        asPage={false}
      />,
    );
    expect(addHtml).toContain('role="radiogroup"');
    expect(addHtml).toContain('mx-auto mt-3 mb-auto');
    for (const pt of [1, 2, 3, 4, 5]) {
      expect(addHtml).toContain(`aria-label="${pt} ${pt === 1 ? 'point' : 'points'}`);
    }

    const catalogHtml = renderToStaticMarkup(
      <TaskCatalogDrawer
        isOpen
        onClose={vi.fn()}
        tasks={tasks}
        classes={classes}
        onSaveClasses={vi.fn()}
        asPage={false}
      />,
    );
    expect(catalogHtml).toContain('Categories (2)');
    expect(catalogHtml).toContain('Save Categories');
    expect(catalogHtml).not.toContain('Tasks &amp; Categories');
    expect(catalogHtml).not.toContain('title="View history for Water Indoor Plants"');
    expect(catalogHtml).not.toContain('>Edit</button>');
    expect(catalogHtml).not.toContain('>History</button>');
  });

  it('renders mobile full-page views without fixed overlay backdrops and hardens desktop drawer scroll', () => {
    const task = tasks.find((t) => t.id === '2A')!;
    const desktopDetailHtml = renderToStaticMarkup(
      <TaskDetailDrawer
        task={task}
        occurrences={sampleOccurrences}
        todayIso="2026-12-19"
        onClose={vi.fn()}
        onToggleComplete={vi.fn()}
        onOpenMoveModal={vi.fn()}
      />,
    );
    expect(desktopDetailHtml).toContain('min-h-0 flex-1 overflow-y-auto overscroll-contain');

    const mobilePages = [
      renderToStaticMarkup(
        <TaskDetailDrawer
          task={task}
          tasks={tasks}
          classes={classes}
          occurrences={sampleOccurrences}
          todayIso="2026-12-19"
          onClose={vi.fn()}
          onToggleComplete={vi.fn()}
          onOpenMoveModal={vi.fn()}
          onSaveTask={vi.fn()}
          asPage
        />,
      ),
      renderToStaticMarkup(
        <TaskCatalogDrawer
          isOpen
          onClose={vi.fn()}
          tasks={tasks}
          classes={classes}
          onSaveClasses={vi.fn()}
          asPage
        />,
      ),
      renderToStaticMarkup(
        <AddTaskModal
          isOpen
          onClose={vi.fn()}
          existingTasks={tasks}
          classes={classes}
          horizonStartDate={START_DATE}
          onAddTask={vi.fn()}
          asPage
        />,
      ),
      renderToStaticMarkup(
        <MoveOccurrenceModal
          occurrence={sampleOccurrences[0]}
          onClose={vi.fn()}
          tasks={tasks}
          allOccurrences={sampleOccurrences}
          settings={settings}
          onConfirmMove={vi.fn()}
          asPage
        />,
      ),
      renderToStaticMarkup(
        <SkipConfirmModal
          occurrence={sampleOccurrences[0]}
          task={task}
          onClose={vi.fn()}
          onConfirmSkip={vi.fn()}
          asPage
        />,
      ),
      renderToStaticMarkup(
        <SettingsBackupModal
          isOpen
          onClose={vi.fn()}
          settings={settings}
          onUpdateSettings={vi.fn()}
          onExportJson={vi.fn()}
          onImportJson={vi.fn()}
          onResetSeed={vi.fn()}
          asPage
        />,
      ),
      renderToStaticMarkup(
        <PastDueModal
          isOpen
          onClose={vi.fn()}
          overdueOccurrences={[sampleOccurrences[0]]}
          atRiskTasks={[]}
          tasks={tasks}
          classes={classes}
          todayIso="2026-12-18"
          onMarkDone={vi.fn()}
          onMoveToDate={vi.fn()}
          onRequestSkip={vi.fn()}
          asPage
        />,
      ),
    ];

    for (const pageHtml of mobilePages) {
      expect(pageHtml).toContain('aria-label="Go back"');
      expect(pageHtml).toContain('mobile-page-enter');
      expect(pageHtml).not.toContain('fixed inset-0 z-');
    }
  });

  it('renders AboutModal with GitHub bug/feature links, storage guidance, and native dialog / mobile page modes', () => {
    const desktopHtml = renderToStaticMarkup(
      <AboutModal
        isOpen
        onClose={vi.fn()}
        onReplayTour={vi.fn()}
        onOpenSettings={vi.fn()}
        asPage={false}
      />,
    );

    expect(desktopHtml).toContain('<dialog');
    expect(desktopHtml).toContain('closedby="any"');
    expect(desktopHtml).not.toContain('role="dialog"');
    expect(desktopHtml).toContain('About Us');
    expect(desktopHtml).toContain('Report a Bug');
    expect(desktopHtml).toContain('Request a Feature');
    expect(desktopHtml).toContain(GITHUB_BUG_REPORT_URL.replace(/&/g, '&amp;'));
    expect(desktopHtml).toContain(GITHUB_FEATURE_REQUEST_URL.replace(/&/g, '&amp;'));
    expect(desktopHtml).toContain(GITHUB_ISSUES_URL);
    expect(desktopHtml).toContain(GITHUB_REPO_URL);
    expect(desktopHtml).toContain('rel="noopener noreferrer"');
    expect(desktopHtml).toContain('IndexedDB');
    expect(desktopHtml).toContain('Replay Quick Tour');

    const mobileHtml = renderToStaticMarkup(
      <AboutModal
        isOpen
        onClose={vi.fn()}
        onReplayTour={vi.fn()}
        onOpenSettings={vi.fn()}
        asPage
      />,
    );
    expect(mobileHtml).toContain('aria-label="Go back"');
    expect(mobileHtml).toContain('mobile-page-enter');
    expect(mobileHtml).toContain('Report a Bug');
    expect(mobileHtml).toContain('Request a Feature');
  });

  it('renders all 4 steps of OnboardingModal and protects existing user activity on replay', () => {
    const step0Html = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity={false}
        initialStep={0}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
      />,
    );
    expect(step0Html).toContain('<dialog');
    expect(step0Html).toContain('Welcome to Recurring Schedule');
    expect(step0Html).toContain('Step 1 of 4');
    expect(step0Html).toContain('Skip tour');

    const step1Html = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity={false}
        initialStep={1}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
      />,
    );
    expect(step1Html).toContain('How tasks, categories &amp; views work');
    expect(step1Html).toContain('Organize routines with color-coded Categories');
    expect(step1Html).toContain('Home Care');

    const step2NewUserHtml = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity={false}
        initialStep={2}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
      />,
    );
    expect(step2NewUserHtml).toContain('Set up your schedule');
    expect(step2NewUserHtml).toContain('Home Maintenance');
    expect(step2NewUserHtml).toContain('Classic 15 Sample');
    expect(step2NewUserHtml).toContain('Blank Slate');

    const step2ExistingUserHtml = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity
        initialStep={2}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
      />,
    );
    expect(step2ExistingUserHtml).toContain('Your existing tasks and completion history will stay untouched');
    expect(step2ExistingUserHtml).not.toContain('Blank Slate');

    const step3Html = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity={false}
        initialStep={3}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
      />,
    );
    expect(step3Html).toContain('Private browser storage &amp; backups');
    expect(step3Html).toContain('browsing history alone');
    expect(step3Html).toContain('cookies &amp; site data');
    expect(step3Html).toContain('Report a Bug');
    expect(step3Html).toContain('Request a Feature');
    expect(step3Html).toContain('Start Scheduling');
  });

  it('surfaces IndexedDB vs browsing history note and Help & About link in SettingsBackupModal', () => {
    const html = renderToStaticMarkup(
      <SettingsBackupModal
        isOpen
        onClose={vi.fn()}
        settings={settings}
        onUpdateSettings={vi.fn()}
        onExportJson={vi.fn()}
        onImportJson={vi.fn()}
        onResetSeed={vi.fn()}
        onOpenAbout={vi.fn()}
      />,
    );
    expect(html).toContain('IndexedDB');
    expect(html).toContain('browsing history alone');
    expect(html).toContain('cookies &amp; site data');
    expect(html).toContain('About Us &amp; GitHub Feedback');
    expect(html).not.toContain('Replay Quick Tour');
  });

  it('renders OnboardingModal as full-page view on mobile and block-scroll NativeDialog on desktop', () => {
    const mobileHtml = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity={false}
        initialStep={0}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
        asPage
      />,
    );
    expect(mobileHtml).not.toContain('<dialog');
    expect(mobileHtml).toContain('mobile-page-enter');
    expect(mobileHtml).toContain('min-h-dvh');
    expect(mobileHtml).toContain('Welcome to Recurring Schedule');
    expect(mobileHtml).toContain('Zero 4-week pileups');

    const desktopHtml = renderToStaticMarkup(
      <OnboardingModal
        isOpen
        settings={settings}
        hasExistingUserActivity={false}
        initialStep={0}
        onSkip={vi.fn()}
        onComplete={vi.fn()}
        asPage={false}
      />,
    );
    expect(desktopHtml).toContain('<dialog');
    expect(desktopHtml).toContain('overflow-y-auto');
    expect(desktopHtml).not.toContain('flex-col overflow-hidden');
    expect(desktopHtml).toContain('data-autofocus="true"');
  });

  it('renders TaskEditForm with Save Task, label value, and Delete action for inline Task Details editing', () => {
    const task = tasks.find((t) => t.id === '2A')!;
    const html = renderToStaticMarkup(
      <TaskEditForm
        task={task}
        tasks={tasks}
        classes={classes}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
      />,
    );
    expect(html).toContain('Save Task');
    expect(html).toContain('value="Water Indoor Plants"');
    expect(html).toContain('Delete');
  });

  it('renders Quick reschedule shortcuts inside MoveOccurrenceModal', () => {
    const html = renderToStaticMarkup(
      <MoveOccurrenceModal
        occurrence={sampleOccurrences[0]}
        onClose={vi.fn()}
        tasks={tasks}
        allOccurrences={sampleOccurrences}
        settings={settings}
        todayIso="2026-12-17"
        onConfirmMove={vi.fn()}
      />,
    );
    expect(html).toContain('Quick reschedule');
    expect(html).toContain('Tomorrow');
    expect(html).toContain('Next light day');
    expect(html).toContain('+1 Week');
  });

  it('unifies desktop overlays onto native <dialog> and displays storage durability in Settings', () => {
    const addHtml = renderToStaticMarkup(
      <AddTaskModal
        isOpen
        onClose={vi.fn()}
        existingTasks={tasks}
        classes={classes}
        horizonStartDate={START_DATE}
        onAddTask={vi.fn()}
        asPage={false}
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
        storageDurability="persistent"
        lastBackupAt="2026-12-28T12:00:00.000Z"
        asPage={false}
      />,
    );
    const drawerHtml = renderToStaticMarkup(
      <TaskCatalogDrawer
        isOpen
        onClose={vi.fn()}
        tasks={tasks}
        classes={classes}
        onSaveClasses={vi.fn()}
        asPage={false}
      />,
    );

    for (const html of [addHtml, settingsHtml, drawerHtml]) {
      expect(html).toContain('<dialog');
      expect(html).toContain('closedby="any"');
      expect(html).not.toContain('role="dialog"');
    }
    expect(settingsHtml).toContain('Protected (Persistent)');
    expect(settingsHtml).toContain('Last JSON backup');
  });

  it('supports collision-free multi-character category codes and preserves user category names', () => {
    expect(normalizeClassCode('1')).toBe('1');
    expect(normalizeClassCode('health-fitness')).toBe('HEALTH-FITNESS');
    expect(normalizeClassCode('   ')).toBe('1');

    const homeCode = generateClassCodeFromName('Home', []);
    const healthCode = generateClassCodeFromName('Health', [homeCode]);
    const healthDup = generateClassCodeFromName('Health', [homeCode, healthCode]);
    expect(homeCode).toBe('HOME');
    expect(healthCode).toBe('HEALTH');
    expect(healthDup).toBe('HEALTH2');

    // Legacy seed names strip subtitle after em-dash, while user names with dashes stay intact
    expect(
      formatCategoryShortName({ name: 'Category 1 — 4-Week Tasks' }, '1'),
    ).toBe('Category 1');
    expect(
      formatCategoryShortName({ name: 'Home — Upstairs' }, 'HOME'),
    ).toBe('Home — Upstairs');

    const nextColor = pickNextCategoryColor(classes);
    expect(classes.map((c) => c.colorHex.toUpperCase())).not.toContain(
      nextColor.toUpperCase(),
    );
  });

  it('renders CategoryBadge, TaskCodeTag, CategoryQuickCreate, and AddTaskModal inline category & <details> short code', () => {
    const customCat = {
      classCode: 'FINANCE',
      name: 'Finance',
      colorHex: '#B45309',
      description: 'Bills and statements',
    };
    const badgeHtml = renderToStaticMarkup(
      <CategoryBadge classMeta={customCat} classCode={customCat.classCode} />,
    );
    expect(badgeHtml).toContain('Finance');
    expect(badgeHtml).toContain('#B45309');

    const codeHtml = renderToStaticMarkup(
      <TaskCodeTag code="FI1" labelPrefix="Code:" />,
    );
    expect(codeHtml).toContain('Code: FI1');

    const quickCreateHtml = renderToStaticMarkup(
      <CategoryQuickCreate
        existingClasses={classes}
        onCreate={vi.fn()}
        showDescription
      />,
    );
    expect(quickCreateHtml).toContain('Category Name');
    expect(quickCreateHtml).toContain('role="radiogroup"');
    expect(quickCreateHtml).not.toContain('<form');

    const addModalHtml = renderToStaticMarkup(
      <AddTaskModal
        isOpen
        onClose={vi.fn()}
        existingTasks={tasks}
        classes={[...classes, customCat]}
        horizonStartDate={START_DATE}
        onAddTask={vi.fn()}
        onCreateCategory={vi.fn()}
        asPage={false}
      />,
    );
    expect(addModalHtml).toContain('New Category');
    expect(addModalHtml).toContain('<details');
    expect(addModalHtml).toContain('Short Code');
    expect(addModalHtml).not.toContain('1st char = Category');
  });

  it('renders accurate TodayFocusView counts, skipped-only message, overdue overflow button, and Plan handoffs', () => {
    const todayIso = '2026-12-17';
    const task2A = tasks.find((t) => t.id === '2A')!;
    const task1E1 = tasks.find((t) => t.id === '1E1')!;

    const overdueOccurrences: TaskOccurrence[] = Array.from({ length: 6 }, (_, i) => ({
      occurrenceId: `overdue-${i}`,
      taskId: '2A',
      scheduledDate: `2026-12-0${i + 1}`,
      originalDate: `2026-12-0${i + 1}`,
      status: 'pending',
      isPinned: false,
    }));

    const activeHtml = renderToStaticMarkup(
      <TodayFocusView
        todayIso={todayIso}
        occurrences={[
          {
            occurrenceId: 't-active',
            taskId: task2A.id,
            scheduledDate: todayIso,
            originalDate: todayIso,
            status: 'pending',
            isPinned: false,
          },
          {
            occurrenceId: 't-skip',
            taskId: task1E1.id,
            scheduledDate: todayIso,
            originalDate: todayIso,
            status: 'skipped',
            isPinned: false,
          },
          {
            occurrenceId: 't-next',
            taskId: task2A.id,
            scheduledDate: '2026-12-19',
            originalDate: '2026-12-19',
            status: 'pending',
            isPinned: false,
          },
        ]}
        overdueOccurrences={overdueOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        onToggleComplete={vi.fn()}
        onRequestSkip={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onSelectTask={vi.fn()}
        onOpenPastDue={vi.fn()}
        onOpenPlan={vi.fn()}
      />,
    );
    expect(activeHtml).toContain(
      `1 task · ${task2A.effortWeight}/${settings.dailyCapacityPoints} pts`,
    );
    expect(activeHtml).toContain('Scheduled (1 · 1 skipped)');
    expect(activeHtml).toContain('<span>Effort</span>');
    expect(activeHtml).not.toContain('Scheduled for today');
    expect(activeHtml).not.toContain("Today's effort");
    expect(activeHtml).not.toContain('>Today<');
    expect(activeHtml).toContain('View all 6 overdue');
    expect(activeHtml).toContain('Next 3 days');
    expect(activeHtml).not.toContain('Up next (next 3 days)');
    expect(activeHtml).toContain('Plan week →');

    const skippedOnlyHtml = renderToStaticMarkup(
      <TodayFocusView
        todayIso={todayIso}
        occurrences={[
          {
            occurrenceId: 't-only-skip',
            taskId: task2A.id,
            scheduledDate: todayIso,
            originalDate: todayIso,
            status: 'skipped',
            isPinned: false,
          },
        ]}
        overdueOccurrences={[]}
        tasks={tasks}
        classes={classes}
        settings={settings}
        onToggleComplete={vi.fn()}
        onRequestSkip={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onSelectTask={vi.fn()}
        onOpenPastDue={vi.fn()}
        onOpenPlan={vi.fn()}
      />,
    );
    expect(skippedOnlyHtml).toContain('All clear · 1 skipped');
    expect(skippedOnlyHtml).not.toContain('All 0 tasks for today are done!');

    const emptyHtml = renderToStaticMarkup(
      <TodayFocusView
        todayIso={todayIso}
        occurrences={[]}
        overdueOccurrences={[]}
        tasks={tasks}
        classes={classes}
        settings={settings}
        onToggleComplete={vi.fn()}
        onRequestSkip={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onSelectTask={vi.fn()}
        onOpenPastDue={vi.fn()}
        onOpenPlan={vi.fn()}
      />,
    );
    expect(emptyHtml).toContain('All clear');
    expect(emptyHtml).not.toContain('All clear for today');
    expect(emptyHtml).toContain('Open Week in Plan');
  });

  it('preserves real category labels in AddTaskModal dropdown and marks today cell in MonthCalendar', () => {
    const customClasses = [
      {
        classCode: '1',
        name: 'Home Maintenance',
        colorHex: '#4F46E5',
        description: '',
      },
      {
        classCode: 'HEALTH',
        name: 'Health & Fitness',
        colorHex: '#047857',
        description: '',
      },
    ];
    const existingWithOrphan = [
      {
        ...tasks[0],
        id: '1H1',
        classCode: '1',
        label: 'Replace filter',
      },
      {
        ...tasks[0],
        id: 'HE1',
        classCode: 'HEALTH',
        label: 'Annual physical',
      },
      {
        ...tasks[0],
        id: 'OR1',
        classCode: 'ORPHAN',
        label: 'Unlisted task',
      },
    ];

    const addHtml = renderToStaticMarkup(
      <AddTaskModal
        isOpen
        onClose={vi.fn()}
        existingTasks={existingWithOrphan}
        classes={customClasses}
        horizonStartDate={START_DATE}
        onAddTask={vi.fn()}
      />,
    );
    expect(addHtml).toContain('>Home Maintenance</option>');
    expect(addHtml).toContain('>Health &amp; Fitness</option>');
    expect(addHtml).not.toContain('>Category 1</option>');
    expect(addHtml).not.toContain('>Category HEALTH</option>');
    expect(addHtml).toContain('>Category ORPHAN</option>');

    const monthHtml = renderToStaticMarkup(
      <MonthCalendar
        monthStart="2026-12-01"
        occurrences={sampleOccurrences}
        allOccurrences={sampleOccurrences}
        tasks={tasks}
        classes={classes}
        settings={settings}
        todayIso="2026-12-17"
        scrollToTodaySignal={1}
        onSelectTask={vi.fn()}
      />,
    );
    expect(monthHtml).toContain('data-today-cell="true"');
    expect(monthHtml).toContain('scroll-mt-24');
  });

  it('uses outward-arrow icon for Export actions and inward-arrow icon for Import actions in Settings & Backup', () => {
    const html = renderToStaticMarkup(
      <SettingsBackupModal
        isOpen
        onClose={vi.fn()}
        settings={settings}
        onUpdateSettings={vi.fn()}
        onExportJson={vi.fn()}
        onImportJson={vi.fn()}
        onResetSeed={vi.fn()}
        classes={classes}
        tasks={tasks}
        occurrences={sampleOccurrences}
        onImportState={vi.fn()}
        onMarkBackupCompleted={vi.fn()}
        onLinkAutoBackupFile={vi.fn()}
        onReconnectAutoBackupFile={vi.fn()}
        onUnlinkAutoBackupFile={vi.fn()}
      />,
    );

    expect(html).toMatch(/lucide-upload[^>]*>[\s\S]*?<\/svg>Export JSON Backup/);
    expect(html).toMatch(/lucide-download[^>]*>[\s\S]*?<\/svg>Import JSON Backup/);
    expect(html).toMatch(/lucide-upload[^>]*>[\s\S]*?<\/svg>Export \.ics/);
    expect(html).toMatch(/lucide-upload[^>]*>[\s\S]*?<\/svg>Export Encrypted/);
    expect(html).toMatch(/lucide-download[^>]*>[\s\S]*?<\/svg>Import &amp; Merge Encrypted/);

    expect(html).toContain('Color Theme');
    for (const id of ['pine', 'graphite', 'blueprint', 'terracotta', 'moss', 'high-contrast']) {
      expect(html).toContain(`data-swatch-palette="${id}"`);
    }
  });

  it('renders pure solid CategoryCircle without letters and tinted hideDot CategoryBadge', () => {
    const customCat = {
      classCode: 'UPKEEP',
      name: 'Upkeep C',
      colorHex: '#0F766E',
      description: '',
    };
    const circleHtml = renderToStaticMarkup(
      <CategoryCircle classMeta={customCat} classCode={customCat.classCode} size="lg" />,
    );
    expect(circleHtml).toContain('rs-category-avatar');
    expect(circleHtml).toContain('background-color:#0F766E');
    // Pure circle without letters or initials inside
    expect(circleHtml.replace(/<[^>]+>/g, '').trim()).toBe('');

    const badgeNoDot = renderToStaticMarkup(
      <CategoryBadge classMeta={customCat} classCode={customCat.classCode} hideDot />,
    );
    expect(badgeNoDot).toContain('rs-category-pill');
    expect(badgeNoDot).toContain('--rs-cat-color:#0F766E');
    expect(badgeNoDot).not.toContain('ring-black/15');
    expect(badgeNoDot).toContain('Upkeep C');
  });

  it('warns on past dates in MoveOccurrenceModal and mutes past days in MoveMiniCalendar', () => {
    const task = tasks.find((t) => t.id === '2A')!;
    const miniHtml = renderToStaticMarkup(
      <MoveMiniCalendar
        occurrence={sampleOccurrences[0]}
        task={task}
        selectedDate="2026-12-17"
        onSelectDate={vi.fn()}
        tasks={tasks}
        allOccurrences={sampleOccurrences}
        settings={settings}
        todayIso="2026-12-18"
      />,
    );
    expect(miniHtml).toContain('15 (2026-12-15), Past date — confirmation required');
    expect(miniHtml).toContain('>Past<');
    // Past day button must remain clickable (not disabled) so user can trigger warning checkbox
    expect(miniHtml).not.toMatch(/disabled=""[^>]*aria-label="15 \(2026-12-15\)/);

    const moveHtml = renderToStaticMarkup(
      <MoveOccurrenceModal
        occurrence={sampleOccurrences[1]}
        initialTargetDate="2026-12-15"
        onClose={vi.fn()}
        tasks={tasks}
        allOccurrences={sampleOccurrences}
        settings={settings}
        todayIso="2026-12-18"
        onConfirmMove={vi.fn()}
      />,
    );
    expect(moveHtml).toContain('Moving to a past date');
    expect(moveHtml).toContain('Move to this past date anyway');
  });

  it('renders occurrence-aware TaskDetailDrawer with contextual actions for focusedOccurrence', () => {
    const task = tasks.find((t) => t.id === '1E1')!;
    const futureOcc = sampleOccurrences[1]; // 2026-12-18
    const html = renderToStaticMarkup(
      <TaskDetailDrawer
        task={task}
        focusedOccurrence={futureOcc}
        tasks={tasks}
        classes={classes}
        classMeta={classes.find((c) => c.classCode === task.classCode)}
        occurrences={sampleOccurrences}
        todayIso="2026-12-17"
        onClose={vi.fn()}
        onToggleComplete={vi.fn()}
        onOpenMoveModal={vi.fn()}
        onRequestSkip={vi.fn()}
        onTogglePin={vi.fn()}
      />,
    );
    expect(html).toContain('aria-label="Selected date actions"');
    expect(html).toContain('Scheduled for');
    expect(html).toContain('Move');
    expect(html).toContain('Pin');
    expect(html).toContain('Skip');
    expect(html).toContain('Mark Done');
    expect(html).toContain('Add to calendar');
  });
});

