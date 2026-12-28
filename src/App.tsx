import React from 'react';
import {
  Bug,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Database,
  ExternalLink,
  Info,
  Lightbulb,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Undo2,
} from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { AddTaskModal } from './components/AddTaskModal';
import { MonthCalendar } from './components/MonthCalendar';
import { MoveOccurrenceModal } from './components/MoveOccurrenceModal';
import {
  OnboardingModal,
  type OnboardingCompletionResult,
} from './components/OnboardingModal';
import { PastDueModal } from './components/PastDueModal';
import { PeriodNavBar } from './components/PeriodNavBar';
import { PeriodSnapshotStrip } from './components/PeriodSnapshotStrip';
import { SettingsBackupModal } from './components/SettingsBackupModal';
import { SkipConfirmModal } from './components/SkipConfirmModal';
import { TaskCatalogDrawer } from './components/TaskCatalogDrawer';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { TasksOverviewPanel } from './components/TasksOverviewPanel';
import { WeeklyCalendar } from './components/WeeklyCalendar';
import { YearHeatmap } from './components/YearHeatmap';
import {
  GITHUB_BUG_REPORT_URL,
  GITHUB_FEATURE_REQUEST_URL,
} from './constants/links';
import { extractClassCode, getDefaultClassColor } from './data/seedData';
import {
  createExportBundle,
  getOnboardingCompleted,
  initializeOrLoadState,
  resetToSeedState,
  saveFullState,
  setOnboardingCompleted,
  validateImportBundle,
} from './db/database';
import {
  computeScheduleMetrics,
  rebalanceSchedule,
  validateMove,
} from './engine/scheduler';
import type {
  CadenceType,
  ClassMetadata,
  OccurrenceStatus,
  ScheduleSettings,
  ScheduleSnapshot,
  SkipPolicy,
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
import {
  type AppRoute,
  parseRouteHash,
  serializeRouteHash,
} from './utils/mobileRoute';
import { computeTaskAttentionMap, getOverdueOccurrences } from './utils/taskAttention';
import { computePeriodSnapshot } from './utils/taskHistory';
import { useIsMobile } from './hooks/useIsMobile';
import { useTodayIso } from './hooks/useTodayIso';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning';
}

export function App() {
  const [loading, setLoading] = React.useState(true);
  const [classes, setClasses] = React.useState<ClassMetadata[]>([]);
  const [tasks, setTasks] = React.useState<TaskDefinition[]>([]);
  const [occurrences, setOccurrences] = React.useState<TaskOccurrence[]>([]);
  const [settings, setSettings] = React.useState<ScheduleSettings | null>(null);

  const [selectedWeekStart, setSelectedWeekStart] = React.useState<string>('');
  const [selectedMonthStart, setSelectedMonthStart] = React.useState<string>(
    getMonthStart(getTodayISO()),
  );
  const [calendarView, setCalendarView] = React.useState<'week' | 'month' | 'tasks' | 'overview'>('week');
  const [scrollToTodaySignal, setScrollToTodaySignal] = React.useState(0);
  const [undoStack, setUndoStack] = React.useState<ScheduleSnapshot[]>([]);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState('');
  const [classFilter, setClassFilter] = React.useState<string>('ALL');
  const [cadenceFilter, setCadenceFilter] = React.useState<'ALL' | CadenceType>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | OccurrenceStatus>('ALL');
  const [showMobileFilters, setShowMobileFilters] = React.useState(false);

  // Modals & Drawers (desktop) / Hash-routed pages (mobile)
  const isMobile = useIsMobile();
  const [mobileRoute, setMobileRoute] = React.useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseRouteHash(window.location.hash) : { kind: 'home' },
  );
  const savedHomeScrollYRef = React.useRef(0);
  const [isCatalogOpen, setIsCatalogOpen] = React.useState(false);
  const [catalogEditTaskId, setCatalogEditTaskId] = React.useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [isAboutOpen, setIsAboutOpen] = React.useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = React.useState(false);
  const [isPastDueOpen, setIsPastDueOpen] = React.useState(false);
  const [moveTarget, setMoveTarget] = React.useState<{
    occ: TaskOccurrence;
    targetDate?: string;
  } | null>(null);
  const [skipTarget, setSkipTarget] = React.useState<TaskOccurrence | null>(null);
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);
  const calendarSectionRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state?.rsApp) {
      window.history.replaceState(
        { rsApp: true, rsDepth: parseRouteHash(window.location.hash).kind === 'home' ? 0 : 1 },
        '',
        window.location.href,
      );
    }
    const handlePopState = () => {
      const next = parseRouteHash(window.location.hash);
      setMobileRoute(next);
      if (next.kind === 'home') {
        const y = savedHomeScrollYRef.current;
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: y, behavior: 'auto' });
        });
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const pushMobileRoute = React.useCallback((next: AppRoute) => {
    if (typeof window === 'undefined') return;
    const current = parseRouteHash(window.location.hash);
    if (current.kind === 'home') {
      savedHomeScrollYRef.current = window.scrollY;
    }
    const currentDepth =
      typeof window.history.state?.rsDepth === 'number'
        ? window.history.state.rsDepth
        : 0;
    const hash = serializeRouteHash(next);
    window.history.pushState(
      { rsApp: true, rsDepth: currentDepth + 1 },
      '',
      hash,
    );
    setMobileRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const goMobileBack = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    const state = window.history.state;
    if (state?.rsApp && typeof state.rsDepth === 'number' && state.rsDepth > 0) {
      window.history.back();
      return;
    }
    window.history.replaceState({ rsApp: true, rsDepth: 0 }, '', '#/');
    setMobileRoute({ kind: 'home' });
    const y = savedHomeScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: 'auto' });
    });
  }, []);

  const openCatalog = React.useCallback(
    (editTaskId?: string) => {
      if (isMobile) {
        pushMobileRoute(editTaskId ? { kind: 'catalog', editTaskId } : { kind: 'catalog' });
      } else {
        setCatalogEditTaskId(editTaskId ?? null);
        if (editTaskId) setSelectedTaskId(null);
        setIsCatalogOpen(true);
      }
    },
    [isMobile, pushMobileRoute],
  );

  const openAddTask = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'add' });
    else setIsAddOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openSettings = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'settings' });
    else setIsSettingsOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openAbout = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'about' });
    else setIsAboutOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openPastDue = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'catch-up' });
    else setIsPastDueOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openTaskDetail = React.useCallback(
    (taskId: string) => {
      if (isMobile) pushMobileRoute({ kind: 'task', taskId });
      else setSelectedTaskId(taskId);
    },
    [isMobile, pushMobileRoute],
  );

  const openMoveModal = React.useCallback(
    (occ: TaskOccurrence, targetDate?: string) => {
      if (isMobile) {
        pushMobileRoute({
          kind: 'move',
          occurrenceId: occ.occurrenceId,
          targetDate,
        });
      } else {
        setMoveTarget({ occ, targetDate });
      }
    },
    [isMobile, pushMobileRoute],
  );

  const openSkipModal = React.useCallback(
    (occ: TaskOccurrence) => {
      if (isMobile) {
        pushMobileRoute({ kind: 'skip', occurrenceId: occ.occurrenceId });
      } else {
        setSkipTarget(occ);
      }
    },
    [isMobile, pushMobileRoute],
  );

  const showToast = React.useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 5000);
    },
    [],
  );

  React.useEffect(() => {
    let mounted = true;
    Promise.all([initializeOrLoadState(), getOnboardingCompleted()])
      .then(([loaded, onboardingDone]) => {
        if (!mounted) return;
        setClasses(loaded.classes);
        setTasks(loaded.tasks);
        setOccurrences(loaded.occurrences);
        setSettings(loaded.settings);
        const today = maxISO(getTodayISO(), loaded.settings.horizonStartDate);
        setSelectedWeekStart(getWeekStart(today, loaded.settings.weekStartsOn));
        setSelectedMonthStart(getMonthStart(today));
        if (!onboardingDone) {
          setIsOnboardingOpen(true);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load schedule from IndexedDB:', err);
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const persistState = React.useCallback(
    async (
      next: {
        classes: ClassMetadata[];
        tasks: TaskDefinition[];
        occurrences: TaskOccurrence[];
        settings: ScheduleSettings;
      },
      undoLabel?: string,
    ) => {
      if (undoLabel && settings) {
        const snapshot: ScheduleSnapshot = {
          id: String(Date.now()),
          label: undoLabel,
          timestamp: new Date().toISOString(),
          classes,
          tasks,
          occurrences,
          settings,
        };
        setUndoStack((prev) => [snapshot, ...prev].slice(0, 20));
      }

      setClasses(next.classes);
      setTasks(next.tasks);
      setOccurrences(next.occurrences);
      setSettings(next.settings);

      await saveFullState(next);
    },
    [classes, tasks, occurrences, settings],
  );

  const handleUndo = async () => {
    if (undoStack.length === 0) return;
    const [latest, ...rest] = undoStack;
    setUndoStack(rest);
    setClasses(latest.classes);
    setTasks(latest.tasks);
    setOccurrences(latest.occurrences);
    setSettings(latest.settings);
    await saveFullState({
      classes: latest.classes,
      tasks: latest.tasks,
      occurrences: latest.occurrences,
      settings: latest.settings,
    });
    showToast(`Undid: ${latest.label}`, 'info');
  };

  const handleToggleComplete = async (occ: TaskOccurrence) => {
    if (!settings) return;
    const nextStatus: OccurrenceStatus =
      occ.status === 'completed' ? 'pending' : 'completed';
    const nextOccs = occurrences.map((o) =>
      o.occurrenceId === occ.occurrenceId
        ? {
            ...o,
            status: nextStatus,
            completedAt:
              nextStatus === 'completed' ? new Date().toISOString() : undefined,
          }
        : o,
    );
    await persistState(
      { classes, tasks, occurrences: nextOccs, settings },
      nextStatus === 'completed' ? `Complete ${occ.taskId}` : `Reopen ${occ.taskId}`,
    );
    showToast(
      nextStatus === 'completed'
        ? `${occ.taskId} marked done and saved in this browser.`
        : `${occ.taskId} reopened.`,
      nextStatus === 'completed' ? 'success' : 'info',
    );
  };

  const handleTogglePin = async (occ: TaskOccurrence) => {
    if (!settings) return;
    const nextOccs = occurrences.map((o) =>
      o.occurrenceId === occ.occurrenceId ? { ...o, isPinned: !o.isPinned } : o,
    );
    await persistState(
      { classes, tasks, occurrences: nextOccs, settings },
      `${occ.isPinned ? 'Unpin' : 'Pin'} ${occ.taskId}`,
    );
  };

  const handleConfirmMove = async (
    occ: TaskOccurrence,
    targetDate: string,
    rebalanceFollowing: boolean,
  ) => {
    if (!settings) return;
    let nextOccs = occurrences.map((o) =>
      o.occurrenceId === occ.occurrenceId
        ? { ...o, scheduledDate: targetDate, isPinned: true }
        : o,
    );

    if (rebalanceFollowing) {
      const effectiveFrom = addDays(targetDate, 1);
      const res = rebalanceSchedule({
        tasks,
        existingOccurrences: nextOccs,
        settings,
        effectiveFrom,
      });
      nextOccs = res.occurrences;
      await persistState(
        { classes, tasks, occurrences: nextOccs, settings },
        `Move ${occ.taskId} & rebalance`,
      );
      showToast(
        `Moved ${occ.taskId} to ${formatShortDate(targetDate)} and adjusted ${res.summary.movedCount} later tasks.`,
        'success',
      );
    } else {
      await persistState(
        { classes, tasks, occurrences: nextOccs, settings },
        `Move ${occ.taskId} to ${targetDate}`,
      );
      showToast(
        `Moved ${occ.taskId} to ${formatShortDate(targetDate)} (pinned).`,
        'success',
      );
    }
  };

  const handleDropMove = async (occurrenceId: string, targetDate: string) => {
    if (!settings) return;
    const occ = occurrences.find((o) => o.occurrenceId === occurrenceId);
    if (!occ || occ.scheduledDate === targetDate) return;

    const validation = validateMove(occ, targetDate, tasks, occurrences, settings);
    if (validation.hardViolation) {
      openMoveModal(occ, targetDate);
      showToast(
        `Blocked direct drop onto ${formatShortDate(targetDate)}: ${validation.reasons[0]}`,
        'warning',
      );
      return;
    }

    await handleConfirmMove(occ, targetDate, false);
    if (validation.severity === 'warning') {
      showToast(
        `Moved ${occ.taskId} to ${formatShortDate(targetDate)} (${validation.reasons[0]}).`,
        'warning',
      );
    }
  };

  const handleConfirmSkip = async (occ: TaskOccurrence, policy: SkipPolicy) => {
    if (!settings) return;
    const withSkip = occurrences.map((o) =>
      o.occurrenceId === occ.occurrenceId
        ? { ...o, status: 'skipped' as const, skippedAt: new Date().toISOString() }
        : o,
    );

    const effectiveFrom = addDays(occ.scheduledDate, 1);
    const res = rebalanceSchedule({
      tasks,
      existingOccurrences: withSkip,
      settings,
      effectiveFrom,
      forceRecoveryTaskId: policy === 'reschedule_soonest' ? occ.taskId : undefined,
    });

    await persistState(
      { classes, tasks, occurrences: res.occurrences, settings },
      `Skip ${occ.taskId} on ${occ.scheduledDate}`,
    );
    showToast(
      `Skipped ${occ.taskId} on ${formatShortDate(occ.scheduledDate)} and adjusted ${res.summary.movedCount} later tasks.`,
      'info',
    );
  };

  const handleAddTask = async (newTask: TaskDefinition) => {
    if (!settings) return;
    const nextTasks = [...tasks, newTask];
    const nextClasses = classes.some((c) => c.classCode === newTask.classCode)
      ? classes
      : [
          ...classes,
          {
            classCode: newTask.classCode,
            name: `Category ${newTask.classCode}`,
            colorHex: getDefaultClassColor(newTask.classCode),
            description: `Tasks prefixed with ${newTask.classCode}.`,
          },
        ];

    const effectiveFrom = maxISO(newTask.startDate, settings.horizonStartDate);
    const res = rebalanceSchedule({
      tasks: nextTasks,
      existingOccurrences: occurrences,
      settings,
      effectiveFrom,
    });

    await persistState(
      { classes: nextClasses, tasks: nextTasks, occurrences: res.occurrences, settings },
      `Add ${newTask.id}`,
    );
    showToast(
      `Added ${newTask.id} (${newTask.label}) from ${formatShortDate(effectiveFrom)} and adjusted ${res.summary.movedCount} upcoming tasks.`,
      'success',
    );
  };

  const handleSaveTask = async (updated: TaskDefinition, shouldRebalance: boolean) => {
    if (!settings) return;
    const nextTasks = tasks.map((t) => (t.id === updated.id ? updated : t));
    const nextClasses = classes.some((c) => c.classCode === updated.classCode)
      ? classes
      : [
          ...classes,
          {
            classCode: updated.classCode,
            name: `Category ${updated.classCode}`,
            colorHex: getDefaultClassColor(updated.classCode),
            description: `Tasks prefixed with ${updated.classCode}.`,
          },
        ];

    let nextOccs = occurrences;
    if (shouldRebalance) {
      const effectiveFrom = maxISO(getTodayISO(), settings.horizonStartDate);
      const res = rebalanceSchedule({
        tasks: nextTasks,
        existingOccurrences: occurrences,
        settings,
        effectiveFrom,
      });
      nextOccs = res.occurrences;
    }

    await persistState(
      { classes: nextClasses, tasks: nextTasks, occurrences: nextOccs, settings },
      `Edit ${updated.id}`,
    );
    showToast(
      shouldRebalance
        ? `Updated ${updated.id} and adjusted the upcoming schedule.`
        : `Updated label for ${updated.id}.`,
      'success',
    );
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!settings) return;
    const nextTasks = tasks.filter((t) => t.id !== taskId);
    const effectiveFrom = maxISO(getTodayISO(), settings.horizonStartDate);
    const remainingOccs = occurrences.filter(
      (o) => o.taskId !== taskId || o.status === 'completed' || o.status === 'skipped',
    );
    const res = rebalanceSchedule({
      tasks: nextTasks,
      existingOccurrences: remainingOccs,
      settings,
      effectiveFrom,
    });
    await persistState(
      { classes, tasks: nextTasks, occurrences: res.occurrences, settings },
      `Delete ${taskId}`,
    );
    showToast(`Removed ${taskId} and rebalanced remaining tasks.`, 'info');
  };

  const handleSaveClasses = async (updatedClasses: ClassMetadata[]) => {
    if (!settings) return;
    await persistState(
      { classes: updatedClasses, tasks, occurrences, settings },
      'Update class metadata',
    );
    showToast('Category names & colors saved.', 'success');
  };

  const handleRebalanceFromToday = async () => {
    if (!settings) return;
    const effectiveFrom = maxISO(getTodayISO(), settings.horizonStartDate);
    const res = rebalanceSchedule({
      tasks,
      existingOccurrences: occurrences,
      settings,
      effectiveFrom,
    });
    await persistState(
      { classes, tasks, occurrences: res.occurrences, settings },
      'Rebalance future schedule',
    );
    showToast(
      `Rebalanced future schedule from ${formatShortDate(effectiveFrom)}: ${res.summary.movedCount} moved, ${res.summary.fourWeekOverlaps} 4-week overlaps.`,
      'success',
    );
  };

  const handleUpdateSettings = async (nextSettings: ScheduleSettings) => {
    if (!settings) return;
    const weekStartChanged = nextSettings.weekStartsOn !== settings.weekStartsOn;
    let nextOccs = occurrences;
    if (weekStartChanged) {
      const effectiveFrom = maxISO(getTodayISO(), nextSettings.horizonStartDate);
      const res = rebalanceSchedule({
        tasks,
        existingOccurrences: occurrences,
        settings: nextSettings,
        effectiveFrom,
      });
      nextOccs = res.occurrences;
      setSelectedWeekStart(
        getWeekStart(selectedWeekStart || getTodayISO(), nextSettings.weekStartsOn),
      );
    }
    await persistState(
      { classes, tasks, occurrences: nextOccs, settings: nextSettings },
      'Update settings',
    );
    showToast('Settings saved.', 'success');
  };

  const handleExportJson = () => {
    if (!settings) return;
    const bundle = createExportBundle({ classes, tasks, occurrences, settings });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recurring-schedule-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported schedule JSON backup.', 'success');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = validateImportBundle(JSON.parse(text));
      await persistState(parsed, 'Import JSON backup');
      const start = parsed.settings.horizonStartDate;
      setSelectedWeekStart(getWeekStart(start, parsed.settings.weekStartsOn));
      setSelectedMonthStart(getMonthStart(start));
      showToast(`Imported ${parsed.tasks.length} tasks and schedule backup.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to import JSON backup.',
        'warning',
      );
    }
  };

  const handleResetSeed = async () => {
    const fresh = await resetToSeedState(getTodayISO());
    setUndoStack([]);
    setClasses(fresh.classes);
    setTasks(fresh.tasks);
    setOccurrences(fresh.occurrences);
    setSettings(fresh.settings);
    setSelectedWeekStart(
      getWeekStart(fresh.settings.horizonStartDate, fresh.settings.weekStartsOn),
    );
    setSelectedMonthStart(getMonthStart(fresh.settings.horizonStartDate));
    showToast('Schedule reset to default 15 seed tasks.', 'info');
  };

  const hasExistingUserActivity = React.useMemo(
    () =>
      occurrences.some((o) => o.status === 'completed' || o.status === 'skipped') ||
      tasks.some((t) => t.label !== `Task ${t.id}`),
    [occurrences, tasks],
  );

  const handleSkipOnboarding = () => {
    setIsOnboardingOpen(false);
    void setOnboardingCompleted(true);
  };

  const handleCompleteOnboarding = async (result: OnboardingCompletionResult) => {
    setIsOnboardingOpen(false);
    await setOnboardingCompleted(true);

    if (!settings) return;
    const nextSettings: ScheduleSettings = {
      ...settings,
      weekStartsOn: result.weekStartsOn,
      dailyCapacityPoints: result.dailyCapacityPoints,
      weeklyCapacityPoints: result.weeklyCapacityPoints,
    };

    const settingsChanged =
      nextSettings.weekStartsOn !== settings.weekStartsOn ||
      nextSettings.dailyCapacityPoints !== settings.dailyCapacityPoints ||
      nextSettings.weeklyCapacityPoints !== settings.weeklyCapacityPoints;

    if (result.workspaceMode === 'blank' && !hasExistingUserActivity) {
      const today = maxISO(getTodayISO(), nextSettings.horizonStartDate);
      setSelectedWeekStart(getWeekStart(today, nextSettings.weekStartsOn));
      setSelectedMonthStart(getMonthStart(today));
      await persistState(
        { classes, tasks: [], occurrences: [], settings: nextSettings },
        'Start with a clean slate',
      );
      showToast('Clean workspace ready! Add your first recurring task.', 'success');
      openAddTask();
      return;
    }

    if (settingsChanged) {
      await handleUpdateSettings(nextSettings);
    }
    showToast("You're all set! Your 1-year schedule is ready.", 'success');
  };

  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const distinctClasses = React.useMemo(
    () =>
      Array.from(
        new Set([
          ...classes.map((c) => c.classCode),
          ...tasks.map((t) => extractClassCode(t.id)),
        ]),
      ).sort(),
    [classes, tasks],
  );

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
    () => getOverdueOccurrences(occurrences, todayIso),
    [occurrences, todayIso],
  );
  const taskAttentionMap = React.useMemo(
    () => computeTaskAttentionMap(tasks, occurrences, todayIso),
    [tasks, occurrences, todayIso],
  );
  const atRiskTasks = React.useMemo(
    () =>
      tasks
        .filter((t) => t.isActive)
        .map((task) => ({ task, attention: taskAttentionMap.get(task.id) }))
        .filter(
          (item): item is { task: TaskDefinition; attention: NonNullable<typeof item.attention> } =>
            Boolean(item.attention?.isAtRisk),
        ),
    [tasks, taskAttentionMap],
  );

  if (loading || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium text-slate-700 shadow-xs">
          Loading your schedule...
        </div>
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
  const weekVisual = getLoadVisual(
    activeWorkload.points,
    activeWorkload.targetPoints,
  );
  const weekFillPct = Math.min(
    100,
    Math.round(
      (activeWorkload.points / Math.max(1, activeWorkload.targetPoints)) * 100,
    ),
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
      ? 'Drag tasks between days, click a code for history, or use Move.'
      : 'Tasks grouped week by week. Click any code for history & next date.';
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
    const today = maxISO(getTodayISO(), settings.horizonStartDate);
    selectWeek(getWeekStart(today, settings.weekStartsOn));
    setSelectedMonthStart(getMonthStart(today));
    setScrollToTodaySignal((n) => n + 1);
    if (fromBottom) scrollToCalendarTop();
  };
  const activeFilterCount =
    (classFilter !== 'ALL' ? 1 : 0) +
    (cadenceFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const isMobilePageOpen = isMobile && mobileRoute.kind !== 'home';
  const activeTaskId = isMobile
    ? mobileRoute.kind === 'task'
      ? mobileRoute.taskId
      : null
    : selectedTaskId;
  const activeTask = activeTaskId ? taskMap.get(activeTaskId) ?? null : null;

  const activeMoveTarget = isMobile
    ? mobileRoute.kind === 'move'
      ? (() => {
          const occ = occurrences.find((o) => o.occurrenceId === mobileRoute.occurrenceId);
          return occ ? { occ, targetDate: mobileRoute.targetDate } : null;
        })()
      : null
    : moveTarget;

  const activeSkipTarget = isMobile
    ? mobileRoute.kind === 'skip'
      ? occurrences.find((o) => o.occurrenceId === mobileRoute.occurrenceId) ?? null
      : null
    : skipTarget;

  const skipTaskDef = activeSkipTarget ? taskMap.get(activeSkipTarget.taskId) ?? null : null;

  const hideForMobileOnboarding = isMobile && isOnboardingOpen;

  const catalogOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'catalog' : isCatalogOpen);
  const activeCatalogEditTaskId = isMobile
    ? mobileRoute.kind === 'catalog'
      ? mobileRoute.editTaskId ?? null
      : null
    : catalogEditTaskId;
  const addOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'add' : isAddOpen);
  const settingsOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'settings' : isSettingsOpen);
  const aboutOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'about' : isAboutOpen);
  const pastDueOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'catch-up' : isPastDueOpen);

  // If a deep-linked mobile hash points to a missing task/occurrence, fall back to home
  const hasResolvedMobilePage =
    !isMobile ||
    mobileRoute.kind === 'home' ||
    mobileRoute.kind === 'catalog' ||
    mobileRoute.kind === 'add' ||
    mobileRoute.kind === 'settings' ||
    mobileRoute.kind === 'about' ||
    mobileRoute.kind === 'catch-up' ||
    (mobileRoute.kind === 'task' && Boolean(activeTask)) ||
    (mobileRoute.kind === 'move' && Boolean(activeMoveTarget)) ||
    (mobileRoute.kind === 'skip' && Boolean(activeSkipTarget && skipTaskDef));

  const showHomeShell =
    (!isMobilePageOpen || !hasResolvedMobilePage) && !hideForMobileOnboarding;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Global Toast Notification (visible on both home and mobile pages) */}
      {toast && (
        <div
          role="status"
          className={`fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-lg sm:inset-x-auto sm:top-20 sm:right-6 sm:bottom-auto ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : toast.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-indigo-200 bg-indigo-50 text-indigo-900'
          }`}
        >
          <span>{toast.text}</span>
          {undoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndo}
              className="shrink-0 cursor-pointer rounded bg-white/80 px-2 py-1 font-semibold underline hover:bg-white"
            >
              Undo
            </button>
          )}
        </div>
      )}

      <div className={showHomeShell ? '' : 'hidden'}>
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
              onClick={openAddTask}
              aria-label="Add task"
              className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 sm:min-h-9 sm:gap-1.5 sm:px-3.5 sm:py-2"
            >
              <Plus className="h-4 w-4" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Task</span>
            </button>

            <button
              type="button"
              onClick={() => openCatalog()}
              aria-label={`Task categories (${tasks.length})`}
              title="Task categories"
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-9 sm:min-w-0 sm:gap-1.5 sm:px-3 sm:py-2"
            >
              <Tag className="h-4 w-4 text-slate-600" />
              <span className="sr-only sm:not-sr-only">Task categories ({tasks.length})</span>
            </button>

            <button
              type="button"
              onClick={handleRebalanceFromToday}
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
              onClick={handleUndo}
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
              onClick={openAbout}
              className="hidden min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:inline-flex sm:min-h-9 sm:min-w-0"
              title="About Us & GitHub feedback"
              aria-label="About Us"
            >
              <Info className="h-4 w-4 text-slate-600" />
              <span className="hidden lg:inline">About Us</span>
            </button>

            <button
              type="button"
              onClick={openSettings}
              className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-700 transition-colors hover:bg-slate-50 sm:min-h-9 sm:min-w-0"
              title="Settings and backup"
              aria-label="Settings and backup"
            >
              <Settings className="h-4 w-4" />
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
              onClick={openPastDue}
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
                  {calendarView === 'tasks' ? 'Tasks & History' : 'Year Overview'}
                </h2>
                <p className="hidden text-xs text-slate-600 sm:block">
                  {calendarView === 'tasks'
                    ? 'Inspect next scheduled dates, last completed dates, and totals.'
                    : 'Conflict metrics, peak daily load, and year-at-a-glance activity.'}
                </p>
              </div>
            )}

            <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
              <div
                role="tablist"
                aria-label="Schedule view"
                className="grid w-full grid-cols-4 rounded-lg border border-slate-300 bg-white p-0.5 sm:inline-flex sm:w-auto sm:shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarView === 'week'}
                  onClick={() => {
                    const selectedWeekEnd = addDays(selectedWeekStart, 6);
                    const selectedMonthEnd = addDays(addMonths(selectedMonthStart, 1), -1);
                    if (
                      selectedWeekStart > selectedMonthEnd ||
                      selectedWeekEnd < selectedMonthStart
                    ) {
                      selectWeek(getWeekStart(selectedMonthStart, settings.weekStartsOn));
                    }
                    setCalendarView('week');
                  }}
                  aria-pressed={calendarView === 'week'}
                  className={`min-h-10 cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold sm:min-h-11 sm:px-3 ${
                    calendarView === 'week' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Week
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarView === 'month'}
                  onClick={() => {
                    setSelectedMonthStart(getMonthStart(addDays(selectedWeekStart, 3)));
                    setCalendarView('month');
                  }}
                  aria-pressed={calendarView === 'month'}
                  className={`min-h-10 cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold sm:min-h-11 sm:px-3 ${
                    calendarView === 'month' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Month
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarView === 'tasks'}
                  onClick={() => setCalendarView('tasks')}
                  aria-pressed={calendarView === 'tasks'}
                  className={`min-h-10 cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold sm:min-h-11 sm:px-3 ${
                    calendarView === 'tasks' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Tasks
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarView === 'overview'}
                  onClick={() => setCalendarView('overview')}
                  aria-pressed={calendarView === 'overview'}
                  className={`min-h-10 cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold sm:min-h-11 sm:px-3 ${
                    calendarView === 'overview' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Overview
                </button>
              </div>

              {/* Workload Gradient Summary (kept mounted across Week/Month to prevent layout jump) */}
              {(calendarView === 'week' || calendarView === 'month') && (
                <div
                  className="hidden w-[240px] shrink-0 flex-col gap-1 rounded-xl border border-slate-200 px-3.5 py-2 sm:flex"
                  style={{ background: weekVisual.headerGradient }}
                >
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-slate-800">{activeWorkload.title}</span>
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
                  onClick={handleUndo}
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
              {activeWorkload.count} tasks · {activeWorkload.points}/{activeWorkload.targetPoints} pts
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
                    {cls
                      ? cls.name.split('—')[0].replace(/^Class\s+/i, 'Category ').trim()
                      : `Category ${code}`}
                  </button>
                );
              })}
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <div className="relative col-span-2 sm:col-span-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400 sm:top-2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search code or label..."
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

          {(calendarView === 'week' || calendarView === 'month') && (
            <PeriodSnapshotStrip mode={calendarView} metrics={activeSnapshot} />
          )}
        </section>

        {/* Main View Content */}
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
              onToggleComplete={handleToggleComplete}
              onRequestSkip={openSkipModal}
              onTogglePin={handleTogglePin}
              onOpenMoveModal={(occ) => openMoveModal(occ)}
              onDropMove={handleDropMove}
              onSelectTask={openTaskDetail}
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
              onToggleComplete={handleToggleComplete}
              onRequestSkip={openSkipModal}
              onTogglePin={handleTogglePin}
              onOpenMoveModal={(occ) => openMoveModal(occ)}
              onSelectTask={openTaskDetail}
              onDropMove={handleDropMove}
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
            onSelectTask={openTaskDetail}
            onOpenAddTask={openAddTask}
            onOpenCatalog={() => openCatalog()}
            onToggleComplete={handleToggleComplete}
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
                      metrics.fourWeekOverlaps === 0 ? 'text-emerald-600' : 'text-rose-600'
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
          </div>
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
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Recurring Schedule runs privately in your browser&apos;s IndexedDB—no
              accounts or tracking. Found an issue or have an idea? Let us know on GitHub.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={openAbout}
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
              onClick={() => setIsOnboardingOpen(true)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Compass className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              Quick Tour
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Compact Bottom Navigation Bar (only single Today nav on mobile) */}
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

      {/* Desktop Overlays / Mobile Full-Page Views */}
      <TaskCatalogDrawer
        isOpen={catalogOpen}
        onClose={() => {
          if (isMobile) goMobileBack();
          else {
            setIsCatalogOpen(false);
            setCatalogEditTaskId(null);
          }
        }}
        tasks={tasks}
        classes={classes}
        onSaveTask={handleSaveTask}
        onDeleteTask={handleDeleteTask}
        onSaveClasses={handleSaveClasses}
        onOpenAddTask={openAddTask}
        onViewTaskHistory={openTaskDetail}
        initialEditTaskId={activeCatalogEditTaskId}
        asPage={isMobile}
      />

      <TaskDetailDrawer
        task={activeTask}
        classMeta={
          activeTask
            ? classes.find((c) => c.classCode === activeTask.classCode)
            : undefined
        }
        occurrences={occurrences}
        todayIso={todayIso}
        attention={activeTask ? taskAttentionMap.get(activeTask.id) : undefined}
        onClose={() => (isMobile ? goMobileBack() : setSelectedTaskId(null))}
        onToggleComplete={handleToggleComplete}
        onOpenMoveModal={(occ) => openMoveModal(occ)}
        onEditTask={(taskId) => openCatalog(taskId)}
        asPage={isMobile}
      />

      <AddTaskModal
        isOpen={addOpen}
        onClose={() => (isMobile ? goMobileBack() : setIsAddOpen(false))}
        existingTasks={tasks}
        classes={classes}
        horizonStartDate={settings.horizonStartDate}
        onAddTask={handleAddTask}
        asPage={isMobile}
      />

      <MoveOccurrenceModal
        occurrence={activeMoveTarget?.occ ?? null}
        initialTargetDate={activeMoveTarget?.targetDate ?? null}
        onClose={() => (isMobile ? goMobileBack() : setMoveTarget(null))}
        tasks={tasks}
        allOccurrences={occurrences}
        settings={settings}
        todayIso={todayIso}
        onConfirmMove={handleConfirmMove}
        asPage={isMobile}
      />

      <SkipConfirmModal
        occurrence={activeSkipTarget}
        task={skipTaskDef}
        onClose={() => (isMobile ? goMobileBack() : setSkipTarget(null))}
        onConfirmSkip={handleConfirmSkip}
        asPage={isMobile}
      />

      <SettingsBackupModal
        isOpen={settingsOpen}
        onClose={() => (isMobile ? goMobileBack() : setIsSettingsOpen(false))}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onResetSeed={handleResetSeed}
        onOpenAbout={openAbout}
        onReplayTour={() => setIsOnboardingOpen(true)}
        asPage={isMobile}
      />

      <AboutModal
        isOpen={aboutOpen}
        onClose={() => (isMobile ? goMobileBack() : setIsAboutOpen(false))}
        onReplayTour={() => setIsOnboardingOpen(true)}
        onOpenSettings={openSettings}
        asPage={isMobile}
      />

      <OnboardingModal
        isOpen={isOnboardingOpen}
        settings={settings}
        hasExistingUserActivity={hasExistingUserActivity}
        onSkip={handleSkipOnboarding}
        onComplete={handleCompleteOnboarding}
        asPage={isMobile}
      />

      <PastDueModal
        isOpen={pastDueOpen}
        onClose={() => (isMobile ? goMobileBack() : setIsPastDueOpen(false))}
        overdueOccurrences={overdueOccurrences}
        atRiskTasks={atRiskTasks}
        tasks={tasks}
        classes={classes}
        todayIso={todayIso}
        onMarkDone={handleToggleComplete}
        onMoveToDate={(occ, suggestedDate) => openMoveModal(occ, suggestedDate)}
        onRequestSkip={openSkipModal}
        asPage={isMobile}
      />
    </div>
  );
}

export default App;
