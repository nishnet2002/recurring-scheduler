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
      <div className="hidden grid-cols-7 gap-2 rounded-xl border border-slate-200 bg-white px-2 py-2 shadow-2xs lg:grid">
        {weekdayDates.map((date) => (
          <div key={date} className="text-center text-xs font-bold uppercase tracking-wide text-slate-600">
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
              className={`overflow-hidden rounded-xl border bg-white shadow-xs ${
                hasToday ? 'border-indigo-300' : 'border-slate-200'
              }`}
            >
              {/* Week Divider Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-1.5 text-xs">
                <div className="flex items-center gap-2">
                  {onSelectWeek ? (
                    <button
                      type="button"
                      onClick={() => onSelectWeek(getWeekStart(week.firstDate, settings.weekStartsOn))}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-indigo-50 hover:text-indigo-700"
                      title={`Open Week ${week.weekIndex} in Week view`}
                    >
                      <span className="font-bold text-slate-800">
                        Week {week.weekIndex}
                      </span>
                      <span className="tabular-nums text-slate-600">
                        {formatShortDate(week.firstDate)} – {formatShortDate(week.lastDate)}
                      </span>
                    </button>
                  ) : (
                    <>
                      <span className="font-bold text-slate-800">
                        Week {week.weekIndex}
                      </span>
                      <span className="tabular-nums text-slate-600">
                        {formatShortDate(week.firstDate)} – {formatShortDate(week.lastDate)}
                      </span>
                    </>
                  )}
                  {hasToday && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                      Current week
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-[11px] font-medium text-slate-600">
                    {week.taskCount} {week.taskCount === 1 ? 'task' : 'tasks'} · {week.points} pts
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
                  >
                    {weekVisual.label}
                  </span>
                </div>
              </div>

              {/* 7-Day Grid for This Week */}
              <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:gap-px sm:divide-y-0 sm:bg-slate-200 lg:grid-cols-7">
                {week.cells.map((date, cellIdx) => {
                  if (!date) {
                    return (
                      <div
                        key={`empty-${week.weekIndex}-${cellIdx}`}
                        aria-hidden="true"
                        className="hidden min-h-32 bg-slate-50/80 lg:block"
                      />
                    );
                  }

                  const dayOccurrences = visibleByDay.get(date) ?? [];
                  const dayStats = loadByDay.get(date) ?? { count: 0, points: 0 };
                  const loadVisual = getLoadVisual(dayStats.points, settings.dailyCapacityPoints);
                  const isToday = date === today;
                  const dropInfo = dragValidationByDate.get(date);
                  const isDragOver = dragOverDate === date;

                  let dropZoneClass = 'bg-white';
                  if (onDropMove && draggingOcc && date !== draggingOcc.scheduledDate && dropInfo) {
                    if (isDragOver) {
                      if (dropInfo.severity === 'error') {
                        dropZoneClass = 'bg-rose-50/80 ring-2 ring-inset ring-rose-400';
                      } else if (dropInfo.severity === 'warning') {
                        dropZoneClass = 'bg-amber-50/80 ring-2 ring-inset ring-amber-400';
                      } else {
                        dropZoneClass = 'bg-emerald-50/80 ring-2 ring-inset ring-emerald-400';
                      }
                    } else if (dropInfo.severity === 'optimal') {
                      dropZoneClass = 'bg-emerald-50/25';
                    } else if (dropInfo.severity === 'error') {
                      dropZoneClass = 'bg-rose-50/25';
                    }
                  }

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
                        isToday && !isDragOver ? 'ring-2 ring-inset ring-indigo-600/80' : ''
                      }`}
                    >
                      {/* Day Header Strip */}
                      <div
                        className="flex items-center justify-between gap-1.5 border-b border-slate-100 px-2.5 py-1.5"
                        style={{
                          background:
                            dayStats.points > 0 ? loadVisual.headerGradient : undefined,
                        }}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <span className="text-[11px] font-semibold uppercase text-slate-700 lg:hidden">
                            {formatWeekdayShort(date)}
                          </span>
                          <span className="tabular-nums">{Number(date.slice(-2))}</span>
                          {isToday && (
                            <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Today
                            </span>
                          )}
                        </span>
                        {dayStats.points > 0 && (
                          <span
                            title={`${dayStats.points} effort ${dayStats.points === 1 ? 'point' : 'points'}`}
                            className={`tabular-nums rounded border px-1.5 py-0.5 text-[10px] font-semibold ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
                          >
                            {dayStats.points} pt
                          </span>
                        )}
                      </div>

                      {(() => {
                        const blackout = isDateInBlackout(date, settings.blackoutWindows);
                        if (!blackout) return null;
                        return (
                          <div className="mx-2 mt-1.5 truncate rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                            Away · {blackout.label}
                          </div>
                        );
                      })()}

                      {/* Day Tasks */}
                      <div className="relative flex flex-1 flex-col gap-1.5 p-2">
                        {isDragOver && dropInfo && (
                          <div
                            role="status"
                            className={`pointer-events-none absolute inset-x-1 top-1 z-20 rounded border px-1.5 py-1 text-[10px] font-medium shadow-sm ${
                              dropInfo.severity === 'error'
                                ? 'border-rose-300 bg-rose-100/95 text-rose-900'
                                : dropInfo.severity === 'warning'
                                  ? 'border-amber-300 bg-amber-100/95 text-amber-900'
                                  : 'border-emerald-300 bg-emerald-100/95 text-emerald-900'
                            }`}
                          >
                            <div className="flex items-start gap-1">
                              {dropInfo.severity === 'error' ? (
                                <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                              ) : dropInfo.severity === 'warning' ? (
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                              ) : (
                                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                              )}
                              <span>{dropInfo.reasons[0]}</span>
                            </div>
                          </div>
                        )}

                        {dayOccurrences.length === 0 ? (
                          <div
                            aria-hidden="true"
                            className="flex flex-1 items-center justify-center text-[11px] text-slate-300"
                          >
                            —
                          </div>
                        ) : (
                          dayOccurrences.map((occurrence) => {
                            const task = taskMap.get(occurrence.taskId);
                            if (!task) return null;
                            const cls = classMap.get(task.classCode);
                            const classColor = cls?.colorHex ?? '#4F46E5';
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
                                className={`overflow-hidden rounded-md border border-l-4 p-1.5 shadow-2xs ${
                                  isCompleted
                                    ? 'border-emerald-200 bg-emerald-50/60'
                                    : isSkipped
                                      ? 'border-dashed border-slate-300 bg-slate-100/80 opacity-75'
                                      : onDropMove
                                        ? 'cursor-grab border-slate-200 bg-white active:cursor-grabbing'
                                        : 'border-slate-200 bg-white'
                                }`}
                                style={{ borderLeftColor: classColor }}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  {onSelectTask ? (
                                    <button
                                      type="button"
                                      onClick={() => onSelectTask(task.id)}
                                      className={`min-w-0 flex-1 cursor-pointer truncate text-left text-[11px] font-bold hover:underline focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                                        isCompleted || isSkipped
                                          ? 'text-slate-500 line-through'
                                          : 'text-slate-900'
                                      }`}
                                      title={`View history for ${task.label} (${task.id}) · ${formatCadenceLabel(task.cadenceType, task.intervalDays)}`}
                                      aria-label={`View history for ${task.label} (${task.id})`}
                                    >
                                      {task.label}
                                    </button>
                                  ) : (
                                    <p
                                      className={`min-w-0 flex-1 truncate text-[11px] font-bold ${
                                        isCompleted || isSkipped
                                          ? 'text-slate-500 line-through'
                                          : 'text-slate-900'
                                      }`}
                                      title={`${task.label} (${task.id}) · ${formatCadenceLabel(task.cadenceType, task.intervalDays)}`}
                                    >
                                      {task.label}
                                    </p>
                                  )}
                                  <span className="shrink-0 tabular-nums text-[10px] text-slate-500">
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
                                    <span className="shrink-0 rounded bg-violet-100 px-1 py-0.5 text-[9px] font-semibold leading-none text-violet-800">
                                      4W
                                    </span>
                                  )}
                                  {task.recurrenceMode === 'floating' && (
                                    <span
                                      className="shrink-0 rounded border border-sky-200 bg-sky-50 px-1 py-0.5 text-[9px] font-semibold leading-none text-sky-800"
                                      title="Floating recurrence"
                                    >
                                      Float
                                    </span>
                                  )}
                                  {task.checklist && task.checklist.length > 0 && (
                                    <span
                                      className="shrink-0 tabular-nums rounded bg-slate-100 px-1 py-0.5 text-[9px] font-medium leading-none text-slate-700"
                                      title="Checklist progress"
                                    >
                                      {(occurrence.completedChecklistIds ?? []).filter((id) =>
                                        task.checklist!.some((s) => s.id === id),
                                      ).length}
                                      /{task.checklist.length}
                                    </span>
                                  )}
                                  {occurrence.isPinned && (
                                    <Lock className="h-2.5 w-2.5 shrink-0 text-amber-700" />
                                  )}
                                  {isOverdue && (
                                    <span className="shrink-0 rounded bg-rose-100 px-1 py-0.5 text-[9px] font-semibold leading-none text-rose-800">
                                      Due
                                    </span>
                                  )}
                                  {occurrence.status === 'pending' && attention?.isAtRisk && (
                                    <span
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold leading-none text-amber-900"
                                      title={`Missed or skipped ${attention.consecutiveMisses} times in a row`}
                                    >
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      {attention.consecutiveMisses}×
                                    </span>
                                  )}
                                </div>

                                {isCompleted ? (
                                  <div className="mt-1 flex items-center justify-between border-t border-emerald-200/70 pt-1 text-[10px] font-medium text-emerald-800">
                                    <span>Done</span>
                                    <button
                                      type="button"
                                      onClick={() => onToggleComplete(occurrence)}
                                      title="Mark as not done"
                                      aria-label={`Undo completion for ${task.id}`}
                                      className="inline-flex h-5 cursor-pointer items-center gap-0.5 rounded px-1 text-slate-600 hover:bg-emerald-100"
                                    >
                                      <RotateCcw className="h-3 w-3" />
                                      Undo
                                    </button>
                                  </div>
                                ) : isSkipped ? (
                                  <div className="mt-1 border-t border-slate-200 pt-1 text-[10px] text-slate-500">
                                    Skipped
                                  </div>
                                ) : (
                                  <div className="mt-1 border-t border-slate-100 pt-1">
                                    <div className="flex items-center justify-between gap-1">
                                      <div className="flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          onClick={() => onToggleComplete(occurrence)}
                                          title="Mark done"
                                          aria-label={`Mark ${task.id} done`}
                                          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded bg-emerald-50 px-1.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                        >
                                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                          Done
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onRequestSkip(occurrence)}
                                          title="Skip this task"
                                          aria-label={`Skip ${task.id}`}
                                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-600 hover:bg-amber-50 hover:text-amber-800"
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
                                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                      >
                                        <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>

                                    {expandedOccId === occurrence.occurrenceId && (
                                      <div className="mt-1 flex items-center justify-end gap-0.5 border-t border-slate-100 pt-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExpandedOccId(null);
                                            onOpenMoveModal(occurrence);
                                          }}
                                          title="Move to another date"
                                          aria-label={`Move ${task.id}`}
                                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                        >
                                          <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setExpandedOccId(null);
                                            onTogglePin(occurrence);
                                          }}
                                          title={occurrence.isPinned ? 'Unpin date' : 'Keep on this date'}
                                          aria-label={`${occurrence.isPinned ? 'Unpin' : 'Keep'} ${task.id} on this date`}
                                          className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded ${
                                            occurrence.isPinned
                                              ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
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
