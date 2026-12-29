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
  StickyNote,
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
import { formatShortDate, formatWeekdayShort, getTodayISO, getWeekDates } from '../utils/dates';
import { getLoadVisual } from '../utils/loadGradient';
import type { TaskAttention } from '../utils/taskAttention';
import { isDateInBlackout } from '../utils/weekdayRules';
import { CategoryBadge } from './CategoryBadge';

interface WeeklyCalendarProps {
  weekStart: string;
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
  onDropMove: (occurrenceId: string, targetDate: string) => void;
  onSelectTask?: (taskId: string) => void;
}

export const WeeklyCalendar: React.FC<WeeklyCalendarProps> = ({
  weekStart,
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
  onDropMove,
  onSelectTask,
}) => {
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = React.useState<string | null>(null);
  const [expandedOccId, setExpandedOccId] = React.useState<string | null>(null);
  const todayCardRef = React.useRef<HTMLDivElement | null>(null);
  const lastHandledSignalRef = React.useRef(scrollToTodaySignal);

  const today = todayIso ?? getTodayISO();
  const weekDates = React.useMemo(() => getWeekDates(weekStart), [weekStart]);

  React.useEffect(() => {
    if (scrollToTodaySignal <= lastHandledSignalRef.current) return;
    lastHandledSignalRef.current = scrollToTodaySignal;
    if (typeof window === 'undefined' || window.innerWidth >= 768) return;
    if (!weekDates.includes(today) || !todayCardRef.current) return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    todayCardRef.current.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [today, weekDates, scrollToTodaySignal]);
  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const draggingOcc = React.useMemo(
    () => allOccurrences.find((o) => o.occurrenceId === draggingId) ?? null,
    [allOccurrences, draggingId],
  );

  // Compute day buckets from filtered visible occurrences AND full day load from allOccurrences
  const visibleByDay = React.useMemo(() => {
    const map = new Map<string, TaskOccurrence[]>();
    for (const d of weekDates) map.set(d, []);
    for (const occ of occurrences) {
      const list = map.get(occ.scheduledDate);
      if (list) list.push(occ);
    }
    return map;
  }, [occurrences, weekDates]);

  const fullDayStats = React.useMemo(() => {
    const map = new Map<string, { count: number; points: number; hasFourWeek: boolean }>();
    for (const d of weekDates) map.set(d, { count: 0, points: 0, hasFourWeek: false });
    for (const occ of allOccurrences) {
      const stats = map.get(occ.scheduledDate);
      if (!stats || occ.status === 'skipped') continue;
      const t = taskMap.get(occ.taskId);
      if (!t) continue;
      stats.count += 1;
      stats.points += t.effortWeight;
      if (isFourWeekOrMonthly(t)) stats.hasFourWeek = true;
    }
    return map;
  }, [allOccurrences, taskMap, weekDates]);

  const dragValidationByDate = React.useMemo(() => {
    const map = new Map<string, MoveValidation>();
    if (!draggingOcc) return map;
    for (const d of weekDates) {
      if (d === draggingOcc.scheduledDate) continue;
      map.set(d, validateMove(draggingOcc, d, tasks, allOccurrences, settings));
    }
    return map;
  }, [draggingOcc, weekDates, tasks, allOccurrences, settings]);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
      {weekDates.map((dateIso) => {
        const dayOccs = visibleByDay.get(dateIso) ?? [];
        const stats = fullDayStats.get(dateIso) ?? {
          count: 0,
          points: 0,
          hasFourWeek: false,
        };
        const loadVisual = getLoadVisual(stats.points, settings.dailyCapacityPoints);
        const isToday = dateIso === today;
        const dropInfo = dragValidationByDate.get(dateIso);
        const isDragOver = dragOverDate === dateIso;

        let dropZoneClass = 'border-slate-200 bg-white';
        if (draggingOcc && dateIso !== draggingOcc.scheduledDate && dropInfo) {
          if (isDragOver) {
            if (dropInfo.severity === 'error') {
              dropZoneClass = 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-400';
            } else if (dropInfo.severity === 'warning') {
              dropZoneClass = 'border-amber-500 bg-amber-50/70 ring-2 ring-amber-400';
            } else {
              dropZoneClass = 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-400';
            }
          } else if (dropInfo.severity === 'optimal') {
            dropZoneClass = 'border-emerald-300 bg-emerald-50/20';
          } else if (dropInfo.severity === 'error') {
            dropZoneClass = 'border-rose-200 bg-rose-50/20';
          }
        }

        const fillPct = Math.min(
          100,
          Math.round((stats.points / Math.max(1, settings.dailyCapacityPoints)) * 100),
        );

        return (
          <div
            key={dateIso}
            ref={isToday ? todayCardRef : undefined}
            onDragOver={(e) => {
              if (!draggingOcc || draggingOcc.scheduledDate === dateIso) return;
              e.preventDefault();
              if (dragOverDate !== dateIso) setDragOverDate(dateIso);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
              if (dragOverDate === dateIso) setDragOverDate(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const occId = e.dataTransfer.getData('text/plain') || draggingId;
              setDragOverDate(null);
              setDraggingId(null);
              if (occId) onDropMove(occId, dateIso);
            }}
            className={`relative flex min-h-[260px] scroll-mt-28 flex-col overflow-hidden rounded-xl border transition-colors duration-150 ${dropZoneClass} ${
              isToday ? 'ring-2 ring-inset ring-indigo-600/70' : ''
            }`}
          >
            {/* Day Header with Continuous Load Gradient */}
            <div
              className="border-b border-slate-200 p-2.5"
              style={{ background: loadVisual.headerGradient }}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    {formatWeekdayShort(dateIso)}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-slate-900">
                    {formatShortDate(dateIso)}
                  </span>
                </div>
                {isToday && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    Today
                  </span>
                )}
              </div>

              {/* Load Meter Gradient Bar */}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/10">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${stats.points > 0 ? Math.max(14, fillPct) : 0}%`,
                    background: loadVisual.barGradient,
                  }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="tabular-nums text-[11px] font-medium text-slate-700">
                  {stats.count} {stats.count === 1 ? 'task' : 'tasks'} • {stats.points} pts
                </span>
                <span
                  className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
                >
                  {loadVisual.label}
                </span>
              </div>
              {(() => {
                const blackout = isDateInBlackout(dateIso, settings.blackoutWindows);
                if (!blackout) return null;
                return (
                  <div className="mt-1.5 truncate rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                    Away · {blackout.label}
                  </div>
                );
              })()}
            </div>

            {/* Day Task Cards */}
            <div className="relative flex flex-1 flex-col gap-2 p-2">
              {/* Live Drag Drop Validation Feedback (overlay to prevent layout jitter) */}
              {isDragOver && dropInfo && (
                <div
                  role="status"
                  className={`pointer-events-none absolute inset-x-1.5 top-1.5 z-20 rounded-md border px-2 py-1.5 text-[11px] font-medium shadow-sm ${
                    dropInfo.severity === 'error'
                      ? 'border-rose-300 bg-rose-100/95 text-rose-900'
                      : dropInfo.severity === 'warning'
                        ? 'border-amber-300 bg-amber-100/95 text-amber-900'
                        : 'border-emerald-300 bg-emerald-100/95 text-emerald-900'
                  }`}
                >
                  <div className="flex items-start gap-1">
                    {dropInfo.severity === 'error' ? (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : dropInfo.severity === 'warning' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{dropInfo.reasons[0]}</span>
                  </div>
                </div>
              )}

              {dayOccs.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200/80 p-3 text-center text-xs text-slate-500">
                  No tasks scheduled
                </div>
              ) : (
                dayOccs.map((occ) => {
                  const task = taskMap.get(occ.taskId);
                  if (!task) return null;
                  const cls = classMap.get(task.classCode);
                  const classColor = cls?.colorHex ?? '#4F46E5';
                  const isCompleted = occ.status === 'completed';
                  const isSkipped = occ.status === 'skipped';
                  const isOverdue = occ.status === 'pending' && occ.scheduledDate < today;
                  const attention = taskAttentionMap?.get(task.id);
                  const is4W = isFourWeekOrMonthly(task);

                  return (
                    <article
                      key={occ.occurrenceId}
                      draggable={!isCompleted && !isSkipped}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', occ.occurrenceId);
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingId(occ.occurrenceId);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverDate(null);
                      }}
                      className={`group relative overflow-hidden rounded-lg border p-2 shadow-2xs transition-all duration-150 ${
                        isCompleted
                          ? 'border-emerald-200 bg-emerald-50/60'
                          : isSkipped
                            ? 'border-dashed border-slate-300 bg-slate-100/80 opacity-75'
                            : 'cursor-grab border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs active:cursor-grabbing'
                      }`}
                      style={{
                        borderLeftWidth: '4px',
                        borderLeftColor: classColor,
                      }}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0 flex-1">
                          {onSelectTask ? (
                            <button
                              type="button"
                              onClick={() => onSelectTask(task.id)}
                              className={`block max-w-full cursor-pointer truncate text-left text-xs font-bold hover:underline focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                                isCompleted
                                  ? 'text-emerald-900 line-through'
                                  : isSkipped
                                    ? 'text-slate-500 line-through'
                                    : 'text-slate-900'
                              }`}
                              title={`View history for ${task.id}`}
                              aria-label={`View history for ${task.label} (${task.id})`}
                            >
                              {task.label}
                            </button>
                          ) : (
                            <p
                              className={`truncate text-xs font-bold ${
                                isCompleted
                                  ? 'text-emerald-900 line-through'
                                  : isSkipped
                                    ? 'text-slate-500 line-through'
                                    : 'text-slate-900'
                              }`}
                              title={task.label}
                            >
                              {task.label}
                            </p>
                          )}

                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <CategoryBadge
                              classMeta={cls}
                              classCode={task.classCode}
                              size="xs"
                            />
                            {is4W && (
                              <span className="rounded bg-violet-100 px-1 py-0.5 text-[10px] font-semibold text-violet-800">
                                4W
                              </span>
                            )}
                            {task.recurrenceMode === 'floating' && (
                              <span
                                className="rounded border border-sky-200 bg-sky-50 px-1 py-0.5 text-[10px] font-semibold text-sky-800"
                                title="Floating recurrence — shifts from actual completion date"
                              >
                                Float
                              </span>
                            )}
                            {task.checklist && task.checklist.length > 0 && (
                              <span
                                className="tabular-nums rounded bg-slate-100 px-1 py-0.5 text-[10px] font-medium text-slate-700"
                                title="Checklist progress"
                              >
                                {(occ.completedChecklistIds ?? []).filter((id) =>
                                  task.checklist!.some((s) => s.id === id),
                                ).length}
                                /{task.checklist.length}
                              </span>
                            )}
                            {occ.isPinned && (
                              <span
                                className="inline-flex items-center rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium text-amber-800"
                                title="Pinned to this date"
                              >
                                <Lock className="h-2.5 w-2.5" />
                              </span>
                            )}
                            {isOverdue && (
                              <span
                                className="rounded bg-rose-100 px-1 py-0.5 text-[10px] font-semibold text-rose-800"
                                title="Past-due pending task"
                              >
                                Overdue
                              </span>
                            )}
                            {occ.status === 'pending' && attention?.isAtRisk && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-900"
                                title={`Missed or skipped ${attention.consecutiveMisses} times in a row`}
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {attention.consecutiveMisses}×
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-[10px] text-slate-600">
                            {formatCadenceLabel(task.cadenceType, task.intervalDays)} •{' '}
                            <span className="tabular-nums">{task.effortWeight} pt</span>
                          </p>
                          {occ.note && (
                            <p
                              title={occ.note}
                              className="mt-1 flex items-center gap-1 truncate text-[10px] font-medium text-indigo-700"
                            >
                              <StickyNote className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{occ.note}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {isCompleted && (
                        <div className="mt-1.5 flex items-center justify-between text-[10px] font-medium text-emerald-800">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Done
                          </span>
                          <button
                            type="button"
                            onClick={() => onToggleComplete(occ)}
                            className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-slate-600 hover:bg-emerald-100 hover:text-slate-900"
                            title="Reopen task"
                            aria-label={`Undo ${task.id} on ${dateIso}`}
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo
                          </button>
                        </div>
                      )}

                      {isSkipped && (
                        <div className="mt-1.5 flex items-center justify-between text-[10px] font-medium text-slate-600">
                          <span>Skipped</span>
                          <span className="text-[10px] text-slate-500">Logged</span>
                        </div>
                      )}

                      {occ.status === 'pending' && (
                        <div className="mt-2 border-t border-slate-100 pt-1.5">
                          <div className="flex min-w-0 items-center justify-between gap-1">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onToggleComplete(occ)}
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-emerald-50 px-1.5 py-1 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-emerald-600"
                                title="Mark done"
                                aria-label={`Mark ${task.id} done on ${dateIso}`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Done</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onRequestSkip(occ)}
                                className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded text-slate-600 transition-colors hover:bg-amber-50 hover:text-amber-800 focus-visible:outline-2 focus-visible:outline-amber-600 lg:h-6 lg:w-6"
                                title="Skip this task and adjust the schedule"
                                aria-label={`Skip ${task.id} on ${dateIso}`}
                              >
                                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOccId((cur) =>
                                  cur === occ.occurrenceId ? null : occ.occurrenceId,
                                )
                              }
                              aria-expanded={expandedOccId === occ.occurrenceId}
                              aria-label={`More actions for ${task.id}`}
                              title="Move or pin"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 lg:h-6 lg:w-6"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {expandedOccId === occ.occurrenceId && (
                            <div className="mt-1.5 flex items-center justify-end gap-0.5 border-t border-slate-100 pt-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedOccId(null);
                                  onOpenMoveModal(occ);
                                }}
                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 lg:h-6 lg:w-6"
                                title="Move task to another date"
                                aria-label={`Move ${task.id} from ${dateIso}`}
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedOccId(null);
                                  onTogglePin(occ);
                                }}
                                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 lg:h-6 lg:w-6 ${
                                  occ.isPinned
                                    ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                                title={
                                  occ.isPinned
                                    ? 'Unpin from date (allow rebalancing)'
                                    : 'Pin to date (freeze during rebalancing)'
                                }
                                aria-label={`${occ.isPinned ? 'Unpin' : 'Pin'} ${task.id} on ${dateIso}`}
                              >
                                {occ.isPinned ? (
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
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
  );
};
