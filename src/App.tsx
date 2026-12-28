import React from 'react';
import {
  AlertTriangle,
  Bug,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Database,
  ExternalLink,
  Info,
  Keyboard,
  Lightbulb,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Undo2,
} from 'lucide-react';
import { AddTaskModal } from './components/AddTaskModal';
import { EmptyScheduleState } from './components/EmptyScheduleState';
import { MonthCalendar } from './components/MonthCalendar';
import { MoveOccurrenceModal } from './components/MoveOccurrenceModal';
import { PastDueModal } from './components/PastDueModal';
import { PeriodNavBar } from './components/PeriodNavBar';
import { PeriodSnapshotStrip } from './components/PeriodSnapshotStrip';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { SkipConfirmModal } from './components/SkipConfirmModal';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TasksOverviewPanel } from './components/TasksOverviewPanel';
import { TodayFocusView } from './components/TodayFocusView';
import { WeeklyCalendar } from './components/WeeklyCalendar';
import {
  GITHUB_BUG_REPORT_URL,
  GITHUB_FEATURE_REQUEST_URL,
} from './constants/links';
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
} from './utils/dates';
import { getLoadVisual } from './utils/loadGradient';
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

const VIEW_TABS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'overview', label: 'Overview' },
] as const;

type CalendarViewId = (typeof VIEW_TABS)[number]['id'];

export function App() {
  useThemePreference();

  const [selectedWeekStart, setSelectedWeekStart] = React.useState<string>('');
  const [selectedMonthStart, setSelectedMonthStart] = React.useState<string>(
    getMonthStart(getTodayISO()),
  );
  const [calendarView, setCalendarView] = React.useState<CalendarViewId>('week');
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

  const { classes, tasks, occurrences, settings, undoStack, toast, showToast } = store;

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
  }, [occurrences, taskMap, classFilter, cadenceFilter, statusFilter, searchQuery]);

  const metrics = React.useMemo(
    () => computeScheduleMetrics(occurrences, tasks),
    [occurrences, tasks],
  );

  const completedCount = React.useMemo(
    () => occurrences.filter((o) => o.status === 'completed').length,
    [occurrences],
  );

  const todayIso = useTodayIso();

  const currentWeekSnapshot = React.useMemo(() => {
    if (!selectedWeekStart || !settings) {
      return computePeriodSnapshot([], [], taskMap, 1, todayIso);
    }
    return computePeriodSnapshot(
      getWeekDates(selectedWeekStart),
      occurrences,
      taskMap,
      settings.weeklyCapacityPoints,
      todayIso,
    );
  }, [selectedWeekStart, settings, occurrences, taskMap, todayIso]);

  const currentMonthSnapshot = React.useMemo(() => {
    if (!selectedMonthStart || !settings) {
      return computePeriodSnapshot([], [], taskMap, 1, todayIso);
    }
    const monthDates = getMonthDates(selectedMonthStart);
    const targetPoints = Math.max(
      1,
      Math.round((settings.weeklyCapacityPoints * monthDates.length) / 7),
    );
    return computePeriodSnapshot(monthDates, occurrences, taskMap, targetPoints, todayIso);
  }, [selectedMonthStart, settings, occurrences, taskMap, todayIso]);

  const overdueOccurrences = React.useMemo(
    () => getOverdueOccurrences(occurrences, todayIso, settings?.blackoutWindows),
    [occurrences, todayIso, settings?.blackoutWindows],
  );
  const taskAttentionMap = React.useMemo(
    () => computeTaskAttentionMap(tasks, occurrences, todayIso, settings?.blackoutWindows),
    [tasks, occurrences, todayIso, settings?.blackoutWindows],
  );
  useDailyDigestReminder({
    reminders: settings?.reminders,
    todayIso,
    tasks,
    occurrences,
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
    onJumpToday: () => {
      if (!settings) return;
      const today = maxISO(todayIso, settings.horizonStartDate);
      setSelectedWeekStart(getWeekStart(today, settings.weekStartsOn));
      setSelectedMonthStart(getMonthStart(today));
      setScrollToTodaySignal((n) => n + 1);
    },
    onPrevPeriod: () => {
      if (!settings) return;
      if (calendarView === 'week') {
        const prev = addDays(selectedWeekStart, -7);
        if (prev >= getWeekStart(settings.horizonStartDate, settings.weekStartsOn)) {
          setSelectedWeekStart(prev);
          setSelectedMonthStart(getMonthStart(addDays(prev, 3)));
        }
      } else if (calendarView === 'month') {
        const prev = addMonths(selectedMonthStart, -1);
        if (prev >= getMonthStart(settings.horizonStartDate)) {
          setSelectedMonthStart(prev);
          setSelectedWeekStart(getWeekStart(prev, settings.weekStartsOn));
        }
      }
    },
    onNextPeriod: () => {
      if (!settings) return;
      const end = addDays(settings.horizonStartDate, settings.horizonDays - 1);
      if (calendarView === 'week') {
        const next = addDays(selectedWeekStart, 7);
        if (next <= getWeekStart(end, settings.weekStartsOn)) {
          setSelectedWeekStart(next);
          setSelectedMonthStart(getMonthStart(addDays(next, 3)));
        }
      } else if (calendarView === 'month') {
        const next = addMonths(selectedMonthStart, 1);
        if (next <= getMonthStart(end)) {
          setSelectedMonthStart(next);
          setSelectedWeekStart(getWeekStart(next, settings.weekStartsOn));
        }
      }
    },
    onFocusSearch: () => {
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
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <PwaUpdateBanner />
        <main className="flex min-h-screen items-center justify-center p-4">
          <div
            role="alert"
            className="w-full max-w-md space-y-4 rounded-2xl border border-rose-200 bg-white p-6 shadow-lg"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-slate-900">{title}</h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{message}</p>
              </div>
            </div>

            {technicalDetail && (
              <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                <summary className="cursor-pointer font-semibold text-slate-600">
                  Technical details ({DISPLAY_VERSION} · Schema v{CURRENT_SCHEMA_VERSION})
                </summary>
                <pre className="mt-1.5 max-h-24 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-slate-700">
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
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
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
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Retry
              </button>

              <a
                href={GITHUB_BUG_REPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                <Bug className="h-4 w-4" aria-hidden="true" />
                Report Bug
              </a>
            </div>

            {kind === 'storage-error' && (
              <div className="border-t border-slate-200 pt-3">
                {!confirmDbReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDbReset(true)}
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                  >
                    Reset Local Storage
                  </button>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-rose-800">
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
                        className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                      >
                        Confirm Reset Local Storage
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDbReset(false)}
                        className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <PwaUpdateBanner />
        <main className="flex min-h-screen items-center justify-center p-4">
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-slate-200 bg-white px-6 py-4 text-center shadow-xs">
            <p className="text-sm font-medium text-slate-700">
              Loading your schedule...
            </p>
            {store.loadSlowOrBlocked && (
              <div
                role="status"
                aria-live="polite"
                className="space-y-3 border-t border-slate-200 pt-3 text-left"
              >
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>
                    Taking longer than usual — another open tab may still be using an
                    older version of Recurring Schedule. Close other tabs for this site,
                    or refresh below.
                  </span>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={store.retryLoad}
                    className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void forceRefreshAppUpdate();
                    }}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Refresh App Cache &amp; Reload
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  const weekEnd = addDays(selectedWeekStart, 6);
  const activeSnapshot =
    calendarView === 'week' ? currentWeekSnapshot : currentMonthSnapshot;
  const activeWorkload =
    calendarView === 'week'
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
  const weekFillPct = Math.min(
    100,
    Math.round((activeWorkload.points / Math.max(1, activeWorkload.targetPoints)) * 100),
  );
  const horizonEnd = addDays(settings.horizonStartDate, settings.horizonDays - 1);
  const firstWeek = getWeekStart(settings.horizonStartDate, settings.weekStartsOn);
  const lastWeek = getWeekStart(horizonEnd, settings.weekStartsOn);
  const firstMonth = getMonthStart(settings.horizonStartDate);
  const lastMonth = getMonthStart(horizonEnd);
  const periodLabel =
    calendarView === 'week'
      ? `${formatShortDate(selectedWeekStart)} – ${formatShortDate(weekEnd)}`
      : formatMonthYear(selectedMonthStart);
  const periodSubtitle =
    calendarView === 'week'
      ? 'Drag tasks between days, click a task for history, or use Move.'
      : 'Tasks grouped week by week. Click any task for history & next date.';
  const disablePrevPeriod =
    calendarView === 'week'
      ? selectedWeekStart <= firstWeek
      : selectedMonthStart <= firstMonth;
  const disableNextPeriod =
    calendarView === 'week'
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
    if (calendarView === 'week') selectWeek(addDays(selectedWeekStart, -7));
    else selectMonth(addMonths(selectedMonthStart, -1));
    if (fromBottom) scrollToCalendarTop();
  };
  const handleNextPeriod = (fromBottom = false) => {
    if (calendarView === 'week') selectWeek(addDays(selectedWeekStart, 7));
    else selectMonth(addMonths(selectedMonthStart, 1));
    if (fromBottom) scrollToCalendarTop();
  };
  const jumpToToday = (fromBottom = false) => {
    const today = maxISO(todayIso, settings.horizonStartDate);
    selectWeek(getWeekStart(today, settings.weekStartsOn));
    setSelectedMonthStart(getMonthStart(today));
    setScrollToTodaySignal((n) => n + 1);
    if (fromBottom) scrollToCalendarTop();
  };

  const selectViewTab = (nextView: CalendarViewId) => {
    if (nextView === 'week') {
      const selectedWeekEnd = addDays(selectedWeekStart, 6);
      const selectedMonthEnd = addDays(addMonths(selectedMonthStart, 1), -1);
      if (
        selectedWeekStart > selectedMonthEnd ||
        selectedWeekEnd < selectedMonthStart
      ) {
        selectWeek(getWeekStart(selectedMonthStart, settings.weekStartsOn));
      }
    } else if (nextView === 'month') {
      setSelectedMonthStart(getMonthStart(addDays(selectedWeekStart, 3)));
    }
    setCalendarView(nextView);
  };

  const handleTablistKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = VIEW_TABS.findIndex((t) => t.id === calendarView);
    if (currentIdx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % VIEW_TABS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (currentIdx - 1 + VIEW_TABS.length) % VIEW_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = VIEW_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = VIEW_TABS[nextIdx];
      selectViewTab(targetTab.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const activeFilterCount =
    (classFilter !== 'ALL' ? 1 : 0) +
    (cadenceFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <PwaUpdateBanner />

      {/* Global Toast Notification (visible on both home and mobile pages) */}
      {toast && (
        <div
          role="status"
          className={`fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-lg sm:inset-x-auto sm:top-20 sm:right-6 sm:bottom-auto ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : toast.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-indigo-200 bg-indigo-50 text-indigo-900'
          }`}
        >
          <span className="min-w-0 flex-1">{toast.text}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {toast.hasDiff && store.lastRebalanceDiff && (
              <button
                type="button"
                onClick={() => setIsRebalanceDiffOpen(true)}
                className="cursor-pointer rounded bg-white/90 px-2 py-1 font-semibold underline hover:bg-white"
              >
                See what changed
              </button>
            )}
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={store.handleUndo}
                className="cursor-pointer rounded bg-white/80 px-2 py-1 font-semibold underline hover:bg-white"
              >
                Undo
              </button>
            )}
          </div>
        </div>
      )}

      <div className={nav.showHomeShell && !(nav.isMobile && Boolean(incomingPack)) ? '' : 'hidden'}>
        {/* Top Application Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:flex-nowrap sm:gap-3 sm:px-6 sm:py-3">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs sm:h-9 sm:w-9">
                <Calendar className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  <span className="sm:hidden">Schedule</span>
                  <span className="hidden sm:inline">Recurring Schedule</span>
                </h1>
                <div className="hidden flex-wrap items-center gap-2 text-xs text-slate-600 sm:flex">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Database className="h-3.5 w-3.5" />
                    Saved in this browser
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="tabular-nums">
                    {formatShortDate(settings.horizonStartDate)} –{' '}
                    {formatShortDate(horizonEnd)} ({settings.horizonDays}d)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:flex-wrap sm:gap-2">
              <button
                type="button"
                onClick={nav.openAddTask}
                aria-label="Add task"
                className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:py-2"
              >
                <Plus className="h-4 w-4" />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add Task</span>
              </button>

              <button
                type="button"
                onClick={() => nav.openCatalog()}
                aria-label={`Tasks & Categories (${tasks.length})`}
                title="Tasks & Categories"
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-9 sm:min-w-0 sm:gap-1.5 sm:px-3 sm:py-2"
              >
                <Tag className="h-4 w-4 text-slate-600" />
                <span className="sr-only sm:not-sr-only">
                  Tasks &amp; Categories ({tasks.length})
                </span>
              </button>

              <button
                type="button"
                onClick={store.handleRebalanceFromToday}
                aria-label="Adjust upcoming tasks"
                title="Adjust upcoming tasks"
                className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-9 sm:min-w-0 sm:gap-1.5 sm:px-3 sm:py-2"
              >
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <span className="sr-only sm:not-sr-only">Adjust upcoming tasks</span>
              </button>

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
                className="hidden min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 sm:inline-flex sm:min-h-9 sm:min-w-0 sm:px-2.5 sm:py-2"
              >
                <Undo2 className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Undo</span>
              </button>

              <button
                type="button"
                onClick={nav.openAbout}
                className="hidden min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:inline-flex sm:min-h-9 sm:min-w-0"
                title="About Us & GitHub feedback"
                aria-label="About Us"
              >
                <Info className="h-4 w-4 text-slate-600" />
                <span className="hidden lg:inline">About Us</span>
              </button>

              <button
                type="button"
                onClick={nav.openSettings}
                className="relative inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-9 sm:min-w-0"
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
                <Settings className="h-4 w-4" />
                {store.changesSinceBackup >= 20 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-white bg-amber-600"
                  />
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] space-y-3 px-3 py-3 sm:space-y-4 sm:px-6 sm:py-5">
          {(overdueOccurrences.length > 0 || atRiskTasks.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-amber-700" />
                <span className="font-semibold">
                  {overdueOccurrences.length > 0
                    ? `${overdueOccurrences.length} past-due ${
                        overdueOccurrences.length === 1 ? 'task' : 'tasks'
                      }`
                    : 'Attention needed'}
                </span>
                {atRiskTasks.length > 0 && (
                  <span className="rounded-full border border-rose-200 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                    {atRiskTasks.length} missed 3+ times in a row
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={nav.openPastDue}
                className="cursor-pointer rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/60"
              >
                Review & Catch Up
              </button>
            </div>
          )}

          <section
            ref={calendarSectionRef}
            className="scroll-mt-20 space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              {calendarView === 'week' || calendarView === 'month' ? (
                <PeriodNavBar
                  mode={calendarView}
                  label={periodLabel}
                  subtitle={periodSubtitle}
                  disablePrev={disablePrevPeriod}
                  disableNext={disableNextPeriod}
                  onPrev={() => handlePrevPeriod(false)}
                  onToday={() => jumpToToday(false)}
                  onNext={() => handleNextPeriod(false)}
                />
              ) : (
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {calendarView === 'today'
                      ? 'Today Focus'
                      : calendarView === 'tasks'
                        ? 'Tasks & History'
                        : 'Year Overview'}
                  </h2>
                  <p className="hidden text-xs text-slate-600 sm:block">
                    {calendarView === 'today'
                      ? "Today's due tasks, overdue catch-up, and upcoming 3-day preview."
                      : calendarView === 'tasks'
                        ? 'Inspect next scheduled dates, last completed dates, and totals.'
                        : 'Conflict metrics, peak daily load, and year-at-a-glance activity.'}
                  </p>
                </div>
              )}

              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                <div
                  role="tablist"
                  aria-label="Schedule view"
                  onKeyDown={handleTablistKeyDown}
                  className="flex w-full flex-nowrap overflow-x-auto rounded-lg border border-slate-300 bg-white p-0.5 sm:inline-flex sm:w-auto sm:shrink-0"
                >
                  {VIEW_TABS.map((tab, idx) => {
                    const selected = calendarView === tab.id;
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
                        onClick={() => selectViewTab(tab.id)}
                        className={`min-h-10 flex-1 shrink-0 cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap sm:min-h-11 sm:flex-none sm:px-3 ${
                          selected
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {(calendarView === 'week' || calendarView === 'month') && (
                  <div
                    className="hidden w-[240px] shrink-0 flex-col gap-1 rounded-xl border border-slate-200 px-3.5 py-2 sm:flex"
                    style={{ background: weekVisual.headerGradient }}
                  >
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-slate-800">
                        {activeWorkload.title}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
                      >
                        {weekVisual.label}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/10">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${activeWorkload.points > 0 ? Math.max(8, weekFillPct) : 0}%`,
                          background: weekVisual.barGradient,
                        }}
                      />
                    </div>
                    <div className="tabular-nums flex justify-between text-[11px] font-medium text-slate-700">
                      <span>
                        {activeWorkload.count} tasks • {activeWorkload.points}/
                        {activeWorkload.targetPoints} points
                      </span>
                      <span>{activeWorkload.fourWeekCount} 4-week</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Filter Toggle & Persistent Mobile Undo */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 sm:hidden">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowMobileFilters((v) => !v)}
                  aria-expanded={showMobileFilters}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-600" />
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {undoStack.length > 0 && (
                  <button
                    type="button"
                    onClick={store.handleUndo}
                    aria-label={`Undo: ${undoStack[0].label}`}
                    title={`Undo: ${undoStack[0].label}`}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                )}
              </div>
              <span className="tabular-nums text-xs font-medium text-slate-600">
                {activeWorkload.count} tasks · {activeWorkload.points}/
                {activeWorkload.targetPoints} pts
              </span>
            </div>

            {/* Search & Category/Frequency/Status Filters */}
            <div
              className={`${
                showMobileFilters ? 'flex' : 'hidden'
              } flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:flex`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setClassFilter('ALL')}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold ${
                    classFilter === 'ALL'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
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
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {formatCategoryShortName(cls, code)}
                    </button>
                  );
                })}
              </div>

              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                <div className="relative col-span-2 sm:col-span-1">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400 sm:top-2" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tasks (press /)"
                    aria-label="Search tasks"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-2.5 pl-8 text-base focus:border-indigo-500 focus:outline-none sm:w-44 sm:py-1.5 sm:text-xs"
                  />
                </div>

                <select
                  aria-label="Filter by frequency"
                  value={cadenceFilter}
                  onChange={(e) =>
                    setCadenceFilter(e.target.value as 'ALL' | CadenceType)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 sm:w-auto sm:py-1.5 sm:text-xs"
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

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'ALL' | OccurrenceStatus)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 sm:w-auto sm:py-1.5 sm:text-xs"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="pending">To do</option>
                  <option value="completed">Done</option>
                  <option value="skipped">Skipped</option>
                </select>
              </div>
            </div>

            {(calendarView === 'week' || calendarView === 'month') && tasks.length > 0 && (
              <PeriodSnapshotStrip mode={calendarView} metrics={activeSnapshot} />
            )}
          </section>

          {/* Clean-Slate Empty State */}
          {tasks.length === 0 ? (
            <EmptyScheduleState
              onAddFirstTask={nav.openAddTask}
              onSelectStarterPack={(packId) =>
                void store.handleApplyStarterPack(packId, 'replace')
              }
            />
          ) : (
            <>
              {/* Main View Content */}
              {calendarView === 'today' && (
                <TodayFocusView
                  todayIso={todayIso}
                  occurrences={filteredOccurrences}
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
                />
              )}

              {calendarView === 'week' && (
            <>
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

          {calendarView === 'month' && (
            <>
              <MonthCalendar
                monthStart={selectedMonthStart}
                occurrences={filteredOccurrences}
                allOccurrences={occurrences}
                tasks={tasks}
                classes={classes}
                settings={settings}
                todayIso={todayIso}
                taskAttentionMap={taskAttentionMap}
                onToggleComplete={store.handleToggleComplete}
                onRequestSkip={nav.openSkipModal}
                onTogglePin={store.handleTogglePin}
                onOpenMoveModal={(occ) => nav.openMoveModal(occ)}
                onSelectTask={nav.openTaskDetail}
                onDropMove={store.handleDropMove}
                onSelectWeek={(weekStart) => {
                  selectWeek(weekStart);
                  setCalendarView('week');
                }}
              />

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

          {calendarView === 'tasks' && (
            <TasksOverviewPanel
              tasks={tasks}
              classes={classes}
              occurrences={occurrences}
              todayIso={todayIso}
              taskAttentionMap={taskAttentionMap}
              searchQuery={searchQuery}
              classFilter={classFilter}
              onSearchChange={setSearchQuery}
              onSelectTask={nav.openTaskDetail}
              onOpenAddTask={nav.openAddTask}
              onOpenCatalog={() => nav.openCatalog()}
              onToggleComplete={store.handleToggleComplete}
            />
          )}

          {calendarView === 'overview' && (
            <div className="space-y-3 sm:space-y-4">
              <section
                aria-label="Schedule overview"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3"
              >
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                    <span>4-week conflicts</span>
                    <ShieldCheck
                      className={`h-4 w-4 ${
                        metrics.fourWeekOverlaps === 0
                          ? 'text-emerald-600'
                          : 'text-rose-600'
                      }`}
                    />
                  </div>
                  <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                    {metrics.fourWeekOverlaps}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {metrics.fourWeekWithAnyOverlap} days share tasks
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="text-xs font-medium text-slate-600">
                    Repeat-too-soon conflicts
                  </div>
                  <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                    {metrics.cooldownViolations}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Repeats spaced at least 4 weeks apart
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="text-xs font-medium text-slate-600">Busiest day</div>
                  <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                    {metrics.peakDailyTasks} tasks • {metrics.peakDailyLoad} pts
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Daily target: {settings.dailyCapacityPoints} points
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="text-xs font-medium text-slate-600">Tasks done</div>
                  <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
                    {completedCount}{' '}
                    <span className="text-sm font-normal text-slate-500">
                      / {metrics.totalActiveOccurrences}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500">Saved in this browser</p>
                </div>
              </section>

              <React.Suspense
                fallback={
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                    Loading year heatmap...
                  </div>
                }
              >
                <YearHeatmap
                  occurrences={filteredOccurrences}
                  tasks={tasks}
                  settings={settings}
                  selectedWeekStart={selectedWeekStart}
                  onSelectWeek={(weekStart) => {
                    selectWeek(weekStart);
                    setCalendarView('week');
                  }}
                />
              </React.Suspense>

              <React.Suspense
                fallback={
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                    Loading insights &amp; advisor...
                  </div>
                }
              >
                <OverviewInsightsPanel
                  tasks={tasks}
                  classes={classes}
                  occurrences={occurrences}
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

        {/* About Us & Feedback Footer */}
        <footer className="mx-auto max-w-[1440px] px-3 pt-1 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-2 sm:pb-6">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  About Us
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  Open Source · Local-First
                </span>
                <span
                  title={`Built ${formatBuildDate()} · Data schema v${CURRENT_SCHEMA_VERSION}`}
                  className="tabular-nums rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600"
                >
                  {DISPLAY_VERSION}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Recurring Schedule runs privately in your browser&apos;s IndexedDB—no
                accounts or tracking. Found an issue or have an idea? Let us know on
                GitHub.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <button
                type="button"
                onClick={nav.openAbout}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <Info className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                About Us
              </button>

              <a
                href={GITHUB_BUG_REPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                Report a Bug
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>

              <a
                href={GITHUB_FEATURE_REQUEST_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                Request a Feature
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={() => store.setIsOnboardingOpen(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <Compass className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                Quick Tour
              </button>

              <button
                type="button"
                onClick={() => setIsShortcutsOpen(true)}
                title="Keyboard shortcuts (?)"
                className="hidden min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:inline-flex"
              >
                <Keyboard className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                Shortcuts
              </button>
            </div>
          </div>
        </footer>

        {/* Mobile Compact Bottom Navigation Bar */}
        {calendarView === 'week' || calendarView === 'month' ? (
          <div
            aria-label="Mobile quick navigation"
            className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-2 rounded-full border border-slate-200 bg-white/95 px-2 py-1.5 shadow-lg backdrop-blur-xs md:hidden"
          >
            <button
              type="button"
              disabled={disablePrevPeriod}
              onClick={() => handlePrevPeriod(true)}
              aria-label={calendarView === 'week' ? 'Previous week' : 'Previous month'}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => jumpToToday(false)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-indigo-600 px-5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Today</span>
            </button>

            <button
              type="button"
              disabled={disableNextPeriod}
              onClick={() => handleNextPeriod(true)}
              aria-label={calendarView === 'week' ? 'Next week' : 'Next month'}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCalendarView('week');
              jumpToToday(false);
            }}
            aria-label="Jump to Today"
            className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-indigo-700 md:hidden"
          >
            <Calendar className="h-3.5 w-3.5" />
            Today
          </button>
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
            onSaveTask={store.handleSaveTask}
            onDeleteTask={store.handleDeleteTask}
            onSaveClasses={store.handleSaveClasses}
            onCreateCategory={store.handleCreateCategory}
            onDeleteCategory={store.handleDeleteCategory}
            onOpenAddTask={nav.openAddTask}
            onViewTaskHistory={nav.openTaskDetail}
            initialEditTaskId={nav.activeCatalogEditTaskId}
            asPage={nav.isMobile}
          />
        </React.Suspense>
      )}

      <TaskDetailDrawer
        task={nav.activeTask}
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
        onUpdateOccurrenceNote={store.handleUpdateOccurrenceNote}
        onEditTask={(taskId) => nav.openCatalog(taskId)}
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
            onReplayTour={() => store.setIsOnboardingOpen(true)}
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
