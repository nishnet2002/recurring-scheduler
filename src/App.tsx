import React from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Database,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Undo2,
} from 'lucide-react';
import { AddTaskModal } from './components/AddTaskModal';
import { MoveOccurrenceModal } from './components/MoveOccurrenceModal';
import { SettingsBackupModal } from './components/SettingsBackupModal';
import { SkipConfirmModal } from './components/SkipConfirmModal';
import { TaskCatalogDrawer } from './components/TaskCatalogDrawer';
import { WeeklyCalendar } from './components/WeeklyCalendar';
import { YearHeatmap } from './components/YearHeatmap';
import { extractClassCode, getDefaultClassColor } from './data/seedData';
import {
  createExportBundle,
  initializeOrLoadState,
  resetToSeedState,
  saveFullState,
  validateImportBundle,
} from './db/database';
import {
  computeScheduleMetrics,
  isFourWeekOrMonthly,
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
  formatShortDate,
  getTodayISO,
  getWeekDates,
  getWeekStart,
  maxISO,
} from './utils/dates';
import { getLoadVisual } from './utils/loadGradient';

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
  const [undoStack, setUndoStack] = React.useState<ScheduleSnapshot[]>([]);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState('');
  const [classFilter, setClassFilter] = React.useState<string>('ALL');
  const [cadenceFilter, setCadenceFilter] = React.useState<'ALL' | CadenceType>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | OccurrenceStatus>('ALL');

  // Modals & Drawers
  const [isCatalogOpen, setIsCatalogOpen] = React.useState(false);
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [moveTarget, setMoveTarget] = React.useState<{
    occ: TaskOccurrence;
    targetDate?: string;
  } | null>(null);
  const [skipTarget, setSkipTarget] = React.useState<TaskOccurrence | null>(null);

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
    initializeOrLoadState()
      .then((loaded) => {
        if (!mounted) return;
        setClasses(loaded.classes);
        setTasks(loaded.tasks);
        setOccurrences(loaded.occurrences);
        setSettings(loaded.settings);
        setSelectedWeekStart(
          getWeekStart(getTodayISO(), loaded.settings.weekStartsOn),
        );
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
        ? `${occ.taskId} accomplished & saved to Chrome IndexedDB.`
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
        `Moved ${occ.taskId} to ${formatShortDate(targetDate)} and rebalanced ${res.summary.movedCount} future occurrences.`,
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
      setMoveTarget({ occ, targetDate });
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
      `Skipped ${occ.taskId} on ${formatShortDate(occ.scheduledDate)} & rebalanced future window (${res.summary.movedCount} adjusted).`,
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
            name: `Class ${newTask.classCode}`,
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
      `Added ${newTask.id} (${newTask.label}) from ${formatShortDate(effectiveFrom)} and rebalanced ${res.summary.movedCount} future tasks.`,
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
            name: `Class ${updated.classCode}`,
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
        ? `Updated ${updated.id} & rebalanced future schedule.`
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
    showToast('Class names & colors saved.', 'success');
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
      setSelectedWeekStart(
        getWeekStart(parsed.settings.horizonStartDate, parsed.settings.weekStartsOn),
      );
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
    showToast('Schedule reset to default 15 seed tasks.', 'info');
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

  const currentWeekStats = React.useMemo(() => {
    if (!selectedWeekStart || !settings) {
      return { count: 0, points: 0, fourWeekCount: 0, completedCount: 0 };
    }
    const dates = new Set(getWeekDates(selectedWeekStart));
    let count = 0;
    let points = 0;
    let fourWeekCount = 0;
    let weekCompleted = 0;
    for (const occ of occurrences) {
      if (!dates.has(occ.scheduledDate) || occ.status === 'skipped') continue;
      const t = taskMap.get(occ.taskId);
      count++;
      points += t ? t.effortWeight : 1;
      if (t && isFourWeekOrMonthly(t)) fourWeekCount++;
      if (occ.status === 'completed') weekCompleted++;
    }
    return { count, points, fourWeekCount, completedCount: weekCompleted };
  }, [selectedWeekStart, settings, occurrences, taskMap]);

  if (loading || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm font-medium text-slate-700 shadow-xs">
          Loading 1-year schedule from Chrome IndexedDB...
        </div>
      </div>
    );
  }

  const weekEnd = addDays(selectedWeekStart, 6);
  const weekVisual = getLoadVisual(
    currentWeekStats.points,
    settings.weeklyCapacityPoints,
  );
  const weekFillPct = Math.min(
    100,
    Math.round(
      (currentWeekStats.points / Math.max(1, settings.weeklyCapacityPoints)) * 100,
    ),
  );
  const horizonEnd = addDays(settings.horizonStartDate, settings.horizonDays - 1);
  const firstWeek = getWeekStart(settings.horizonStartDate, settings.weekStartsOn);
  const lastWeek = getWeekStart(horizonEnd, settings.weekStartsOn);

  const skipTaskDef = skipTarget ? taskMap.get(skipTarget.taskId) ?? null : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Application Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Recurring Schedule Automation
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <Database className="h-3.5 w-3.5" />
                  Chrome IndexedDB Synced
                </span>
                <span>•</span>
                <span className="tabular-nums">
                  {formatShortDate(settings.horizonStartDate)} –{' '}
                  {formatShortDate(horizonEnd)} ({settings.horizonDays}d)
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Plus className="h-4 w-4" />
              Add Task
            </button>

            <button
              type="button"
              onClick={() => setIsCatalogOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Tag className="h-4 w-4 text-slate-600" />
              Labels & Classes ({tasks.length})
            </button>

            <button
              type="button"
              onClick={handleRebalanceFromToday}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              title="Rebalance all future unpinned occurrences from today onward"
            >
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Rebalance Future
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
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Undo2 className="h-4 w-4" />
              Undo
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white p-2 text-slate-700 transition-colors hover:bg-slate-50"
              title="Settings, Export & Reset"
              aria-label="Settings and backup"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-5 sm:px-6">
        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xs ${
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
                className="cursor-pointer rounded bg-white/80 px-2 py-1 font-semibold underline hover:bg-white"
              >
                Undo
              </button>
            )}
          </div>
        )}

        {/* Schedule Health Metrics Bar */}
        <section
          aria-label="Schedule Health Metrics"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>4-Week Overlaps</span>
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
              {metrics.fourWeekWithAnyOverlap} days shared w/ other tasks
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="text-xs font-medium text-slate-600">
              Cooldown Duplicates
            </div>
            <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
              {metrics.cooldownViolations}
            </p>
            <p className="text-[11px] text-slate-500">
              No 4-wk repeat inside 28 days
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="text-xs font-medium text-slate-600">Peak Daily Load</div>
            <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
              {metrics.peakDailyTasks} tasks • {metrics.peakDailyLoad} pts
            </p>
            <p className="text-[11px] text-slate-500">
              Target cap: {settings.dailyCapacityPoints} pts/day
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="text-xs font-medium text-slate-600">Accomplished</div>
            <p className="tabular-nums mt-1 text-xl font-bold text-slate-900">
              {completedCount}{' '}
              <span className="text-sm font-normal text-slate-500">
                / {metrics.totalActiveOccurrences}
              </span>
            </p>
            <p className="text-[11px] text-slate-500">Saved locally in browser</p>
          </div>
        </section>

        {/* 52-Week Overview Heatmap */}
        <YearHeatmap
          occurrences={filteredOccurrences}
          tasks={tasks}
          settings={settings}
          selectedWeekStart={selectedWeekStart}
          onSelectWeek={(ws) => setSelectedWeekStart(ws)}
        />

        {/* Weekly Calendar Header, Gradient Meter & Filters */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                <button
                  type="button"
                  disabled={selectedWeekStart <= firstWeek}
                  onClick={() => setSelectedWeekStart(addDays(selectedWeekStart, -7))}
                  className="cursor-pointer rounded-l-lg p-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Previous week"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedWeekStart(
                      getWeekStart(
                        maxISO(getTodayISO(), settings.horizonStartDate),
                        settings.weekStartsOn,
                      ),
                    )
                  }
                  className="cursor-pointer border-x border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Today
                </button>
                <button
                  type="button"
                  disabled={selectedWeekStart >= lastWeek}
                  onClick={() => setSelectedWeekStart(addDays(selectedWeekStart, 7))}
                  className="cursor-pointer rounded-r-lg p-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label="Next week"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {formatShortDate(selectedWeekStart)} – {formatShortDate(weekEnd)}
                </h2>
                <p className="text-xs text-slate-600">
                  Drag & drop cards between days or click the move icon for cross-week
                  moves.
                </p>
              </div>
            </div>

            {/* Weekly Load Gradient Summary */}
            <div
              className="flex min-w-[240px] flex-col gap-1 rounded-xl border border-slate-200 px-3.5 py-2"
              style={{ background: weekVisual.headerGradient }}
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-800">Weekly Load</span>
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
                    width: `${currentWeekStats.points > 0 ? Math.max(8, weekFillPct) : 0}%`,
                    background: weekVisual.barGradient,
                  }}
                />
              </div>
              <div className="tabular-nums flex justify-between text-[11px] font-medium text-slate-700">
                <span>
                  {currentWeekStats.count} tasks • {currentWeekStats.points}/
                  {settings.weeklyCapacityPoints} pts
                </span>
                <span>{currentWeekStats.fourWeekCount} 4-wk</span>
              </div>
            </div>
          </div>

          {/* Search & Class/Cadence/Status Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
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
                All Classes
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
                    {cls ? cls.name.split('—')[0].trim() : `Class ${code}`}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search code or label..."
                  aria-label="Search tasks"
                  className="w-44 rounded-lg border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by cadence"
                value={cadenceFilter}
                onChange={(e) =>
                  setCadenceFilter(e.target.value as 'ALL' | CadenceType)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="ALL">All Cadences</option>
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
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="completed">Accomplished</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
          </div>
        </section>

        {/* 7-Day Interactive Weekly Calendar */}
        <WeeklyCalendar
          weekStart={selectedWeekStart}
          occurrences={filteredOccurrences}
          allOccurrences={occurrences}
          tasks={tasks}
          classes={classes}
          settings={settings}
          onToggleComplete={handleToggleComplete}
          onRequestSkip={(occ) => setSkipTarget(occ)}
          onTogglePin={handleTogglePin}
          onOpenMoveModal={(occ) => setMoveTarget({ occ })}
          onDropMove={handleDropMove}
        />
      </main>

      {/* Modals & Drawers */}
      <TaskCatalogDrawer
        isOpen={isCatalogOpen}
        onClose={() => setIsCatalogOpen(false)}
        tasks={tasks}
        classes={classes}
        onSaveTask={handleSaveTask}
        onDeleteTask={handleDeleteTask}
        onSaveClasses={handleSaveClasses}
        onOpenAddTask={() => setIsAddOpen(true)}
      />

      <AddTaskModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        existingTasks={tasks}
        classes={classes}
        horizonStartDate={settings.horizonStartDate}
        onAddTask={handleAddTask}
      />

      <MoveOccurrenceModal
        occurrence={moveTarget?.occ ?? null}
        initialTargetDate={moveTarget?.targetDate ?? null}
        onClose={() => setMoveTarget(null)}
        tasks={tasks}
        allOccurrences={occurrences}
        settings={settings}
        onConfirmMove={handleConfirmMove}
      />

      <SkipConfirmModal
        occurrence={skipTarget}
        task={skipTaskDef}
        onClose={() => setSkipTarget(null)}
        onConfirmSkip={handleConfirmSkip}
      />

      <SettingsBackupModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onResetSeed={handleResetSeed}
      />
    </div>
  );
}

export default App;
