import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FastForward,
  Lock,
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
import { validateMove } from '../engine/scheduler';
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
import { CategoryCircle } from './CategoryBadge';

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
  interactive?: boolean;
  onSelectTask?: (taskId: string, occurrenceId?: string) => void;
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
  interactive = true,
  onSelectTask,
  onDropMove,
  onSelectWeek,
}) => {
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = React.useState<string | null>(null);
  const todayCellRef = React.useRef<HTMLDivElement | null>(null);
  const lastHandledSignalRef = React.useRef(scrollToTodaySignal);
  const today = todayIso ?? getTodayISO();
  const dates = React.useMemo(() => getMonthDates(monthStart), [monthStart]);

  React.useEffect(() => {
    if (!interactive) return;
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
  }, [interactive, today, dates, scrollToTodaySignal]);
  const taskMap = React.useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((item) => [item.classCode, item])),
    [classes],
  );
  const draggingOcc = React.useMemo(
    () =>
      interactive ? allOccurrences.find((o) => o.occurrenceId === draggingId) ?? null : null,
    [interactive, allOccurrences, draggingId],
  );
  const dragValidationByDate = React.useMemo(() => {
    const map = new Map<string, MoveValidation>();
    if (!interactive || !draggingOcc || !onDropMove) return map;
    for (const d of dates) {
      if (d === draggingOcc.scheduledDate) continue;
      map.set(d, validateMove(draggingOcc, d, tasks, allOccurrences, settings, today));
    }
    return map;
  }, [interactive, draggingOcc, onDropMove, dates, tasks, allOccurrences, settings, today]);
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

  const Wrapper = interactive ? 'section' : 'div';

  return (
    <Wrapper
      aria-label={interactive ? 'Monthly schedule' : undefined}
      className="space-y-3"
    >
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
                data-month-week-header={interactive ? 'true' : undefined}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {interactive && onSelectWeek ? (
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
                    <span className="inline-flex min-h-7 items-center gap-1.5 rounded-md px-1.5 py-0.5">
                      <span className="font-semibold text-[var(--rs-ink)]">
                        Week {week.weekIndex}
                      </span>
                      <span className="tabular-nums text-[var(--rs-ink-secondary)]">
                        {formatShortDate(week.firstDate)} – {formatShortDate(week.lastDate)}
                      </span>
                    </span>
                  )}
                  {hasToday && (
                    <span className="rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-accent-soft-ink)]">
                      Current week
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-[0.6875rem] font-medium text-[var(--rs-ink-secondary)]">
                    {week.taskCount} {week.taskCount === 1 ? 'task' : 'tasks'} · {week.points} pts
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
                  >
                    {weekVisual.label}
                  </span>
                </div>
              </div>

              {/* 7-Day Grid for This Week */}
              <div
                data-month-week-grid={interactive ? 'true' : undefined}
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
                      ref={interactive && isToday ? todayCellRef : undefined}
                      data-today-cell={interactive && isToday ? 'true' : undefined}
                      onDragOver={
                        interactive && onDropMove
                          ? (e) => {
                              if (!draggingOcc || draggingOcc.scheduledDate === date) return;
                              e.preventDefault();
                              if (dragOverDate !== date) setDragOverDate(date);
                            }
                          : undefined
                      }
                      onDragLeave={
                        interactive && onDropMove
                          ? (e) => {
                              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                              if (dragOverDate === date) setDragOverDate(null);
                            }
                          : undefined
                      }
                      onDrop={
                        interactive && onDropMove
                          ? (e) => {
                              e.preventDefault();
                              const occId = e.dataTransfer.getData('text/plain') || draggingId;
                              setDragOverDate(null);
                              setDraggingId(null);
                              if (occId) onDropMove(occId, date);
                            }
                          : undefined
                      }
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
                          <span className="text-[0.6875rem] font-semibold uppercase text-[var(--rs-ink-secondary)] lg:hidden">
                            {formatWeekdayShort(date)}
                          </span>
                          <span className="tabular-nums">{Number(date.slice(-2))}</span>
                          {isToday && (
                            <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-accent-ink)]">
                              Today
                            </span>
                          )}
                        </span>
                        {dayStats.points > 0 && (
                          <span
                            title={`${dayStats.points} effort ${dayStats.points === 1 ? 'point' : 'points'}`}
                            className={`tabular-nums rounded border px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
                          >
                            {dayStats.points} pt
                          </span>
                        )}
                      </div>

                      {blackout && (
                        <div className="mx-2 mt-1.5 truncate rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1.5 py-0.5 text-[0.6875rem] font-medium text-[var(--rs-info-ink)]">
                          Away · {blackout.label}
                        </div>
                      )}

                      {/* Day Tasks */}
                      <div className="relative flex flex-1 flex-col gap-1.5 p-2">
                        {interactive && isDragOver && dropInfo && (
                          <div
                            role="status"
                            className={`pointer-events-none absolute inset-x-1 top-1 z-20 rounded border px-1.5 py-1 text-[0.6875rem] font-medium shadow-[var(--rs-shadow-sm)] ${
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
                            const isCompleted = occurrence.status === 'completed';
                            const isSkipped = occurrence.status === 'skipped';
                            const isOverdue =
                              occurrence.status === 'pending' && occurrence.scheduledDate < today;
                            const attention = taskAttentionMap?.get(task.id);
                            const tooltip = `${task.label} (${task.id}) · ${formatCadenceLabel(task.cadenceType, task.intervalDays)} · ${task.effortWeight} pt`;

                            return (
                              <article
                                key={occurrence.occurrenceId}
                                data-month-task-row={interactive ? 'true' : undefined}
                                data-status={interactive ? occurrence.status : undefined}
                                draggable={Boolean(
                                  interactive && onDropMove && !isCompleted && !isSkipped,
                                )}
                                onDragStart={
                                  interactive && onDropMove
                                    ? (e) => {
                                        e.dataTransfer.setData(
                                          'text/plain',
                                          occurrence.occurrenceId,
                                        );
                                        e.dataTransfer.effectAllowed = 'move';
                                        setDraggingId(occurrence.occurrenceId);
                                      }
                                    : undefined
                                }
                                onDragEnd={
                                  interactive && onDropMove
                                    ? () => {
                                        setDraggingId(null);
                                        setDragOverDate(null);
                                      }
                                    : undefined
                                }
                                className={`rs-task-row flex min-h-9 items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors lg:min-h-7 lg:gap-1.5 lg:px-1.5 lg:py-1 ${
                                  isCompleted
                                    ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)]'
                                    : isSkipped
                                      ? 'border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] opacity-80'
                                      : interactive && onDropMove
                                        ? 'cursor-grab border-[var(--rs-border)] bg-[var(--rs-surface)] active:cursor-grabbing'
                                        : 'border-[var(--rs-border)] bg-[var(--rs-surface)]'
                                }`}
                              >
                                <CategoryCircle
                                  classMeta={cls}
                                  classCode={task.classCode}
                                  size="xs"
                                  status={occurrence.status}
                                  className="h-5 w-5 lg:h-3.5 lg:w-3.5"
                                />
                                {interactive && onSelectTask ? (
                                  <button
                                    type="button"
                                    onClick={() => onSelectTask(task.id, occurrence.occurrenceId)}
                                    className={`rs-card-trigger rs-card-title min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-semibold leading-snug lg:text-xs ${
                                      isCompleted
                                        ? 'text-[var(--rs-success-ink)] line-through'
                                        : isSkipped
                                          ? 'text-[var(--rs-ink-muted)] line-through'
                                          : 'text-[var(--rs-ink)]'
                                    }`}
                                    title={tooltip}
                                    aria-label={`Open ${task.label} (${task.id}) on ${date}`}
                                  >
                                    {task.label}
                                  </button>
                                ) : (
                                  <p
                                    className={`min-w-0 flex-1 truncate text-sm font-semibold leading-snug lg:text-xs ${
                                      isCompleted
                                        ? 'text-[var(--rs-success-ink)] line-through'
                                        : isSkipped
                                          ? 'text-[var(--rs-ink-muted)] line-through'
                                          : 'text-[var(--rs-ink)]'
                                    }`}
                                    title={tooltip}
                                  >
                                    {task.label}
                                  </p>
                                )}

                                <div className="flex shrink-0 items-center gap-1">
                                  {occurrence.isPinned && (
                                    <Lock
                                      className="h-3 w-3 text-[var(--rs-warning-ink)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {isOverdue && (
                                    <span
                                      className="h-2 w-2 rounded-full bg-[var(--rs-danger-solid)]"
                                      title="Overdue"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {occurrence.status === 'pending' && attention?.isAtRisk && (
                                    <AlertTriangle
                                      className="h-3 w-3 text-[var(--rs-warning-ink)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {isCompleted && (
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 text-[var(--rs-success-ink)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  {isSkipped && (
                                    <FastForward
                                      className="h-3 w-3 text-[var(--rs-ink-muted)]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="tabular-nums text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
                                    {task.effortWeight}p
                                  </span>
                                </div>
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
    </Wrapper>
  );
};
