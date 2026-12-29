import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  FastForward,
  Lock,
  LockOpen,
  MoreHorizontal,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type {
  ClassMetadata,
  MoveValidation,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { formatCadenceLabel } from '../data/seedData';
import { isFourWeekOrMonthly, validateMove } from '../engine/scheduler';
import {
  formatShortDate,
  formatWeekdayShort,
  getDayOfWeekUTC,
  getMonthDates,
  getTodayISO,
  getWeekDates,
  getWeekStart,
} from '../utils/dates';
import { getLoadVisual } from '../utils/loadGradient';
import type { TaskAttention } from '../utils/taskAttention';
import { isDateInBlackout } from '../utils/weekdayRules';
import { CategoryBadge } from './CategoryBadge';

interface MonthCalendarProps {
  monthStart: string;
  occurrences: TaskOccurrence[];
  allOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  settings: ScheduleSettings;
  todayIso?: string;
  taskAttentionMap?: Map<string, TaskAttention>;
  scrollToTodaySignal?: number;
  onToggleComplete: (occurrence: TaskOccurrence) => void;
  onRequestSkip: (occurrence: TaskOccurrence) => void;
  onTogglePin: (occurrence: TaskOccurrence) => void;
  onOpenMoveModal: (occurrence: TaskOccurrence) => void;
  onSelectTask?: (taskId: string) => void;
  onDropMove?: (occurrenceId: string, targetDate: string) => void;
  onSelectWeek?: (weekStart: string) => void;
}

export const MonthCalendar: React.FC<MonthCalendarProps> = ({
  monthStart,
  occurrences,
  allOccurrences,
  tasks,
  classes,
  settings,
  todayIso,
  taskAttentionMap,
  scrollToTodaySignal = 0,
  onToggleComplete,
  onRequestSkip,
  onTogglePin,
  onOpenMoveModal,
  onSelectTask,
  onDropMove,
  onSelectWeek,
}) => {
  const [expandedOccId, setExpandedOccId] = React.useState<string | null>(null);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = React.useState<string | null>(null);
  const todayCellRef = React.useRef<HTMLDivElement | null>(null);
  const lastHandledSignalRef = React.useRef(scrollToTodaySignal);
  const today = todayIso ?? getTodayISO();
  const dates = React.useMemo(() => getMonthDates(monthStart), [monthStart]);

  React.useEffect(() => {
    if (scrollToTodaySignal <= lastHandledSignalRef.current) return;
    lastHandledSignalRef.current = scrollToTodaySignal;
    if (typeof window === 'undefined') return;
    if (!dates.includes(today) || !todayCellRef.current) return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    todayCellRef.current.scrollIntoView({
      block: 'center',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [today, dates, scrollToTodaySignal]);
  const taskMap = React.useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((item) => [item.classCode, item])),
    [classes],
  );
  const draggingOcc = React.useMemo(
    () => allOccurrences.find((o) => o.occurrenceId === draggingId) ?? null,
    [allOccurrences, draggingId],
  );
  const dragValidationByDate = React.useMemo(() => {
    const map = new Map<string, MoveValidation>();
    if (!draggingOcc || !onDropMove) return map;
    for (const d of dates) {
      if (d === draggingOcc.scheduledDate) continue;
      map.set(d, validateMove(draggingOcc, d, tasks, allOccurrences, settings));
    }
    return map;
  }, [draggingOcc, onDropMove, dates, tasks, allOccurrences, settings]);
  const visibleByDay = React.useMemo(() => {
    const map = new Map<string, TaskOccurrence[]>();
    for (const date of dates) map.set(date, []);
    for (const occurrence of occurrences) {
      map.get(occurrence.scheduledDate)?.push(occurrence);
    }
    return map;
  }, [dates, occurrences]);
  const loadByDay = React.useMemo(() => {
    const map = new Map<string, { count: number; points: number }>();
    for (const date of dates) map.set(date, { count: 0, points: 0 });
    for (const occurrence of allOccurrences) {
      if (occurrence.status === 'skipped') continue;
      const entry = map.get(occurrence.scheduledDate);
      if (!entry) continue;
      const task = taskMap.get(occurrence.taskId);
      if (!task) continue;
      entry.count += 1;
      entry.points += task.effortWeight;
    }
    return map;
  }, [allOccurrences, dates, taskMap]);

  const weekdayDates = getWeekDates(getWeekStart(monthStart, settings.weekStartsOn));
  const leadingDays = (getDayOfWeekUTC(monthStart) - settings.weekStartsOn + 7) % 7;

  const weeks = React.useMemo(() => {
    const cells: Array<string | null> = [
      ...Array.from({ length: leadingDays }, () => null),
      ...dates,
    ];
    while (cells.length % 7 !== 0) cells.push(null);

    const rows: Array<{
      weekIndex: number;
      cells: Array<string | null>;
      firstDate: string;
      lastDate: string;
      taskCount: number;
      points: number;
    }> = [];

    for (let i = 0; i < cells.length; i += 7) {
      const slice = cells.slice(i, i + 7);
      const validDates = slice.filter((d): d is string => d !== null);
      let taskCount = 0;
      let points = 0;
      for (const d of validDates) {
        const stats = loadByDay.get(d);
        if (stats) {
          taskCount += stats.count;
          points += stats.points;
        }
      }
      rows.push({
        weekIndex: i / 7 + 1,
        cells: slice,
        firstDate: validDates[0] ?? monthStart,
        lastDate: validDates[validDates.length - 1] ?? monthStart,
        taskCount,
        points,
      });
    }
    return rows;
  }, [dates, leadingDays, loadByDay, monthStart]);

  return (
    <section aria-label="Monthly schedule" className="space-y-3">
      {/* Desktop Weekday Header */}
      <div className="rs-panel hidden grid-cols-7 gap-2 rounded-xl px-2 py-2 lg:grid">
        {weekdayDates.map((date) => (
          <div
            key={date}
            className="text-center text-xs font-semibold uppercase tracking-wide text-[var(--rs-ink-secondary)]"
          >
            {formatWeekdayShort(date)}
          </div>
        ))}
      </div>

      {/* Distinct Week Rows */}
      <div className="space-y-4">
        {weeks.map((week) => {
          const weekVisual = getLoadVisual(week.points, settings.weeklyCapacityPoints);
          const hasToday = week.cells.includes(today);

          return (
            <div
              key={week.weekIndex}
              className={`rs-surface-card overflow-hidden rounded-xl border bg-[var(--rs-surface)] shadow-[var(--rs-shadow-xs)] ${
                hasToday ? 'border-[var(--rs-accent-soft-border)]' : 'border-[var(--rs-border)]'
              }`}
            >
              {/* Week Divider Header */}
              <div
                data-month-week-header="true"
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {onSelectWeek ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectWeek(getWeekStart(week.firstDate, settings.weekStartsOn))
                      }
                      className="inline-flex min-h-7 cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left hover:bg-[var(--rs-accent-soft)] hover:text-[var(--rs-accent-soft-ink)]"
                      title={`Open Week ${week.weekIndex} in Week view`}
                    >
                      <span className="font-semibold text-[var(--rs-ink)]">
                        Week {week.weekIndex}
                      </span>
                      <span className="tabular-nums text-[var(--rs-ink-secondary)]">
                        {formatShortDate(week.firstDate)} – {formatShortDate(week.lastDate)}
                      </span>
                    </button>
                  ) : (
                    <>
                      <span className="font-semibold text-[var(--rs-ink)]">
                        Week {week.weekIndex}
                      </span>
                      <span className="tabular-nums text-[var(--rs-ink-secondary)]">
                        {formatShortDate(week.firstDate)} – {formatShortDate(week.lastDate)}
                      </span>
                    </>
                  )}
                  {hasToday && (
                    <span className="rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-accent-soft-ink)]">
                      Current week
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-[11px] font-medium text-[var(--rs-ink-secondary)]">
                    {week.taskCount} {week.taskCount === 1 ? 'task' : 'tasks'} · {week.points} pts
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
                  >
                    {weekVisual.label}
                  </span>
                </div>
              </div>

              {/* 7-Day Grid for This Week */}
              <div
                data-month-week-grid="true"
                className="grid grid-cols-1 divide-y divide-[var(--rs-border)] sm:grid-cols-2 sm:gap-px sm:divide-y-0 sm:bg-[var(--rs-border)] lg:grid-cols-7"
              >
                {week.cells.map((date, cellIdx) => {
                  if (!date) {
                    return (
                      <div
                        key={`empty-${week.weekIndex}-${cellIdx}`}
                        aria-hidden="true"
                        className="hidden min-h-32 bg-[var(--rs-surface-subtle)]/70 lg:block"
                      />
                    );
                  }

                  const dayOccurrences = visibleByDay.get(date) ?? [];
                  const dayStats = loadByDay.get(date) ?? { count: 0, points: 0 };
                  const loadVisual = getLoadVisual(dayStats.points, settings.dailyCapacityPoints);
                  const isToday = date === today;
                  const dropInfo = dragValidationByDate.get(date);
                  const isDragOver = dragOverDate === date;

                  let dropZoneClass = 'bg-[var(--rs-surface)]';
                  if (onDropMove && draggingOcc && date !== draggingOcc.scheduledDate && dropInfo) {
                    if (isDragOver) {
                      if (dropInfo.severity === 'error') {
                        dropZoneClass =
                          'bg-[var(--rs-danger-bg)] ring-2 ring-inset ring-[var(--rs-danger-solid)]';
                      } else if (dropInfo.severity === 'warning') {
                        dropZoneClass =
                          'bg-[var(--rs-warning-bg)] ring-2 ring-inset ring-[var(--rs-warning-solid)]';
                      } else {
                        dropZoneClass =
                          'bg-[var(--rs-success-bg)] ring-2 ring-inset ring-[var(--rs-success-solid)]';
                      }
                    } else if (dropInfo.severity === 'optimal') {
                      dropZoneClass = 'bg-[var(--rs-success-bg)]/35';
                    } else if (dropInfo.severity === 'error') {
                      dropZoneClass = 'bg-[var(--rs-danger-bg)]/35';
                    }
                  }

                  const blackout = isDateInBlackout(date, settings.blackoutWindows);

                  return (
                    <div
                      key={date}
                      ref={isToday ? todayCellRef : undefined}
                      data-today-cell={isToday ? 'true' : undefined}
                      onDragOver={(e) => {
                        if (!onDropMove || !draggingOcc || draggingOcc.scheduledDate === date) return;
                        e.preventDefault();
                        if (dragOverDate !== date) setDragOverDate(date);
                      }}
                      onDragLeave={(e) => {
                        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                        if (dragOverDate === date) setDragOverDate(null);
                      }}
                      onDrop={(e) => {
                        if (!onDropMove) return;
                        e.preventDefault();
                        const occId = e.dataTransfer.getData('text/plain') || draggingId;
                        setDragOverDate(null);
                        setDraggingId(null);
                        if (occId) onDropMove(occId, date);
                      }}
                      className={`relative flex min-h-28 scroll-mt-24 flex-col transition-colors duration-150 sm:min-h-36 ${dropZoneClass} ${
                        isToday && !isDragOver ? 'ring-2 ring-inset ring-[var(--rs-accent)]' : ''
                      }`}
                    >
                      {/* Day Header Strip */}
                      <div
                        className="flex items-center justify-between gap-1.5 border-b border-[var(--rs-border)] px-2.5 py-1.5"
                        style={{
                          backgroundColor: isToday
                            ? 'var(--rs-accent-soft)'
                            : dayStats.points > 0
                              ? loadVisual.headerGradient
                              : undefined,
                        }}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink)]">
                          <span className="text-[11px] font-semibold uppercase text-[var(--rs-ink-secondary)] lg:hidden">
                            {formatWeekdayShort(date)}
                          </span>
                          <span className="tabular-nums">{Number(date.slice(-2))}</span>
                          {isToday && (
                            <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-accent-ink)]">
                              Today
                            </span>
                          )}
                        </span>
                        {dayStats.points > 0 && (
                          <span
                            title={`${dayStats.points} effort ${dayStats.points === 1 ? 'point' : 'points'}`}
                            className={`tabular-nums rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
                          >
                            {dayStats.points} pt
                          </span>
                        )}
                      </div>

                      {blackout && (
                        <div className="mx-2 mt-1.5 truncate rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--rs-info-ink)]">
                          Away · {blackout.label}
                        </div>
                      )}

                      {/* Day Tasks */}
                      <div className="relative flex flex-1 flex-col gap-1.5 p-2">
                        {isDragOver && dropInfo && (
                          <div
                            role="status"
                            className={`pointer-events-none absolute inset-x-1 top-1 z-20 rounded border px-1.5 py-1 text-[11px] font-medium shadow-[var(--rs-shadow-sm)] ${
                              dropInfo.severity === 'error'
                                ? 'border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)]'
                                : dropInfo.severity === 'warning'
                                  ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
                                  : 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]'
                            }`}
                          >
                            <div className="flex items-start gap-1">
                              {dropInfo.severity === 'error' ? (
                                <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                              ) : dropInfo.severity === 'warning' ? (
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                              )}
                              <span>{dropInfo.reasons[0]}</span>
                            </div>
                          </div>
                        )}

                        {dayOccurrences.length === 0 ? (
                          <div
                            aria-hidden="true"
                            className="flex flex-1 items-center justify-center text-xs text-[var(--rs-ink-muted)]/60"
                          >
                            —
                          </div>
                        ) : (
                          dayOccurrences.map((occurrence) => {
                            const task = taskMap.get(occurrence.taskId);
                            if (!task) return null;
                            const cls = classMap.get(task.classCode);
                            const classColor = cls?.colorHex ?? '#0F6B5E';
                            const isCompleted = occurrence.status === 'completed';
                            const isSkipped = occurrence.status === 'skipped';
                            const isOverdue =
                              occurrence.status === 'pending' && occurrence.scheduledDate < today;
                            const attention = taskAttentionMap?.get(task.id);
                            const is4W = isFourWeekOrMonthly(task);

                            return (
                              <article
                                key={occurrence.occurrenceId}
                                draggable={Boolean(onDropMove && !isCompleted && !isSkipped)}
                                onDragStart={(e) => {
                                  if (!onDropMove) return;
                                  e.dataTransfer.setData('text/plain', occurrence.occurrenceId);
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDraggingId(occurrence.occurrenceId);
                                }}
                                onDragEnd={() => {
                                  setDraggingId(null);
                                  setDragOverDate(null);
                                }}
                                className={`overflow-hidden rounded-lg border p-2 transition-colors ${
                                  isCompleted
                                    ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)]'
                                    : isSkipped
                                      ? 'border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] opacity-80'
                                      : onDropMove
                                        ? 'cursor-grab border-[var(--rs-border)] bg-[var(--rs-surface)] hover:border-[var(--rs-border-strong)] active:cursor-grabbing'
                                        : 'border-[var(--rs-border)] bg-[var(--rs-surface)]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <div className="flex min-w-0 flex-1 items-start gap-1.5">
                                    <span
                                      aria-hidden="true"
                                      className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full ring-1 ring-black/10"
                                      style={{ backgroundColor: classColor }}
                                    />
                                    {onSelectTask ? (
                                      <button
                                        type="button"
                                        onClick={() => onSelectTask(task.id)}
                                        className={`min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-semibold leading-snug hover:underline ${
                                          isCompleted
                                            ? 'text-[var(--rs-success-ink)] line-through'
                                            : isSkipped
                                              ? 'text-[var(--rs-ink-muted)] line-through'
                                              : 'text-[var(--rs-ink)] hover:text-[var(--rs-accent-text)]'
                                        }`}
                                        title={`View history for ${task.label} (${task.id}) · ${formatCadenceLabel(task.cadenceType, task.intervalDays)}`}
                                        aria-label={`View history for ${task.label} (${task.id})`}
                                      >
                                        {task.label}
                                      </button>
                                    ) : (
                                      <p
                                        className={`min-w-0 flex-1 truncate text-xs font-semibold leading-snug ${
                                          isCompleted
                                            ? 'text-[var(--rs-success-ink)] line-through'
                                            : isSkipped
                                              ? 'text-[var(--rs-ink-muted)] line-through'
                                              : 'text-[var(--rs-ink)]'
                                        }`}
                                        title={`${task.label} (${task.id}) · ${formatCadenceLabel(task.cadenceType, task.intervalDays)}`}
                                      >
                                        {task.label}
                                      </p>
                                    )}
                                  </div>
                                  <span className="shrink-0 tabular-nums text-[11px] text-[var(--rs-ink-muted)]">
                                    {task.effortWeight}p
                                  </span>
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                  <CategoryBadge
                                    classMeta={cls}
                                    classCode={task.classCode}
                                    size="xs"
                                  />
                                  {is4W && (
                                    <span className="shrink-0 rounded border border-[var(--rs-periodic-border)] bg-[var(--rs-periodic-bg)] px-1 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-periodic-ink)]">
                                      4W
                                    </span>
                                  )}
                                  {task.recurrenceMode === 'floating' && (
                                    <span
                                      className="shrink-0 rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-info-ink)]"
                                      title="Floating recurrence"
                                    >
                                      Float
                                    </span>
                                  )}
                                  {task.checklist && task.checklist.length > 0 && (
                                    <span
                                      className="shrink-0 tabular-nums rounded border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-1 py-0.5 text-[11px] font-medium leading-none text-[var(--rs-ink-secondary)]"
                                      title="Checklist progress"
                                    >
                                      {(occurrence.completedChecklistIds ?? []).filter((id) =>
                                        task.checklist!.some((s) => s.id === id),
                                      ).length}
                                      /{task.checklist.length}
                                    </span>
                                  )}
                                  {occurrence.isPinned && (
                                    <Lock
                                      className="h-3 w-3 shrink-0 text-[var(--rs-warning-ink)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {isOverdue && (
                                    <span className="shrink-0 rounded border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-1 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-danger-ink)]">
                                      Due
                                    </span>
                                  )}
                                  {occurrence.status === 'pending' && attention?.isAtRisk && (
                                    <span
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-1 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-warning-ink)]"
                                      title={`Missed or skipped ${attention.consecutiveMisses} times in a row`}
                                    >
                                      <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                      {attention.consecutiveMisses}×
                                    </span>
                                  )}
                                </div>

                                {isCompleted ? (
                                  <div className="mt-1.5 flex items-center justify-between border-t border-[var(--rs-success-border)] pt-1 text-[11px] font-medium text-[var(--rs-success-ink)]">
                                    <span>Done</span>
                                    <button
                                      type="button"
                                      onClick={() => onToggleComplete(occurrence)}
                                      title="Mark as not done"
                                      aria-label={`Undo completion for ${task.id}`}
                                      className="inline-flex min-h-6 cursor-pointer items-center gap-0.5 rounded px-1 text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]"
                                    >
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                      Undo
                                    </button>
                                  </div>
                                ) : isSkipped ? (
                                  <div className="mt-1.5 border-t border-[var(--rs-border)] pt-1 text-[11px] text-[var(--rs-ink-muted)]">
                                    Skipped
                                  </div>
                                ) : (
                                  <div className="mt-1.5 border-t border-[var(--rs-border)] pt-1">
                                    <div className="flex items-center justify-between gap-1">
                                      <div className="flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          onClick={() => onToggleComplete(occurrence)}
                                          title="Mark done"
                                          aria-label={`Mark ${task.id} done`}
                                          className="inline-flex min-h-6 cursor-pointer items-center gap-1 rounded border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-1.5 text-[11px] font-semibold text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]"
                                        >
                                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                          Done
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onRequestSkip(occurrence)}
                                          title="Skip this task"
                                          aria-label={`Skip ${task.id}`}
                                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--rs-ink-muted)] hover:bg-[var(--rs-warning-bg)] hover:text-[var(--rs-warning-ink)]"
                                        >
                                          <FastForward className="h-3 w-3" aria-hidden="true" />
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedOccId((cur) =>
                                            cur === occurrence.occurrenceId
                                              ? null
                                              : occurrence.occurrenceId,
                                          )
                                        }
                                        aria-expanded={expandedOccId === occurrence.occurrenceId}
                                        aria-label={`More actions for ${task.id}`}
                                        title="Move or pin"
                                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--rs-ink-muted)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)]"
                                      >
                                        <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>

                                    {expandedOccId === occurrence.occurrenceId && (
                                      <div className="mt-1 flex items-center justify-end gap-0.5 border-t border-[var(--rs-border)] pt-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExpandedOccId(null);
                                            onOpenMoveModal(occurrence);
                                          }}
                                          title="Move to another date"
                                          aria-label={`Move ${task.id}`}
                                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)]"
                                        >
                                          <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExpandedOccId(null);
                                            onTogglePin(occurrence);
                                          }}
                                          title={
                                            occurrence.isPinned ? 'Unpin date' : 'Keep on this date'
                                          }
                                          aria-label={`${occurrence.isPinned ? 'Unpin' : 'Keep'} ${task.id} on this date`}
                                          className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded ${
                                            occurrence.isPinned
                                              ? 'bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]'
                                              : 'text-[var(--rs-ink-muted)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)]'
                                          }`}
                                        >
                                          {occurrence.isPinned ? (
                                            <Lock className="h-3 w-3" aria-hidden="true" />
                                          ) : (
                                            <LockOpen className="h-3 w-3" aria-hidden="true" />
                                          )}
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </article>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
