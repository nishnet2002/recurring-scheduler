import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  FastForward,
  Lock,
  LockOpen,
  RotateCcw,
  StickyNote,
} from 'lucide-react';
import { formatCadenceLabel } from '../data/seedData';
import { isFourWeekOrMonthly } from '../engine/scheduler';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import {
  formatShortDate,
  formatWeekdayShort,
  getDayOfWeekUTC,
  getMonthDates,
  getWeekDates,
} from '../utils/dates';
import { getLoadVisual } from '../utils/loadGradient';
import type { TaskAttention } from '../utils/taskAttention';
import { isDateInBlackout } from '../utils/weekdayRules';
import { CategoryBadge, CategoryCircle } from './CategoryBadge';

interface PreviewEffortGaugeProps {
  points: number;
  capacity: number;
  maxSegments?: number;
}

/**
 * Static visual clone of EffortGauge (size="sm") with zero ARIA meter roles
 * so offscreen preview panes match WeeklyCalendar heights pixel-for-pixel
 * without duplicating landmarks or meters.
 */
const PreviewEffortGauge: React.FC<PreviewEffortGaugeProps> = ({
  points,
  capacity,
  maxSegments = 8,
}) => {
  const safeCap = Math.max(1, capacity);
  const safePoints = Math.max(0, points);
  const visual = getLoadVisual(safePoints, safeCap);

  const useDirectUnits = Math.max(safeCap, safePoints) <= maxSegments;
  const totalSlots = useDirectUnits ? Math.max(safeCap, safePoints) : maxSegments;
  const capacitySlots = useDirectUnits
    ? safeCap
    : Math.max(
        1,
        Math.min(maxSegments, Math.round((safeCap / Math.max(safeCap, safePoints)) * maxSegments)),
      );
  const filledSlots = useDirectUnits
    ? Math.min(totalSlots, safePoints)
    : safePoints === 0
      ? 0
      : Math.max(
          1,
          Math.min(
            totalSlots,
            Math.round((safePoints / Math.max(safeCap, safePoints)) * maxSegments),
          ),
        );

  return (
    <div aria-hidden="true" className="flex w-full items-center gap-[3px]">
      {Array.from({ length: totalSlots }, (_, idx) => {
        const isFilled = idx < filledSlots;
        const isOverflow = idx >= capacitySlots;
        const showCapDivider = safePoints > safeCap && idx === capacitySlots;

        return (
          <React.Fragment key={idx}>
            {showCapDivider && (
              <span className="h-3 w-px shrink-0 bg-[var(--rs-ink-muted)]" />
            )}
            <span
              className={`rs-meter-segment h-1.5 flex-1 rounded-[2px] border ${
                isFilled
                  ? 'border-transparent'
                  : isOverflow
                    ? 'border-[var(--rs-danger-border)] bg-transparent'
                    : 'border-transparent bg-[var(--rs-meter-track)]'
              }`}
              style={
                isFilled
                  ? {
                      backgroundColor: isOverflow
                        ? 'var(--rs-load-heavy-fill)'
                        : visual.accentColor,
                    }
                  : undefined
              }
            />
          </React.Fragment>
        );
      })}
    </div>
  );
};

interface WeekPeriodPreviewProps {
  weekStart: string;
  occurrences: TaskOccurrence[];
  allOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  settings: ScheduleSettings;
  todayIso: string;
  taskAttentionMap?: Map<string, TaskAttention>;
}

/**
 * Non-interactive preview of an adjacent week for SwipePeriodPager.
 * Mirrors WeeklyCalendar's exact card geometry, headers, effort gauge, badges,
 * and action footers using static divs/spans (zero buttons, landmarks, or test
 * selector attributes) so swiping between weeks has zero post-snap size jump.
 */
export const WeekPeriodPreview: React.FC<WeekPeriodPreviewProps> = ({
  weekStart,
  occurrences,
  allOccurrences,
  tasks,
  classes,
  settings,
  todayIso,
  taskAttentionMap,
}) => {
  const weekDates = React.useMemo(() => getWeekDates(weekStart), [weekStart]);
  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const visibleByDay = React.useMemo(() => {
    const map = new Map<string, TaskOccurrence[]>();
    for (const d of weekDates) map.set(d, []);
    for (const occ of occurrences) {
      map.get(occ.scheduledDate)?.push(occ);
    }
    return map;
  }, [occurrences, weekDates]);

  const fullDayStats = React.useMemo(() => {
    const map = new Map<string, { count: number; points: number }>();
    for (const d of weekDates) map.set(d, { count: 0, points: 0 });
    for (const occ of allOccurrences) {
      const stats = map.get(occ.scheduledDate);
      if (!stats || occ.status === 'skipped') continue;
      const t = taskMap.get(occ.taskId);
      if (!t) continue;
      stats.count += 1;
      stats.points += t.effortWeight;
    }
    return map;
  }, [allOccurrences, taskMap, weekDates]);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
      {weekDates.map((dateIso) => {
        const dayOccs = visibleByDay.get(dateIso) ?? [];
        const stats = fullDayStats.get(dateIso) ?? { count: 0, points: 0 };
        const loadVisual = getLoadVisual(stats.points, settings.dailyCapacityPoints);
        const isToday = dateIso === todayIso;
        const blackout = isDateInBlackout(dateIso, settings.blackoutWindows);

        return (
          <div
            key={dateIso}
            className={`rs-surface-card relative flex min-h-[260px] flex-col overflow-hidden rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] ${
              isToday ? 'ring-2 ring-inset ring-[var(--rs-accent)]' : ''
            }`}
          >
            {/* Day Column Header */}
            <div
              className="border-b border-[var(--rs-border)] p-2.5"
              style={{
                backgroundColor: isToday
                  ? 'var(--rs-accent-soft)'
                  : stats.points > 0
                    ? loadVisual.headerGradient
                    : 'var(--rs-surface-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-semibold uppercase tracking-wide ${
                      isToday
                        ? 'text-[var(--rs-accent-soft-ink)]'
                        : 'text-[var(--rs-ink-secondary)]'
                    }`}
                  >
                    {formatWeekdayShort(dateIso)}
                  </span>
                  <span
                    className={`tabular-nums text-xs font-semibold ${
                      isToday ? 'text-[var(--rs-accent-soft-ink)]' : 'text-[var(--rs-ink)]'
                    }`}
                  >
                    {formatShortDate(dateIso)}
                  </span>
                </div>
                {isToday && (
                  <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-accent-ink)]">
                    Today
                  </span>
                )}
              </div>

              <div className="mt-2">
                <PreviewEffortGauge
                  points={stats.points}
                  capacity={settings.dailyCapacityPoints}
                  maxSegments={8}
                />
              </div>

              <div className="mt-2 flex items-center justify-between gap-1">
                <span
                  className={`tabular-nums text-[11px] font-medium ${
                    isToday
                      ? 'text-[var(--rs-accent-soft-ink)]'
                      : 'text-[var(--rs-ink-secondary)]'
                  }`}
                >
                  {stats.count} {stats.count === 1 ? 'task' : 'tasks'} · {stats.points} pts
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
                >
                  {loadVisual.label}
                </span>
              </div>

              {blackout && (
                <div className="mt-1.5 truncate rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--rs-info-ink)]">
                  Away · {blackout.label}
                </div>
              )}
            </div>

            {/* Day Task Items */}
            <div className="relative flex flex-1 flex-col gap-2 p-2">
              {dayOccs.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--rs-border)] p-3 text-center text-xs text-[var(--rs-ink-muted)]">
                  No tasks scheduled
                </div>
              ) : (
                dayOccs.map((occ) => {
                  const task = taskMap.get(occ.taskId);
                  if (!task) return null;
                  const cls = classMap.get(task.classCode);
                  const isCompleted = occ.status === 'completed';
                  const isSkipped = occ.status === 'skipped';
                  const isOverdue = occ.status === 'pending' && occ.scheduledDate < todayIso;
                  const isFuture = occ.scheduledDate > todayIso;
                  const attention = taskAttentionMap?.get(task.id);
                  const is4W = isFourWeekOrMonthly(task);

                  return (
                    <div
                      key={occ.occurrenceId}
                      className={`rs-task-card rs-week-card overflow-hidden rounded-lg border p-2.5 ${
                        isCompleted
                          ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)]'
                          : isSkipped
                            ? 'border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] opacity-80'
                            : 'border-[var(--rs-border)] bg-[var(--rs-surface)]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <CategoryCircle
                          classMeta={cls}
                          classCode={task.classCode}
                          size="md"
                          status={occ.status}
                          className="rs-week-avatar mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`rs-week-title line-clamp-2 font-semibold leading-snug ${
                              isCompleted
                                ? 'text-[var(--rs-success-ink)] line-through'
                                : isSkipped
                                  ? 'text-[var(--rs-ink-muted)] line-through'
                                  : 'text-[var(--rs-ink)]'
                            }`}
                          >
                            {task.label}
                          </p>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            <CategoryBadge
                              classMeta={cls}
                              classCode={task.classCode}
                              size="xs"
                              hideDot
                            />
                            {is4W && (
                              <span className="rounded border border-[var(--rs-periodic-border)] bg-[var(--rs-periodic-bg)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-periodic-ink)]">
                                4W
                              </span>
                            )}
                            {task.recurrenceMode === 'floating' && (
                              <span className="rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-info-ink)]">
                                Float
                              </span>
                            )}
                            {task.checklist && task.checklist.length > 0 && (
                              <span className="tabular-nums rounded border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[var(--rs-ink-secondary)]">
                                {(occ.completedChecklistIds ?? []).filter((id) =>
                                  task.checklist!.some((s) => s.id === id),
                                ).length}
                                /{task.checklist.length}
                              </span>
                            )}
                            {occ.isPinned && (
                              <span className="inline-flex items-center rounded border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-1 py-0.5 text-[11px] font-medium leading-none text-[var(--rs-warning-ink)]">
                                <Lock className="h-3 w-3" aria-hidden="true" />
                              </span>
                            )}
                            {isOverdue && (
                              <span className="rounded border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-danger-ink)]">
                                Overdue
                              </span>
                            )}
                            {occ.status === 'pending' && attention?.isAtRisk && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rs-warning-ink)]">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                {attention.consecutiveMisses}×
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 text-xs text-[var(--rs-ink-muted)]">
                            {formatCadenceLabel(task.cadenceType, task.intervalDays)} ·{' '}
                            <span className="tabular-nums">{task.effortWeight} pt</span>
                          </p>
                          {occ.note && (
                            <p className="mt-1 flex items-center gap-1 truncate text-[11px] font-medium text-[var(--rs-accent-text)]">
                              <StickyNote className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{occ.note}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {isCompleted && (
                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--rs-success-border)] pt-2 text-xs font-medium text-[var(--rs-success-ink)]">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Done
                          </span>
                          <span className="inline-flex min-h-8 items-center gap-1 rounded px-2 py-0.5 text-[var(--rs-success-ink)]">
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Undo
                          </span>
                        </div>
                      )}

                      {isSkipped && (
                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--rs-border)] pt-2 text-xs font-medium text-[var(--rs-ink-muted)]">
                          <span>Skipped</span>
                          <span>Logged</span>
                        </div>
                      )}

                      {occ.status === 'pending' && (
                        <div className="mt-2.5 flex min-w-0 items-center justify-between gap-1 border-t border-[var(--rs-border)] pt-2">
                          {isFuture ? (
                            <>
                              <span className="rs-btn-secondary inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold sm:min-h-9">
                                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Move</span>
                              </span>

                              <span
                                className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold sm:min-h-9 ${
                                  occ.isPinned
                                    ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
                                    : 'border-transparent text-[var(--rs-ink-secondary)]'
                                }`}
                              >
                                {occ.isPinned ? (
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span className="rs-week-action-label">
                                  {occ.isPinned ? 'Pinned' : 'Pin'}
                                </span>
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--rs-success-ink)] sm:min-h-9">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Done</span>
                              </span>

                              <div className="flex items-center gap-1">
                                <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[var(--rs-ink-secondary)] sm:min-h-9">
                                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span className="rs-week-action-label">Move</span>
                                </span>

                                <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[var(--rs-ink-secondary)] sm:min-h-9">
                                  <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span className="rs-week-action-label">Skip</span>
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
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

interface MonthPeriodPreviewProps {
  monthStart: string;
  occurrences: TaskOccurrence[];
  allOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  settings: ScheduleSettings;
  todayIso: string;
  taskAttentionMap?: Map<string, TaskAttention>;
}

/**
 * Non-interactive preview of an adjacent month for SwipePeriodPager.
 * Mirrors MonthCalendar's exact week cards, day headers, load tints/badges,
 * and task row sizing using static divs/spans (zero buttons, section landmarks,
 * or test selector attributes) so swiping between months has zero post-snap jump.
 */
export const MonthPeriodPreview: React.FC<MonthPeriodPreviewProps> = ({
  monthStart,
  occurrences,
  allOccurrences,
  tasks,
  classes,
  settings,
  todayIso,
  taskAttentionMap,
}) => {
  const dates = React.useMemo(() => getMonthDates(monthStart), [monthStart]);
  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const visibleByDay = React.useMemo(() => {
    const map = new Map<string, TaskOccurrence[]>();
    for (const d of dates) map.set(d, []);
    for (const occ of occurrences) {
      map.get(occ.scheduledDate)?.push(occ);
    }
    return map;
  }, [occurrences, dates]);

  const loadByDay = React.useMemo(() => {
    const map = new Map<string, { count: number; points: number }>();
    for (const d of dates) map.set(d, { count: 0, points: 0 });
    for (const occ of allOccurrences) {
      if (occ.status === 'skipped') continue;
      const entry = map.get(occ.scheduledDate);
      if (!entry) continue;
      const t = taskMap.get(occ.taskId);
      if (!t) continue;
      entry.count += 1;
      entry.points += t.effortWeight;
    }
    return map;
  }, [allOccurrences, taskMap, dates]);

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
    <div className="space-y-3">
      <div className="space-y-4">
        {weeks.map((week) => {
          const weekVisual = getLoadVisual(week.points, settings.weeklyCapacityPoints);
          const hasToday = week.cells.includes(todayIso);

          return (
            <div
              key={week.weekIndex}
              className={`rs-surface-card overflow-hidden rounded-xl border bg-[var(--rs-surface)] shadow-[var(--rs-shadow-xs)] ${
                hasToday
                  ? 'border-[var(--rs-accent-soft-border)]'
                  : 'border-[var(--rs-border)]'
              }`}
            >
              {/* Week Divider Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="inline-flex min-h-7 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left">
                    <span className="font-semibold text-[var(--rs-ink)]">
                      Week {week.weekIndex}
                    </span>
                    <span className="tabular-nums text-[var(--rs-ink-secondary)]">
                      {formatShortDate(week.firstDate)} – {formatShortDate(week.lastDate)}
                    </span>
                  </span>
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
              <div className="grid grid-cols-1 divide-y divide-[var(--rs-border)] sm:grid-cols-2 sm:gap-px sm:divide-y-0 sm:bg-[var(--rs-border)] lg:grid-cols-7">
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
                  const loadVisual = getLoadVisual(
                    dayStats.points,
                    settings.dailyCapacityPoints,
                  );
                  const isToday = date === todayIso;
                  const blackout = isDateInBlackout(date, settings.blackoutWindows);

                  return (
                    <div
                      key={date}
                      className={`relative flex min-h-28 flex-col bg-[var(--rs-surface)] sm:min-h-36 ${
                        isToday ? 'ring-2 ring-inset ring-[var(--rs-accent)]' : ''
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
                              occurrence.status === 'pending' &&
                              occurrence.scheduledDate < todayIso;
                            const attention = taskAttentionMap?.get(task.id);

                            return (
                              <div
                                key={occurrence.occurrenceId}
                                className={`flex min-h-9 items-center gap-2 rounded-lg border px-2 py-1.5 lg:min-h-7 lg:gap-1.5 lg:px-1.5 lg:py-1 ${
                                  isCompleted
                                    ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)]'
                                    : isSkipped
                                      ? 'border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] opacity-80'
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
                                <p
                                  className={`min-w-0 flex-1 truncate text-sm font-semibold leading-snug lg:text-xs ${
                                    isCompleted
                                      ? 'text-[var(--rs-success-ink)] line-through'
                                      : isSkipped
                                        ? 'text-[var(--rs-ink-muted)] line-through'
                                        : 'text-[var(--rs-ink)]'
                                  }`}
                                >
                                  {task.label}
                                </p>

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
                                  <span className="tabular-nums text-[11px] font-medium text-[var(--rs-ink-muted)]">
                                    {task.effortWeight}p
                                  </span>
                                </div>
                              </div>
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
    </div>
  );
};
