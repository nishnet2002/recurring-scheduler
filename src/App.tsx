import React from 'react';
import {
  AlertTriangle,
  Bug,
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Info,
  Keyboard,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Undo2,
} from 'lucide-react';
import { AddTaskModal } from './components/AddTaskModal';
import { MonthPeriodPreview, WeekPeriodPreview } from './components/CalendarPeriodPreview';
import { EffortGauge } from './components/EffortGauge';
import { EmptyScheduleState } from './components/EmptyScheduleState';
import { MonthCalendar } from './components/MonthCalendar';
import { MoveOccurrenceModal } from './components/MoveOccurrenceModal';
import { PastDueModal } from './components/PastDueModal';
import { PeriodNavBar } from './components/PeriodNavBar';
import { PeriodSnapshotStrip } from './components/PeriodSnapshotStrip';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { SkipConfirmModal } from './components/SkipConfirmModal';
import { SwipePeriodPager } from './components/SwipePeriodPager';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TasksOverviewPanel } from './components/TasksOverviewPanel';
import { TodayFocusView } from './components/TodayFocusView';
import { WeeklyCalendar } from './components/WeeklyCalendar';
import { GITHUB_BUG_REPORT_URL } from './constants/links';
import {
  CURRENT_SCHEMA_VERSION,
  DISPLAY_VERSION,
  formatBuildDate,
} from './constants/version';
import {
  extractClassCode,
  formatCategoryShortName,
  getDefaultClassColor,
} from './data/seedData';
import { computeScheduleMetrics } from './engine/scheduler';
import { useAppNavigation } from './hooks/useAppNavigation';
import { useDailyDigestReminder } from './hooks/useDailyDigestReminder';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useScheduleStore } from './hooks/useScheduleStore';
import { useTodayIso } from './hooks/useTodayIso';
import type {
  CadenceType,
  OccurrenceStatus,
  TaskDefinition,
  TaskOccurrence,
} from './types/schedule';
import {
  addDays,
  addMonths,
  formatMonthYear,
  formatShortDate,
  getMonthDates,
  getMonthStart,
  getTodayISO,
  getWeekDates,
  getWeekStart,
  maxISO,
  minISO,
} from './utils/dates';
import { getLoadVisual } from './utils/loadGradient';
import {
  type AppMode,
  type PlanTabId,
  parseHomeModeHash,
  parseRouteHash,
  serializeHomeModeHash,
} from './utils/mobileRoute';
import { forceRefreshAppUpdate } from './utils/pwaUpdate';
import {
  decodeSharePackFromString,
  type SanitizedRoutinePack,
} from './utils/sharePack';
import { computeTaskAttentionMap, getOverdueOccurrences } from './utils/taskAttention';
import { computePeriodSnapshot } from './utils/taskHistory';
import { useThemePreference } from './utils/theme';

const AboutModal = React.lazy(() =>
  import('./components/AboutModal').then((m) => ({ default: m.AboutModal })),
);
const KeyboardShortcutsModal = React.lazy(() =>
  import('./components/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  })),
);
const OnboardingModal = React.lazy(() =>
  import('./components/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);
const OverviewInsightsPanel = React.lazy(() =>
  import('./components/OverviewInsightsPanel').then((m) => ({
    default: m.OverviewInsightsPanel,
  })),
);
const RebalanceDiffModal = React.lazy(() =>
  import('./components/RebalanceDiffModal').then((m) => ({
    default: m.RebalanceDiffModal,
  })),
);
const SettingsBackupModal = React.lazy(() =>
  import('./components/SettingsBackupModal').then((m) => ({
    default: m.SettingsBackupModal,
  })),
);
const SharePackImportModal = React.lazy(() =>
  import('./components/SharePackImportModal').then((m) => ({
    default: m.SharePackImportModal,
  })),
);
const TaskCatalogDrawer = React.lazy(() =>
  import('./components/TaskCatalogDrawer').then((m) => ({ default: m.TaskCatalogDrawer })),
);
const YearHeatmap = React.lazy(() =>
  import('./components/YearHeatmap').then((m) => ({ default: m.YearHeatmap })),
);

const PLAN_TABS: ReadonlyArray<{ id: PlanTabId; label: string }> = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'overview', label: 'Overview' },
];

export function App() {
  useThemePreference();

  const initialHomeMode = React.useMemo(
    () =>
      typeof window !== 'undefined' ? parseHomeModeHash(window.location.hash) : null,
    [],
  );

  const [selectedWeekStart, setSelectedWeekStart] = React.useState<string>(() =>
    getWeekStart(getTodayISO(), 1),
  );
  const [selectedMonthStart, setSelectedMonthStart] = React.useState<string>(() =>
    getMonthStart(getTodayISO()),
  );
  const [appMode, setAppMode] = React.useState<AppMode>(
    initialHomeMode?.mode ?? 'today',
  );
  const [planTab, setPlanTab] = React.useState<PlanTabId>(
    initialHomeMode?.planTab ?? 'week',
  );
  const [scrollToTodaySignal, setScrollToTodaySignal] = React.useState(0);
  const [isShortcutsOpen, setIsShortcutsOpen] = React.useState(false);
  const [isRebalanceDiffOpen, setIsRebalanceDiffOpen] = React.useState(false);
  const [incomingPack, setIncomingPack] = React.useState<SanitizedRoutinePack | null>(null);
  const [confirmDbReset, setConfirmDbReset] = React.useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState('');
  const [classFilter, setClassFilter] = React.useState<string>('ALL');
  const [cadenceFilter, setCadenceFilter] = React.useState<'ALL' | CadenceType>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | OccurrenceStatus>('ALL');
  const [showMobileFilters, setShowMobileFilters] = React.useState(false);

  const calendarSectionRef = React.useRef<HTMLElement | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const navActionsRef = React.useRef<{
    openMoveModal: (occ: TaskOccurrence, targetDate?: string) => void;
    openAddTask: () => void;
  }>({
    openMoveModal: () => {},
    openAddTask: () => {},
  });

  React.useEffect(() => {
    const syncFromHash = () => {
      const parsed = parseHomeModeHash(window.location.hash);
      if (!parsed) return;
      setAppMode(parsed.mode);
      if (parsed.mode === 'plan') {
        setPlanTab(parsed.planTab);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const store = useScheduleStore({
    onInitialPeriod: (weekStart, monthStart) => {
      setSelectedWeekStart(weekStart);
      setSelectedMonthStart(monthStart);
    },
    onSyncPeriodForSettings: (weekStart, monthStart) => {
      setSelectedWeekStart(weekStart);
      if (monthStart) setSelectedMonthStart(monthStart);
    },
    onOpenMoveModal: (occ, targetDate) =>
      navActionsRef.current.openMoveModal(occ, targetDate),
    onOpenAddTask: () => navActionsRef.current.openAddTask(),
  });

  const nav = useAppNavigation({
    tasks: store.tasks,
    occurrences: store.occurrences,
    isOnboardingOpen: store.isOnboardingOpen,
  });

  React.useEffect(() => {
    navActionsRef.current = {
      openMoveModal: nav.openMoveModal,
      openAddTask: nav.openAddTask,
    };
  }, [nav.openMoveModal, nav.openAddTask]);

  const {
    classes,
    tasks,
    occurrences,
    scheduleOccurrences,
    settings,
    undoStack,
    toast,
    showToast,
  } = store;

  React.useEffect(() => {
    const readPackFromHash = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#/import-pack')) return;
      const queryIdx = hash.indexOf('?');
      if (queryIdx === -1) return;
      const params = new URLSearchParams(hash.slice(queryIdx + 1));
      const encoded = params.get('pack');
      if (!encoded) return;
      try {
        const decoded = decodeSharePackFromString(encoded);
        setIncomingPack(decoded);
      } catch {
        showToast('Could not read the shared routine pack link.', 'warning');
        window.history.replaceState(null, '', '#/');
      }
    };
    readPackFromHash();
    window.addEventListener('hashchange', readPackFromHash);
    return () => window.removeEventListener('hashchange', readPackFromHash);
  }, [showToast]);

  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const distinctClasses = React.useMemo(() => {
    const metaByCode = new Map(classes.map((c) => [c.classCode, c]));
    return Array.from(
      new Set([
        ...classes.map((c) => c.classCode),
        ...tasks.map((t) => t.classCode || extractClassCode(t.id)),
      ]),
    ).sort((a, b) =>
      formatCategoryShortName(metaByCode.get(a), a).localeCompare(
        formatCategoryShortName(metaByCode.get(b), b),
      ),
    );
  }, [classes, tasks]);

  React.useEffect(() => {
    if (classFilter !== 'ALL' && !distinctClasses.includes(classFilter)) {
      setClassFilter('ALL');
    }
  }, [classFilter, distinctClasses]);

  const filteredOccurrences = React.useMemo(() => {
    if (appMode !== 'plan' || (planTab !== 'week' && planTab !== 'month')) {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return occurrences.filter((occ) => {
      const t = taskMap.get(occ.taskId);
      if (!t) return false;
      if (classFilter !== 'ALL' && t.classCode !== classFilter) return false;
      if (cadenceFilter !== 'ALL' && t.cadenceType !== cadenceFilter) return false;
      if (statusFilter !== 'ALL' && occ.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.id} ${t.label} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [appMode, planTab, occurrences, taskMap, classFilter, cadenceFilter, statusFilter, searchQuery]);

  const filteredScheduleOccurrences = React.useMemo(() => {
    if (appMode !== 'plan' || planTab !== 'overview') {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return scheduleOccurrences.filter((occ) => {
      const t = taskMap.get(occ.taskId);
      if (!t) return false;
      if (classFilter !== 'ALL' && t.classCode !== classFilter) return false;
      if (cadenceFilter !== 'ALL' && t.cadenceType !== cadenceFilter) return false;
      if (statusFilter !== 'ALL' && occ.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.id} ${t.label} ${t.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    appMode,
    planTab,
    scheduleOccurrences,
    taskMap,
    classFilter,
    cadenceFilter,
    statusFilter,
    searchQuery,
  ]);

  const metrics = React.useMemo(() => {
    if (appMode !== 'plan' || planTab !== 'overview') {
      return {
        fourWeekOverlaps: 0,
        fourWeekWithAnyOverlap: 0,
        cooldownViolations: 0,
        peakDailyLoad: 0,
        peakDailyTasks: 0,
        totalActiveOccurrences: 0,
      };
    }
    return computeScheduleMetrics(scheduleOccurrences, tasks);
  }, [appMode, planTab, scheduleOccurrences, tasks]);

  const completedCount = React.useMemo(() => {
    if (appMode !== 'plan' || planTab !== 'overview') return 0;
    return scheduleOccurrences.filter(
      (o) => o.status === 'completed' && taskMap.has(o.taskId),
    ).length;
  }, [appMode, planTab, scheduleOccurrences, taskMap]);

  const todayIso = useTodayIso();

  const currentWeekSnapshot = React.useMemo(() => {
    if (appMode !== 'plan' || planTab !== 'week' || !selectedWeekStart || !settings) {
      return computePeriodSnapshot([], [], taskMap, 1, todayIso);
    }
    return computePeriodSnapshot(
      getWeekDates(selectedWeekStart),
      scheduleOccurrences,
      taskMap,
      settings.weeklyCapacityPoints,
      todayIso,
      settings.blackoutWindows,
    );
  }, [appMode, planTab, selectedWeekStart, settings, scheduleOccurrences, taskMap, todayIso]);

  const currentMonthSnapshot = React.useMemo(() => {
    if (appMode !== 'plan' || planTab !== 'month' || !selectedMonthStart || !settings) {
      return computePeriodSnapshot([], [], taskMap, 1, todayIso);
    }
    const monthDates = getMonthDates(selectedMonthStart);
    const targetPoints = Math.max(
      1,
      Math.round((settings.weeklyCapacityPoints * monthDates.length) / 7),
    );
    return computePeriodSnapshot(
      monthDates,
      scheduleOccurrences,
      taskMap,
      targetPoints,
      todayIso,
      settings.blackoutWindows,
    );
  }, [appMode, planTab, selectedMonthStart, settings, scheduleOccurrences, taskMap, todayIso]);

  const overdueOccurrences = React.useMemo(
    () =>
      getOverdueOccurrences(
        scheduleOccurrences,
        todayIso,
        settings?.blackoutWindows,
      ).filter((o) => taskMap.has(o.taskId)),
    [scheduleOccurrences, todayIso, settings?.blackoutWindows, taskMap],
  );
  const taskAttentionMap = React.useMemo(
    () =>
      computeTaskAttentionMap(
        tasks,
        scheduleOccurrences,
        todayIso,
        settings?.blackoutWindows,
      ),
    [tasks, scheduleOccurrences, todayIso, settings?.blackoutWindows],
  );
  useDailyDigestReminder({
    reminders: settings?.reminders,
    todayIso,
    tasks,
    occurrences: scheduleOccurrences,
    overdueCount: overdueOccurrences.length,
  });
  const atRiskTasks = React.useMemo(
    () =>
      tasks
        .filter((t) => t.isActive)
        .map((task) => ({ task, attention: taskAttentionMap.get(task.id) }))
        .filter(
          (
            item,
          ): item is {
            task: TaskDefinition;
            attention: NonNullable<typeof item.attention>;
          } => Boolean(item.attention?.isAtRisk),
        ),
    [tasks, taskAttentionMap],
  );

  const syncModeHash = React.useCallback((nextMode: AppMode, nextPlanTab: PlanTabId) => {
    if (typeof window === 'undefined') return;
    if (window.location.hash.startsWith('#/import-pack')) return;
    if (parseRouteHash(window.location.hash).kind !== 'home') return;
    const nextHash = serializeHomeModeHash(nextMode, nextPlanTab);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(window.history.state, '', nextHash);
    }
  }, []);

  const switchAppMode = React.useCallback(
    (nextMode: AppMode, nextPlanTab?: PlanTabId) => {
      const targetTab = nextPlanTab ?? planTab;
      if (nextMode === 'plan' && nextPlanTab) {
        setPlanTab(nextPlanTab);
      }
      setAppMode(nextMode);
      syncModeHash(nextMode, targetTab);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [planTab, syncModeHash],
  );

  const anyOverlayOpen =
    store.isOnboardingOpen ||
    isShortcutsOpen ||
    isRebalanceDiffOpen ||
    Boolean(incomingPack) ||
    nav.catalogOpen ||
    nav.addOpen ||
    nav.settingsOpen ||
    nav.aboutOpen ||
    nav.pastDueOpen ||
    Boolean(nav.activeTask) ||
    Boolean(nav.activeMoveTarget) ||
    Boolean(nav.activeSkipTarget);

  useKeyboardShortcuts({
    disabled: store.loading || !settings || anyOverlayOpen,
    onAddTask: () => nav.openAddTask(),
    onToggleMode: () => {
      switchAppMode(appMode === 'today' ? 'plan' : 'today');
    },
    onJumpToday: () => {
      if (!settings) return;
      if (appMode === 'plan' && (planTab === 'week' || planTab === 'month')) {
        const end = addDays(settings.horizonStartDate, settings.horizonDays - 1);
        const today = minISO(maxISO(todayIso, settings.horizonStartDate), end);
        setSelectedWeekStart(getWeekStart(today, settings.weekStartsOn));
        setSelectedMonthStart(getMonthStart(today));
        setScrollToTodaySignal((n) => n + 1);
      } else {
        switchAppMode('today');
      }
    },
    onPrevPeriod: () => {
      if (!settings || appMode !== 'plan') return;
      if (planTab === 'week') {
        const prev = addDays(selectedWeekStart, -7);
        if (prev >= getWeekStart(settings.horizonStartDate, settings.weekStartsOn)) {
          setSelectedWeekStart(prev);
          setSelectedMonthStart(getMonthStart(addDays(prev, 3)));
        }
      } else if (planTab === 'month') {
        const prev = addMonths(selectedMonthStart, -1);
        if (prev >= getMonthStart(settings.horizonStartDate)) {
          setSelectedMonthStart(prev);
          setSelectedWeekStart(getWeekStart(prev, settings.weekStartsOn));
        }
      }
    },
    onNextPeriod: () => {
      if (!settings || appMode !== 'plan') return;
      const end = addDays(settings.horizonStartDate, settings.horizonDays - 1);
      if (planTab === 'week') {
        const next = addDays(selectedWeekStart, 7);
        if (next <= getWeekStart(end, settings.weekStartsOn)) {
          setSelectedWeekStart(next);
          setSelectedMonthStart(getMonthStart(addDays(next, 3)));
        }
      } else if (planTab === 'month') {
        const next = addMonths(selectedMonthStart, 1);
        if (next <= getMonthStart(end)) {
          setSelectedMonthStart(next);
          setSelectedWeekStart(getWeekStart(next, settings.weekStartsOn));
        }
      }
    },
    onFocusSearch: () => {
      if (appMode !== 'plan') {
        switchAppMode('plan', 'tasks');
      }
      setShowMobileFilters(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    },
    onUndo: () => {
      if (undoStack.length > 0) void store.handleUndo();
    },
    onOpenHelp: () => setIsShortcutsOpen(true),
  });

  if (store.loadError) {
    const { kind, message, technicalDetail } = store.loadError;
    const title =
      kind === 'version-mismatch'
        ? 'App update required'
        : kind === 'blocked'
          ? 'Browser storage is busy'
          : 'Could not open local schedule';

    return (
      <div className="min-h-screen bg-[var(--rs-canvas)] text-[var(--rs-ink)]">
        <PwaUpdateBanner />
        <main className="flex min-h-screen items-center justify-center p-4">
          <div
            role="alert"
            className="rs-panel w-full max-w-md space-y-4 rounded-2xl border-[var(--rs-danger-border)] p-6 shadow-[var(--rs-shadow-lg)]"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)]">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-[var(--rs-ink)]">{title}</h1>
                <p className="mt-1 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                  {message}
                </p>
              </div>
            </div>

            {technicalDetail && (
              <details className="rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2 text-[11px] text-[var(--rs-ink-secondary)]">
                <summary className="cursor-pointer font-semibold text-[var(--rs-ink)]">
                  Technical details ({DISPLAY_VERSION} · Schema v{CURRENT_SCHEMA_VERSION})
                </summary>
                <pre className="mt-1.5 max-h-24 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-[var(--rs-ink-secondary)]">
                  {technicalDetail}
                </pre>
              </details>
            )}

            <div className="flex flex-wrap gap-2">
              {(kind === 'version-mismatch' || kind === 'storage-error') && (
                <button
                  type="button"
                  onClick={() => {
                    void forceRefreshAppUpdate();
                  }}
                  className="rs-btn-primary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Update &amp; Reload
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setConfirmDbReset(false);
                  store.retryLoad();
                }}
                className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                Retry
              </button>

              <a
                href={GITHUB_BUG_REPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--rs-danger-ink)] hover:bg-[var(--rs-danger-hover)]"
              >
                <Bug className="h-4 w-4" aria-hidden="true" />
                Report Bug
              </a>
            </div>

            {kind === 'storage-error' && (
              <div className="border-t border-[var(--rs-border)] pt-3">
                {!confirmDbReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDbReset(true)}
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-danger-ink)] hover:bg-[var(--rs-danger-hover)]"
                  >
                    Reset Local Storage
                  </button>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-[var(--rs-danger-ink)]">
                      This clears local browser storage for Recurring Schedule and starts
                      fresh. Exported JSON backups are not affected.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDbReset(false);
                          void store.handleResetCorruptedDatabase();
                        }}
                        className="rs-btn-danger inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        Confirm Reset Local Storage
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDbReset(false)}
                        className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  if (store.loading || !settings) {
    return (
      <div className="min-h-screen bg-[var(--rs-canvas)] text-[var(--rs-ink)]">
        <PwaUpdateBanner />

        {/* Layout-matched sticky header so app chrome never flashes on hydrate */}
        <header
          className="sticky top-0 z-30 border-b border-[var(--rs-border)] backdrop-blur-xs"
          style={{ backgroundColor: 'var(--rs-header-glass)' }}
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--rs-accent)] text-[var(--rs-accent-ink)] shadow-[var(--rs-shadow-xs)] sm:h-9 sm:w-9">
                <Calendar className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="sr-only truncate text-base font-semibold tracking-tight text-[var(--rs-ink)] sm:not-sr-only">
                  Recurring Schedule
                </span>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-1"
            >
              <span
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                  appMode === 'today'
                    ? 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink)] shadow-[var(--rs-shadow-xs)]'
                    : 'border-transparent text-[var(--rs-ink-secondary)]'
                }`}
              >
                <Sun
                  className={`h-3.5 w-3.5 ${
                    appMode === 'today' ? 'text-[var(--rs-accent-text)]' : ''
                  }`}
                />
                <span>Today</span>
              </span>
              <span
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                  appMode === 'plan'
                    ? 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink)] shadow-[var(--rs-shadow-xs)]'
                    : 'border-transparent text-[var(--rs-ink-secondary)]'
                }`}
              >
                <CalendarRange
                  className={`h-3.5 w-3.5 ${
                    appMode === 'plan' ? 'text-[var(--rs-accent-text)]' : ''
                  }`}
                />
                <span>Plan</span>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2" aria-hidden="true">
              <span className="rs-btn-secondary inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg p-2 opacity-50 sm:min-h-9 sm:min-w-9">
                <Settings className="h-4 w-4" />
              </span>
            </div>
          </div>
        </header>

        <main
          aria-busy="true"
          className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-6"
        >
          <span role="status" className="sr-only">
            Loading your schedule...
          </span>

          {store.loadSlowOrBlocked && (
            <div
              role="status"
              aria-live="polite"
              className="rs-panel space-y-3 rounded-2xl border-[var(--rs-warning-border)] p-4 text-left"
            >
              <div className="flex items-start gap-2 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] p-2.5 text-xs text-[var(--rs-warning-ink)]">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Taking longer than usual — another open tab may still be using an
                  older version of Recurring Schedule. Close other tabs for this site,
                  or refresh below.
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={store.retryLoad}
                  className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void forceRefreshAppUpdate();
                  }}
                  className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh App Cache &amp; Reload
                </button>
              </div>
            </div>
          )}

          {appMode === 'plan' ? (
            <div className="space-y-4" aria-hidden="true">
              <div className="rs-panel space-y-3.5 rounded-2xl p-3.5 sm:p-5">
                <div className="rs-skeleton h-11 w-full rounded-xl sm:w-80" />
                <div className="border-t border-[var(--rs-border)] pt-3.5">
                  <div className="rs-skeleton h-6 w-48 rounded-md" />
                  <div className="rs-skeleton mt-2 h-3.5 w-64 max-w-full rounded" />
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-[var(--rs-border)] pt-3 sm:grid-cols-4">
                  <div className="rs-skeleton h-10 rounded-lg" />
                  <div className="rs-skeleton h-10 rounded-lg" />
                  <div className="rs-skeleton h-10 rounded-lg" />
                  <div className="rs-skeleton h-10 rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="rs-panel min-h-[260px] overflow-hidden rounded-xl"
                  >
                    <div className="border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-2.5">
                      <div className="rs-skeleton h-4 w-24 rounded" />
                      <div className="rs-skeleton mt-2 h-1.5 w-full rounded" />
                      <div className="rs-skeleton mt-2 h-3.5 w-32 rounded" />
                    </div>
                    <div className="space-y-2 p-2">
                      <div className="rs-skeleton h-24 rounded-lg" />
                      <div className="rs-skeleton h-24 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6" aria-hidden="true">
              <div className="rs-panel rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-2">
                    <div className="rs-skeleton h-7 w-52 rounded-md" />
                    <div className="rs-skeleton h-4 w-36 rounded" />
                  </div>
                  <div className="w-full space-y-2 sm:w-64">
                    <div className="flex justify-between">
                      <div className="rs-skeleton h-3.5 w-14 rounded" />
                      <div className="rs-skeleton h-3.5 w-24 rounded" />
                    </div>
                    <div className="rs-skeleton h-2 w-full rounded" />
                  </div>
                </div>
              </div>
              <div className="space-y-2.5">
                <div className="rs-skeleton h-3.5 w-28 rounded" />
                {[0, 1].map((i) => (
                  <div key={i} className="rs-panel rounded-xl p-4">
                    <div className="flex items-start gap-3">
                      <div className="rs-skeleton h-10 w-10 shrink-0 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <div className="rs-skeleton h-5 w-44 rounded" />
                        <div className="flex gap-1.5">
                          <div className="rs-skeleton h-5 w-16 rounded-full" />
                          <div className="rs-skeleton h-5 w-24 rounded-full" />
                        </div>
                        <div className="flex gap-1.5 pt-1">
                          <div className="rs-skeleton h-10 w-28 rounded-lg" />
                          <div className="rs-skeleton h-10 w-20 rounded-lg" />
                          <div className="rs-skeleton h-10 w-16 rounded-lg" />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  const weekEnd = addDays(selectedWeekStart, 6);
  const activeSnapshot =
    planTab === 'week' ? currentWeekSnapshot : currentMonthSnapshot;
  const activeWorkload =
    planTab === 'week'
      ? {
          title: "This week's workload",
          count: currentWeekSnapshot.total,
          points: currentWeekSnapshot.points,
          targetPoints: currentWeekSnapshot.targetPoints,
          fourWeekCount: currentWeekSnapshot.fourWeekTotal,
        }
      : {
          title: "This month's workload",
          count: currentMonthSnapshot.total,
          points: currentMonthSnapshot.points,
          targetPoints: currentMonthSnapshot.targetPoints,
          fourWeekCount: currentMonthSnapshot.fourWeekTotal,
        };
  const weekVisual = getLoadVisual(activeWorkload.points, activeWorkload.targetPoints);
  const horizonEnd = addDays(settings.horizonStartDate, settings.horizonDays - 1);
  const firstWeek = getWeekStart(settings.horizonStartDate, settings.weekStartsOn);
  const lastWeek = getWeekStart(horizonEnd, settings.weekStartsOn);
  const firstMonth = getMonthStart(settings.horizonStartDate);
  const lastMonth = getMonthStart(horizonEnd);
  const periodLabel =
    planTab === 'week'
      ? `${formatShortDate(selectedWeekStart)} – ${formatShortDate(weekEnd)}`
      : formatMonthYear(selectedMonthStart);
  const periodSubtitle =
    planTab === 'week'
      ? 'Drag tasks between days or tap any card for date actions & history.'
      : 'Compact daily overview. Tap any task for date actions, Move, Pin, or history.';
  const disablePrevPeriod =
    planTab === 'week'
      ? selectedWeekStart <= firstWeek
      : selectedMonthStart <= firstMonth;
  const disableNextPeriod =
    planTab === 'week'
      ? selectedWeekStart >= lastWeek
      : selectedMonthStart >= lastMonth;

  const selectWeek = (weekStart: string) => {
    setSelectedWeekStart(weekStart);
    setSelectedMonthStart(getMonthStart(addDays(weekStart, 3)));
  };
  const selectMonth = (monthStart: string) => {
    const normalizedMonth = getMonthStart(monthStart);
    setSelectedMonthStart(normalizedMonth);
    setSelectedWeekStart(getWeekStart(normalizedMonth, settings.weekStartsOn));
  };
  const scrollToCalendarTop = () => {
    calendarSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const handlePrevPeriod = (fromBottom = false) => {
    if (planTab === 'week') selectWeek(addDays(selectedWeekStart, -7));
    else selectMonth(addMonths(selectedMonthStart, -1));
    if (fromBottom) scrollToCalendarTop();
  };
  const handleNextPeriod = (fromBottom = false) => {
    if (planTab === 'week') selectWeek(addDays(selectedWeekStart, 7));
    else selectMonth(addMonths(selectedMonthStart, 1));
    if (fromBottom) scrollToCalendarTop();
  };
  const prevWeekStart = addDays(selectedWeekStart, -7);
  const nextWeekStart = addDays(selectedWeekStart, 7);
  const prevMonthStart = addMonths(selectedMonthStart, -1);
  const nextMonthStart = addMonths(selectedMonthStart, 1);
  const handleSwipedPeriod = (direction: 'prev' | 'next') => {
    if (direction === 'prev') handlePrevPeriod(false);
    else handleNextPeriod(false);
  };
  const jumpToToday = (fromBottom = false) => {
    const targetToday = minISO(maxISO(todayIso, settings.horizonStartDate), horizonEnd);
    setSelectedWeekStart(getWeekStart(targetToday, settings.weekStartsOn));
    setSelectedMonthStart(getMonthStart(targetToday));
    setScrollToTodaySignal((n) => n + 1);
    if (fromBottom && (planTab !== 'month' || targetToday !== todayIso)) {
      scrollToCalendarTop();
    }
  };

  const selectPlanTab = (nextTab: PlanTabId) => {
    if (nextTab === 'week') {
      const selectedWeekEnd = addDays(selectedWeekStart, 6);
      const selectedMonthEnd = addDays(addMonths(selectedMonthStart, 1), -1);
      if (
        selectedWeekStart > selectedMonthEnd ||
        selectedWeekEnd < selectedMonthStart
      ) {
        selectWeek(getWeekStart(selectedMonthStart, settings.weekStartsOn));
      }
    } else if (nextTab === 'month') {
      const selectedWeekEnd = addDays(selectedWeekStart, 6);
      if (selectedWeekStart <= todayIso && todayIso <= selectedWeekEnd) {
        setSelectedMonthStart(getMonthStart(todayIso));
      } else {
        setSelectedMonthStart(getMonthStart(addDays(selectedWeekStart, 3)));
      }
    }
    setPlanTab(nextTab);
    syncModeHash('plan', nextTab);
  };

  const handleTablistKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = PLAN_TABS.findIndex((t) => t.id === planTab);
    if (currentIdx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % PLAN_TABS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (currentIdx - 1 + PLAN_TABS.length) % PLAN_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = PLAN_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = PLAN_TABS[nextIdx];
      selectPlanTab(targetTab.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const activeFilterCount =
    (classFilter !== 'ALL' ? 1 : 0) +
    (cadenceFilter !== 'ALL' ? 1 : 0) +
    (planTab !== 'tasks' && statusFilter !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const showPlanPeriodNav =
    appMode === 'plan' && (planTab === 'week' || planTab === 'month');

  return (
    <div className="min-h-screen bg-[var(--rs-canvas)] text-[var(--rs-ink)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <PwaUpdateBanner />

      {/* Global Toast Notification (visible on both home and mobile pages) */}
      {toast && (
        <div
          role="status"
          className={`fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-[var(--rs-shadow-lg)] sm:inset-x-auto sm:top-20 sm:right-6 sm:bottom-auto ${
            toast.tone === 'success'
              ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]'
              : toast.tone === 'warning'
                ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
                : 'border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]'
          }`}
        >
          <span className="min-w-0 flex-1">{toast.text}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {toast.hasDiff && store.lastRebalanceDiff && (
              <button
                type="button"
                onClick={() => setIsRebalanceDiffOpen(true)}
                className="cursor-pointer rounded-md border border-current/20 bg-[var(--rs-surface)] px-2.5 py-1 font-semibold underline hover:opacity-90"
              >
                See what changed
              </button>
            )}
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={store.handleUndo}
                aria-label={`Undo: ${undoStack[0].label}`}
                className="cursor-pointer rounded-md border border-current/20 bg-[var(--rs-surface)] px-2.5 py-1 font-semibold underline hover:opacity-90"
              >
                Undo
              </button>
            )}
          </div>
        </div>
      )}

      <div className={nav.showHomeShell && !(nav.isMobile && Boolean(incomingPack)) ? '' : 'hidden'}>
        {/* Top Application Bar */}
        <header
          className="sticky top-0 z-30 border-b border-[var(--rs-border)] backdrop-blur-xs"
          style={{ backgroundColor: 'var(--rs-header-glass)' }}
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--rs-accent)] text-[var(--rs-accent-ink)] shadow-[var(--rs-shadow-xs)] sm:h-9 sm:w-9">
                <Calendar className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-[var(--rs-ink)]">
                  <span className="sr-only sm:not-sr-only">Recurring Schedule</span>
                </h1>
                {appMode === 'plan' && (
                  <div className="hidden flex-wrap items-center gap-2 text-xs text-[var(--rs-ink-muted)] lg:flex">
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--rs-success-ink)]">
                      <Database className="h-3 w-3" aria-hidden="true" />
                      Saved in this browser
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatShortDate(settings.horizonStartDate)} –{' '}
                      {formatShortDate(horizonEnd)} ({settings.horizonDays}d)
                    </span>
                  </div>
                )}
              </div>
            </div>

            <nav
              aria-label="App mode"
              className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-1"
            >
              <button
                type="button"
                aria-pressed={appMode === 'today'}
                onClick={() => switchAppMode('today')}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                  appMode === 'today'
                    ? 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink)] shadow-[var(--rs-shadow-xs)]'
                    : 'border-transparent text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]'
                }`}
              >
                <Sun
                  className={`h-3.5 w-3.5 ${
                    appMode === 'today' ? 'text-[var(--rs-accent-text)]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Today</span>
              </button>
              <button
                type="button"
                aria-pressed={appMode === 'plan'}
                onClick={() => switchAppMode('plan')}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                  appMode === 'plan'
                    ? 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink)] shadow-[var(--rs-shadow-xs)]'
                    : 'border-transparent text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]'
                }`}
              >
                <CalendarRange
                  className={`h-3.5 w-3.5 ${
                    appMode === 'plan' ? 'text-[var(--rs-accent-text)]' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Plan</span>
              </button>
            </nav>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={store.handleUndo}
                title={
                  undoStack.length > 0
                    ? `Undo: ${undoStack[0].label}`
                    : 'Nothing to undo'
                }
                aria-label="Undo last change"
                className="rs-btn-secondary hidden min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:inline-flex sm:min-h-9 sm:min-w-0 sm:px-3 sm:py-2"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Undo</span>
              </button>

              <button
                type="button"
                onClick={nav.openSettings}
                className="rs-btn-secondary relative inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg p-2 sm:min-h-9 sm:min-w-9"
                title={
                  store.changesSinceBackup >= 20
                    ? `Settings and backup (${store.changesSinceBackup} changes since last backup)`
                    : 'Settings and backup'
                }
                aria-label={
                  store.changesSinceBackup >= 20
                    ? `Settings and backup — ${store.changesSinceBackup} changes since backup`
                    : 'Settings and backup'
                }
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                {store.changesSinceBackup >= 20 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[var(--rs-surface)] bg-[var(--rs-warning-solid)]"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="rs-hydrate-in mx-auto max-w-[1440px] space-y-4 px-3 py-4 focus:outline-none sm:space-y-5 sm:px-6 sm:py-6"
        >
          {tasks.length === 0 ? (
            <EmptyScheduleState
              onAddFirstTask={nav.openAddTask}
              onSelectStarterPack={(packId) =>
                void store.handleApplyStarterPack(packId, 'replace')
              }
            />
          ) : appMode === 'today' ? (
            <>
              {atRiskTasks.length > 0 && overdueOccurrences.length === 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-4 py-2.5 text-xs text-[var(--rs-warning-ink)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="font-semibold">Attention needed</span>
                    <span className="rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-danger-ink)]">
                      {atRiskTasks.length} missed 3+ times in a row
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={nav.openPastDue}
                    className="cursor-pointer rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                  >
                    Review &amp; Catch Up
                  </button>
                </div>
              )}

              {undoStack.length > 0 && !toast && (
                <div className="flex justify-end sm:hidden">
                  <button
                    type="button"
                    onClick={store.handleUndo}
                    aria-label={`Undo: ${undoStack[0].label}`}
                    title={`Undo: ${undoStack[0].label}`}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-accent-soft-ink)] hover:bg-[var(--rs-accent-soft-hover)]"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                </div>
              )}

              <TodayFocusView
                todayIso={todayIso}
                occurrences={occurrences}
                overdueOccurrences={overdueOccurrences}
                tasks={tasks}
                classes={classes}
                settings={settings}
                taskAttentionMap={taskAttentionMap}
                onToggleComplete={store.handleToggleComplete}
                onToggleChecklistItem={store.handleToggleChecklistItem}
                onRequestSkip={nav.openSkipModal}
                onOpenMoveModal={(occ) => nav.openMoveModal(occ)}
                onSelectTask={nav.openTaskDetail}
                onOpenPastDue={nav.openPastDue}
                onOpenPlan={(tab) => switchAppMode('plan', tab ?? 'week')}
              />
            </>
          ) : (
            <>
              {(overdueOccurrences.length > 0 || atRiskTasks.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-4 py-2.5 text-xs text-[var(--rs-warning-ink)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="font-semibold">
                      {overdueOccurrences.length > 0
                        ? `${overdueOccurrences.length} past-due ${
                            overdueOccurrences.length === 1 ? 'task' : 'tasks'
                          }`
                        : 'Attention needed'}
                    </span>
                    {atRiskTasks.length > 0 && (
                      <span className="rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-danger-ink)]">
                        {atRiskTasks.length} missed 3+ times in a row
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={nav.openPastDue}
                    className="cursor-pointer rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                  >
                    Review &amp; Catch Up
                  </button>
                </div>
              )}

              <section
                ref={calendarSectionRef}
                className="rs-panel rs-surface-card scroll-mt-20 space-y-3.5 rounded-2xl p-3.5 sm:p-5"
              >
                {/* Row 1: Plan tabs + Planning Actions toolbar */}
                <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div
                    role="tablist"
                    aria-label="Schedule view"
                    onKeyDown={handleTablistKeyDown}
                    className="flex w-full flex-nowrap overflow-x-auto rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-1 sm:inline-flex sm:w-auto sm:shrink-0"
                  >
                    {PLAN_TABS.map((tab, idx) => {
                      const selected = planTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          ref={(el) => {
                            tabRefs.current[idx] = el;
                          }}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          tabIndex={selected ? 0 : -1}
                          onClick={() => selectPlanTab(tab.id)}
                          className={`min-h-10 flex-1 shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap sm:min-h-10 sm:flex-none sm:px-4 ${
                            selected
                              ? 'bg-[var(--rs-surface)] text-[var(--rs-accent-text)] shadow-[var(--rs-shadow-xs)]'
                              : 'text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={nav.openAddTask}
                      aria-label="Add task"
                      className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sm:hidden">Add</span>
                      <span className="hidden sm:inline">Add Task</span>
                    </button>

                    <button
                      type="button"
                      onClick={nav.openCatalog}
                      className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <Layers className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]" aria-hidden="true" />
                      <span>Categories</span>
                    </button>

                    <button
                      type="button"
                      onClick={store.handleRebalanceFromToday}
                      aria-label="Rebalance upcoming tasks"
                      title="Rebalance upcoming tasks"
                      className="rs-btn-secondary inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--rs-accent-text)]" aria-hidden="true" />
                      <span className="hidden lg:inline">Rebalance</span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Period navigation & inline EffortGauge (Week / Month only) */}
                {showPlanPeriodNav && (
                  <div className="flex flex-col gap-3 border-t border-[var(--rs-border)] pt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <PeriodNavBar
                      mode={planTab === 'week' ? 'week' : 'month'}
                      label={periodLabel}
                      subtitle={periodSubtitle}
                      disablePrev={disablePrevPeriod}
                      disableNext={disableNextPeriod}
                      onPrev={() => handlePrevPeriod(false)}
                      onToday={() => jumpToToday(false)}
                      onNext={() => handleNextPeriod(false)}
                      hideControlsOnMobile
                    />

                    <div className="hidden w-[272px] shrink-0 flex-col gap-1.5 sm:flex sm:border-l sm:border-[var(--rs-border)] sm:pl-5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--rs-ink-secondary)]">
                          {activeWorkload.title}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
                        >
                          {weekVisual.label}
                        </span>
                      </div>
                      <EffortGauge
                        points={activeWorkload.points}
                        capacity={activeWorkload.targetPoints}
                        label={activeWorkload.title}
                        size="md"
                        maxSegments={12}
                      />
                      <div className="tabular-nums flex justify-between text-[11px] font-medium text-[var(--rs-ink-muted)]">
                        <span>
                          {activeWorkload.count} tasks · {activeWorkload.points}/
                          {activeWorkload.targetPoints} pts
                        </span>
                        <span>{activeWorkload.fourWeekCount} 4-week</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Row 3: Filter Toggle, Clear Shortcut & Mobile Persistent Undo */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rs-border)] pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowMobileFilters((v) => !v)}
                      aria-expanded={showMobileFilters}
                      className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    >
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]"
                        aria-hidden="true"
                      />
                      <span>Filters</span>
                      {activeFilterCount > 0 && (
                        <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-accent-ink)]">
                          {activeFilterCount}
                        </span>
                      )}
                    </button>

                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setClassFilter('ALL');
                          setCadenceFilter('ALL');
                          setStatusFilter('ALL');
                          setSearchQuery('');
                        }}
                        className="rs-btn-ghost inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1 text-xs font-semibold"
                      >
                        Clear
                      </button>
                    )}

                    {undoStack.length > 0 && !toast && (
                      <button
                        type="button"
                        onClick={store.handleUndo}
                        aria-label={`Undo: ${undoStack[0].label}`}
                        title={`Undo: ${undoStack[0].label}`}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-accent-soft-ink)] hover:bg-[var(--rs-accent-soft-hover)] sm:hidden"
                      >
                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Undo</span>
                      </button>
                    )}
                  </div>
                  {showPlanPeriodNav && (
                    <span className="tabular-nums text-xs font-medium text-[var(--rs-ink-muted)] sm:hidden">
                      {activeWorkload.count} tasks · {activeWorkload.points}/
                      {activeWorkload.targetPoints} pts
                    </span>
                  )}
                </div>

                {/* Search & Category/Frequency/Status Filters */}
                {showMobileFilters && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--rs-border)] pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setClassFilter('ALL')}
                        className={`min-h-8 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                          classFilter === 'ALL'
                            ? 'border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]'
                            : 'border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-hover)]'
                        }`}
                      >
                        All categories
                      </button>
                      {distinctClasses.map((code) => {
                        const cls = classes.find((c) => c.classCode === code);
                        const color = cls?.colorHex ?? getDefaultClassColor(code);
                        const active = classFilter === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setClassFilter(code)}
                            className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                              active
                                ? 'border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]'
                                : 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)]'
                            }`}
                          >
                            <span
                              className="h-2 w-2 rounded-full ring-1 ring-black/10"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            {formatCategoryShortName(cls, code)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                      <div className="relative col-span-2 sm:col-span-1">
                        <Search
                          className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--rs-ink-muted)] sm:top-2"
                          aria-hidden="true"
                        />
                        <input
                          ref={searchInputRef}
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search tasks (press /)"
                          aria-label="Search tasks"
                          className="rs-input w-full rounded-lg py-2 pr-2.5 pl-8 text-base sm:w-48 sm:py-1.5 sm:text-xs"
                        />
                      </div>

                      <select
                        aria-label="Filter by frequency"
                        value={cadenceFilter}
                        onChange={(e) =>
                          setCadenceFilter(e.target.value as 'ALL' | CadenceType)
                        }
                        className={`rs-input ${
                          planTab === 'tasks' ? 'col-span-2 sm:col-span-1' : ''
                        } w-full rounded-lg px-2.5 py-2 text-base font-medium sm:w-auto sm:py-1.5 sm:text-xs`}
                      >
                        <option value="ALL">All frequencies</option>
                        <option value="every_4_weeks">Every 4 Weeks</option>
                        <option value="weekly">Weekly</option>
                        <option value="biweekly">Biweekly</option>
                        <option value="every_n_days">Every N Days</option>
                        <option value="monthly">Monthly</option>
                        <option value="quarterly">Quarterly</option>
                        <option value="semi_annual">Semi-Annual</option>
                        <option value="annual">Annual</option>
                      </select>

                      {planTab !== 'tasks' && (
                        <select
                          aria-label="Filter by status"
                          value={statusFilter}
                          onChange={(e) =>
                            setStatusFilter(e.target.value as 'ALL' | OccurrenceStatus)
                          }
                          className="rs-input w-full rounded-lg px-2.5 py-2 text-base font-medium sm:w-auto sm:py-1.5 sm:text-xs"
                        >
                          <option value="ALL">All Statuses</option>
                          <option value="pending">To do</option>
                          <option value="completed">Done</option>
                          <option value="skipped">Skipped</option>
                        </select>
                      )}
                    </div>
                  </div>
                )}

                {showPlanPeriodNav && (
                  <PeriodSnapshotStrip
                    mode={planTab === 'week' ? 'week' : 'month'}
                    metrics={activeSnapshot}
                  />
                )}
              </section>

              {planTab === 'week' && (
                <>
                  <SwipePeriodPager
                    enabled={nav.isMobile}
                    periodKey={selectedWeekStart}
                    canPrev={!disablePrevPeriod}
                    canNext={!disableNextPeriod}
                    onPrev={() => handleSwipedPeriod('prev')}
                    onNext={() => handleSwipedPeriod('next')}
                    prevPreview={
                      <WeekPeriodPreview
                        weekStart={prevWeekStart}
                        occurrences={filteredOccurrences}
                        allOccurrences={occurrences}
                        tasks={tasks}
                        classes={classes}
                        settings={settings}
                        todayIso={todayIso}
                        taskAttentionMap={taskAttentionMap}
                      />
                    }
                    nextPreview={
                      <WeekPeriodPreview
                        weekStart={nextWeekStart}
                        occurrences={filteredOccurrences}
                        allOccurrences={occurrences}
                        tasks={tasks}
                        classes={classes}
                        settings={settings}
                        todayIso={todayIso}
                        taskAttentionMap={taskAttentionMap}
                      />
                    }
                  >
                    <WeeklyCalendar
                      weekStart={selectedWeekStart}
                      occurrences={filteredOccurrences}
                      allOccurrences={occurrences}
                      tasks={tasks}
                      classes={classes}
                      settings={settings}
                      todayIso={todayIso}
                      taskAttentionMap={taskAttentionMap}
                      scrollToTodaySignal={scrollToTodaySignal}
                      onToggleComplete={store.handleToggleComplete}
                      onRequestSkip={nav.openSkipModal}
                      onTogglePin={store.handleTogglePin}
                      onOpenMoveModal={(occ) => nav.openMoveModal(occ)}
                      onDropMove={store.handleDropMove}
                      onSelectTask={nav.openTaskDetail}
                    />
                  </SwipePeriodPager>

                  <nav aria-label="Bottom schedule navigation" className="hidden md:block">
                    <PeriodNavBar
                      mode="week"
                      label={periodLabel}
                      disablePrev={disablePrevPeriod}
                      disableNext={disableNextPeriod}
                      onPrev={() => handlePrevPeriod(true)}
                      onToday={() => jumpToToday(true)}
                      onNext={() => handleNextPeriod(true)}
                      compact
                    />
                  </nav>
                </>
              )}

              {planTab === 'month' && (
                <>
                  <SwipePeriodPager
                    enabled={nav.isMobile}
                    periodKey={selectedMonthStart}
                    canPrev={!disablePrevPeriod}
                    canNext={!disableNextPeriod}
                    onPrev={() => handleSwipedPeriod('prev')}
                    onNext={() => handleSwipedPeriod('next')}
                    prevPreview={
                      <MonthPeriodPreview
                        monthStart={prevMonthStart}
                        occurrences={filteredOccurrences}
                        allOccurrences={occurrences}
                        tasks={tasks}
                        classes={classes}
                        settings={settings}
                        todayIso={todayIso}
                        taskAttentionMap={taskAttentionMap}
                      />
                    }
                    nextPreview={
                      <MonthPeriodPreview
                        monthStart={nextMonthStart}
                        occurrences={filteredOccurrences}
                        allOccurrences={occurrences}
                        tasks={tasks}
                        classes={classes}
                        settings={settings}
                        todayIso={todayIso}
                        taskAttentionMap={taskAttentionMap}
                      />
                    }
                  >
                    <MonthCalendar
                      monthStart={selectedMonthStart}
                      occurrences={filteredOccurrences}
                      allOccurrences={occurrences}
                      tasks={tasks}
                      classes={classes}
                      settings={settings}
                      todayIso={todayIso}
                      taskAttentionMap={taskAttentionMap}
                      scrollToTodaySignal={scrollToTodaySignal}
                      onSelectTask={nav.openTaskDetail}
                      onDropMove={store.handleDropMove}
                      onSelectWeek={(weekStart) => {
                        selectWeek(weekStart);
                        selectPlanTab('week');
                      }}
                    />
                  </SwipePeriodPager>

                  <nav aria-label="Bottom schedule navigation" className="hidden md:block">
                    <PeriodNavBar
                      mode="month"
                      label={periodLabel}
                      disablePrev={disablePrevPeriod}
                      disableNext={disableNextPeriod}
                      onPrev={() => handlePrevPeriod(true)}
                      onToday={() => jumpToToday(true)}
                      onNext={() => handleNextPeriod(true)}
                      compact
                    />
                  </nav>
                </>
              )}

              {planTab === 'tasks' && (
                <TasksOverviewPanel
                  tasks={tasks}
                  classes={classes}
                  occurrences={scheduleOccurrences}
                  todayIso={todayIso}
                  taskAttentionMap={taskAttentionMap}
                  searchQuery={searchQuery}
                  classFilter={classFilter}
                  cadenceFilter={cadenceFilter}
                  onSelectTask={nav.openTaskDetail}
                  onToggleComplete={store.handleToggleComplete}
                />
              )}

              {planTab === 'overview' && (
                <div className="space-y-4">
                  {/* Single architectural hairline-divided Summary Strip */}
                  <section
                    aria-label="Schedule overview"
                    className="rs-panel rs-surface-card grid grid-cols-2 divide-y divide-[var(--rs-border)] overflow-hidden rounded-2xl sm:grid-cols-4 sm:divide-x sm:divide-y-0"
                  >
                    <div className="border-r border-[var(--rs-border)] p-4 sm:border-r-0 sm:p-5">
                      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--rs-ink-muted)]">
                        <span>4-week conflicts</span>
                        <ShieldCheck
                          className={`h-4 w-4 shrink-0 ${
                            metrics.fourWeekOverlaps === 0
                              ? 'text-[var(--rs-success-ink)]'
                              : 'text-[var(--rs-danger-ink)]'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="tabular-nums mt-1.5 text-2xl font-semibold tracking-tight text-[var(--rs-ink)]">
                        {metrics.fourWeekOverlaps}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--rs-ink-muted)]">
                        {metrics.fourWeekWithAnyOverlap} days share tasks
                      </p>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-[var(--rs-ink-muted)]">
                        Repeat-too-soon conflicts
                      </div>
                      <p className="tabular-nums mt-1.5 text-2xl font-semibold tracking-tight text-[var(--rs-ink)]">
                        {metrics.cooldownViolations}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--rs-ink-muted)]">
                        Repeats spaced at least 4 weeks apart
                      </p>
                    </div>

                    <div className="border-r border-[var(--rs-border)] p-4 sm:border-r-0 sm:p-5">
                      <div className="text-xs font-medium text-[var(--rs-ink-muted)]">
                        Busiest day
                      </div>
                      <p className="tabular-nums mt-1.5 text-2xl font-semibold tracking-tight text-[var(--rs-ink)]">
                        {metrics.peakDailyTasks} tasks · {metrics.peakDailyLoad} pts
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--rs-ink-muted)]">
                        Daily target: {settings.dailyCapacityPoints} points
                      </p>
                    </div>

                    <div className="p-4 sm:p-5">
                      <div className="text-xs font-medium text-[var(--rs-ink-muted)]">
                        Tasks done
                      </div>
                      <p className="tabular-nums mt-1.5 text-2xl font-semibold tracking-tight text-[var(--rs-ink)]">
                        {completedCount}{' '}
                        <span className="text-sm font-normal text-[var(--rs-ink-muted)]">
                          / {metrics.totalActiveOccurrences}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--rs-ink-muted)]">
                        Saved in this browser
                      </p>
                    </div>
                  </section>

                  <React.Suspense
                    fallback={
                      <div className="rs-panel rounded-2xl p-6 text-center text-xs text-[var(--rs-ink-muted)]">
                        Loading year heatmap...
                      </div>
                    }
                  >
                    <YearHeatmap
                      occurrences={filteredScheduleOccurrences}
                      tasks={tasks}
                      settings={settings}
                      selectedWeekStart={selectedWeekStart}
                      onSelectWeek={(weekStart) => {
                        selectWeek(weekStart);
                        selectPlanTab('week');
                      }}
                    />
                  </React.Suspense>

                  <React.Suspense
                    fallback={
                      <div className="rs-panel rounded-2xl p-6 text-center text-xs text-[var(--rs-ink-muted)]">
                        Loading insights &amp; advisor...
                      </div>
                    }
                  >
                    <OverviewInsightsPanel
                      tasks={tasks}
                      classes={classes}
                      occurrences={scheduleOccurrences}
                      settings={settings}
                      todayIso={todayIso}
                      onApplyAdvisorPatch={(patch) => void store.handleApplyAdvisorPatch(patch)}
                      onSelectTask={nav.openTaskDetail}
                      onOpenPackPreview={(pack) => setIncomingPack(pack)}
                    />
                  </React.Suspense>
                </div>
              )}
            </>
          )}
        </main>

        {/* Quiet Hairline Footer */}
        <footer
          className={`mx-auto max-w-[1440px] border-t border-[var(--rs-border)] px-3 pt-4 sm:px-6 sm:pt-4 sm:pb-6 ${
            showPlanPeriodNav
              ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]'
              : 'pb-[max(1.5rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              title={`Built ${formatBuildDate()} · Data schema v${CURRENT_SCHEMA_VERSION}`}
              className="tabular-nums font-mono text-[11px] font-medium text-[var(--rs-ink-muted)]"
            >
              {DISPLAY_VERSION}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={nav.openAbout}
                className="rs-btn-ghost inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <Info className="h-3.5 w-3.5 text-[var(--rs-accent-text)]" aria-hidden="true" />
                About Us
              </button>

              <button
                type="button"
                onClick={() => setIsShortcutsOpen(true)}
                title="Keyboard shortcuts (?)"
                className="rs-btn-ghost hidden min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold sm:inline-flex"
              >
                <Keyboard className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]" aria-hidden="true" />
                Shortcuts
              </button>
            </div>
          </div>
        </footer>

        {/* Mobile Compact Bottom Navigation Bar (Plan Week & Month views only) */}
        {showPlanPeriodNav && (
          <nav
            aria-label="Mobile quick navigation"
            className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-2 rounded-full border border-[var(--rs-border)] px-2 py-1.5 shadow-[var(--rs-shadow-lg)] backdrop-blur-xs md:hidden"
            style={{ backgroundColor: 'var(--rs-header-glass)' }}
          >
            <button
              type="button"
              disabled={disablePrevPeriod}
              onClick={() => handlePrevPeriod(true)}
              aria-label={planTab === 'week' ? 'Previous week' : 'Previous month'}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => jumpToToday(false)}
              className="rs-btn-primary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-5 text-xs font-semibold"
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Today</span>
            </button>

            <button
              type="button"
              disabled={disableNextPeriod}
              onClick={() => handleNextPeriod(true)}
              aria-label={planTab === 'week' ? 'Next week' : 'Next month'}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>

      {/* Desktop Native Dialogs / Mobile Full-Page Views */}
      {nav.catalogOpen && (
        <React.Suspense fallback={null}>
          <TaskCatalogDrawer
            isOpen={nav.catalogOpen}
            onClose={nav.closeCatalog}
            tasks={tasks}
            classes={classes}
            onSaveClasses={store.handleSaveClasses}
            onCreateCategory={store.handleCreateCategory}
            onDeleteCategory={store.handleDeleteCategory}
            asPage={nav.isMobile}
          />
        </React.Suspense>
      )}

      <TaskDetailDrawer
        task={nav.activeTask}
        focusedOccurrence={nav.activeTaskOccurrence}
        tasks={tasks}
        classes={classes}
        classMeta={
          nav.activeTask
            ? classes.find((c) => c.classCode === nav.activeTask?.classCode)
            : undefined
        }
        occurrences={occurrences}
        todayIso={todayIso}
        attention={nav.activeTask ? taskAttentionMap.get(nav.activeTask.id) : undefined}
        onClose={nav.closeTaskDetail}
        onToggleComplete={store.handleToggleComplete}
        onToggleChecklistItem={store.handleToggleChecklistItem}
        onOpenMoveModal={(occ) => nav.openMoveModal(occ)}
        onRequestSkip={nav.openSkipModal}
        onTogglePin={store.handleTogglePin}
        onUpdateOccurrenceNote={store.handleUpdateOccurrenceNote}
        onSaveTask={store.handleSaveTask}
        onDeleteTask={store.handleDeleteTask}
        onCreateCategory={store.handleCreateCategory}
        asPage={nav.isMobile}
      />

      <AddTaskModal
        isOpen={nav.addOpen}
        onClose={nav.closeAddTask}
        existingTasks={tasks}
        classes={classes}
        horizonStartDate={settings.horizonStartDate}
        onAddTask={store.handleAddTask}
        onCreateCategory={store.handleCreateCategory}
        asPage={nav.isMobile}
      />

      <MoveOccurrenceModal
        occurrence={nav.activeMoveTarget?.occ ?? null}
        initialTargetDate={nav.activeMoveTarget?.targetDate ?? null}
        onClose={nav.closeMoveModal}
        tasks={tasks}
        allOccurrences={occurrences}
        settings={settings}
        todayIso={todayIso}
        onConfirmMove={store.handleConfirmMove}
        asPage={nav.isMobile}
      />

      <SkipConfirmModal
        occurrence={nav.activeSkipTarget}
        task={nav.skipTaskDef}
        onClose={nav.closeSkipModal}
        onConfirmSkip={store.handleConfirmSkip}
        asPage={nav.isMobile}
      />

      {nav.settingsOpen && (
        <React.Suspense fallback={null}>
          <SettingsBackupModal
            isOpen={nav.settingsOpen}
            onClose={nav.closeSettings}
            settings={settings}
            onUpdateSettings={(next) =>
              store.handleUpdateSettings(next, selectedWeekStart)
            }
            onApplyStarterPack={(packId, mode) =>
              void store.handleApplyStarterPack(packId, mode)
            }
            onExportJson={store.handleExportJson}
            onImportJson={store.handleImportJson}
            onResetSeed={store.handleResetSeed}
            onOpenAbout={nav.openAbout}
            lastBackupAt={store.lastBackupAt}
            storageDurability={store.storageDurability}
            classes={classes}
            tasks={tasks}
            occurrences={occurrences}
            todayIso={todayIso}
            overdueCount={overdueOccurrences.length}
            changesSinceBackup={store.changesSinceBackup}
            autoBackupFileName={store.autoBackupFileName}
            autoBackupStatus={store.autoBackupStatus}
            onImportState={(incoming, mode, sourceLabel) =>
              void store.handleImportState(incoming, mode, sourceLabel)
            }
            onMarkBackupCompleted={(iso) => void store.markBackupCompleted(iso)}
            onLinkAutoBackupFile={() => void store.handleLinkAutoBackupFile()}
            onReconnectAutoBackupFile={() => void store.handleReconnectAutoBackupFile()}
            onUnlinkAutoBackupFile={() => void store.handleUnlinkAutoBackupFile()}
            asPage={nav.isMobile}
          />
        </React.Suspense>
      )}

      {incomingPack && (
        <React.Suspense fallback={null}>
          <SharePackImportModal
            pack={incomingPack}
            onClose={() => {
              setIncomingPack(null);
              if (window.location.hash.startsWith('#/import-pack')) {
                window.history.replaceState(null, '', '#/');
              }
            }}
            onApply={(pack, mode) => {
              void store.handleApplyRoutinePack(pack, mode);
              setIncomingPack(null);
              if (window.location.hash.startsWith('#/import-pack')) {
                window.history.replaceState(null, '', '#/');
              }
            }}
            asPage={nav.isMobile}
          />
        </React.Suspense>
      )}

      {nav.aboutOpen && (
        <React.Suspense fallback={null}>
          <AboutModal
            isOpen={nav.aboutOpen}
            onClose={nav.closeAbout}
            onReplayTour={() => store.setIsOnboardingOpen(true)}
            onOpenSettings={nav.openSettings}
            asPage={nav.isMobile}
          />
        </React.Suspense>
      )}

      {store.isOnboardingOpen && (
        <React.Suspense fallback={null}>
          <OnboardingModal
            isOpen={store.isOnboardingOpen}
            settings={settings}
            hasExistingUserActivity={store.hasExistingUserActivity}
            onSkip={store.handleSkipOnboarding}
            onComplete={store.handleCompleteOnboarding}
            asPage={nav.isMobile}
          />
        </React.Suspense>
      )}

      {isShortcutsOpen && (
        <React.Suspense fallback={null}>
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
          />
        </React.Suspense>
      )}

      {isRebalanceDiffOpen && store.lastRebalanceDiff && (
        <React.Suspense fallback={null}>
          <RebalanceDiffModal
            isOpen={isRebalanceDiffOpen}
            report={store.lastRebalanceDiff}
            classes={classes}
            canUndo={undoStack.length > 0}
            onUndo={store.handleUndo}
            onClose={() => setIsRebalanceDiffOpen(false)}
          />
        </React.Suspense>
      )}

      <PastDueModal
        isOpen={nav.pastDueOpen}
        onClose={nav.closePastDue}
        overdueOccurrences={overdueOccurrences}
        atRiskTasks={atRiskTasks}
        tasks={tasks}
        classes={classes}
        todayIso={todayIso}
        onMarkDone={store.handleToggleComplete}
        onBulkMarkDone={store.handleBulkMarkDone}
        onBulkSkipAll={store.handleBulkSkipAll}
        onMoveToDate={(occ, suggestedDate) => nav.openMoveModal(occ, suggestedDate)}
        onRequestSkip={nav.openSkipModal}
        asPage={nav.isMobile}
      />
    </div>
  );
}

export default App;
