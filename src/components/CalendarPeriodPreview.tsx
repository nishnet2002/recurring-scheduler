import React from 'react';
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
import { CategoryCircle } from './CategoryBadge';

interface WeekPeriodPreviewProps {
  weekStart: string;
  occurrences: TaskOccurrence[];
  allOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  settings: ScheduleSettings;
  todayIso: string;
}

/**
 * Non-interactive preview of an adjacent week for SwipePeriodPager.
 * Renders only static divs/spans so offscreen panes never duplicate
 * buttons, landmarks, or test selectors.
 */
export const WeekPeriodPreview: React.FC<WeekPeriodPreviewProps> = ({
  weekStart,
  occurrences,
  allOccurrences,
  tasks,
  classes,
  settings,
  todayIso,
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

  const pointsByDay = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const d of weekDates) map.set(d, 0);
    for (const occ of allOccurrences) {
      if (occ.status === 'skipped' || !map.has(occ.scheduledDate)) continue;
      const t = taskMap.get(occ.taskId);
      if (!t) continue;
      map.set(occ.scheduledDate, (map.get(occ.scheduledDate) ?? 0) + t.effortWeight);
    }
    return map;
  }, [allOccurrences, taskMap, weekDates]);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
      {weekDates.map((dateIso) => {
        const dayOccs = visibleByDay.get(dateIso) ?? [];
        const points = pointsByDay.get(dateIso) ?? 0;
        const loadVisual = getLoadVisual(points, settings.dailyCapacityPoints);
        const isToday = dateIso === todayIso;

        return (
          <div
            key={dateIso}
            className={`rs-surface-card flex min-h-[140px] flex-col overflow-hidden rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] ${
              isToday ? 'ring-2 ring-inset ring-[var(--rs-accent)]' : ''
            }`}
          >
            <div
              className="flex items-center justify-between gap-2 border-b border-[var(--rs-border)] p-2.5"
              style={{
                backgroundColor: isToday
                  ? 'var(--rs-accent-soft)'
                  : points > 0
                    ? loadVisual.headerGradient
                    : 'var(--rs-surface-subtle)',
              }}
            >
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--rs-ink-secondary)]">
                  {formatWeekdayShort(dateIso)}
                </span>
                <span className="tabular-nums text-xs font-semibold text-[var(--rs-ink)]">
                  {formatShortDate(dateIso)}
                </span>
              </div>
              <span className="tabular-nums text-[11px] font-medium text-[var(--rs-ink-muted)]">
                {points}/{settings.dailyCapacityPoints} pt
              </span>
            </div>

            <div className="space-y-1.5 p-2.5">
              {dayOccs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--rs-border)] px-2 py-3 text-center text-[11px] text-[var(--rs-ink-muted)]">
                  Open
                </div>
              ) : (
                dayOccs.slice(0, 4).map((occ) => {
                  const task = taskMap.get(occ.taskId);
                  if (!task) return null;
                  const cls = classMap.get(task.classCode);
                  return (
                    <div
                      key={occ.occurrenceId}
                      className="flex items-center gap-2 rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2.5 py-2"
                    >
                      <CategoryCircle
                        classMeta={cls}
                        classCode={task.classCode}
                        size="sm"
                        status={occ.status}
                      />
                      <span
                        className={`min-w-0 flex-1 truncate text-xs font-semibold ${
                          occ.status === 'completed' || occ.status === 'skipped'
                            ? 'text-[var(--rs-ink-muted)] line-through'
                            : 'text-[var(--rs-ink)]'
                        }`}
                      >
                        {task.label}
                      </span>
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
}

/**
 * Non-interactive preview of an adjacent month for SwipePeriodPager.
 * Renders only static divs/spans with no buttons, section landmarks,
 * or test selector attributes.
 */
export const MonthPeriodPreview: React.FC<MonthPeriodPreviewProps> = ({
  monthStart,
  occurrences,
  allOccurrences,
  tasks,
  classes,
  settings,
  todayIso,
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

  const pointsByDay = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const d of dates) map.set(d, 0);
    for (const occ of allOccurrences) {
      if (occ.status === 'skipped' || !map.has(occ.scheduledDate)) continue;
      const t = taskMap.get(occ.taskId);
      if (!t) continue;
      map.set(occ.scheduledDate, (map.get(occ.scheduledDate) ?? 0) + t.effortWeight);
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
      validDates: string[];
      points: number;
    }> = [];

    for (let i = 0; i < cells.length; i += 7) {
      const validDates = cells.slice(i, i + 7).filter((d): d is string => d !== null);
      let points = 0;
      for (const d of validDates) points += pointsByDay.get(d) ?? 0;
      rows.push({ weekIndex: i / 7 + 1, validDates, points });
    }
    return rows;
  }, [dates, leadingDays, pointsByDay]);

  return (
    <div className="space-y-4">
      {weeks.map((week) => (
        <div
          key={week.weekIndex}
          className="rs-surface-card overflow-hidden rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--rs-ink)]">
                Week {week.weekIndex}
              </span>
              <span className="tabular-nums text-[var(--rs-ink-secondary)]">
                {formatShortDate(week.validDates[0] ?? monthStart)} –{' '}
                {formatShortDate(week.validDates[week.validDates.length - 1] ?? monthStart)}
              </span>
            </div>
            <span className="tabular-nums text-[11px] font-medium text-[var(--rs-ink-muted)]">
              {week.points} pt
            </span>
          </div>

          <div className="divide-y divide-[var(--rs-border)]">
            {week.validDates.map((dateIso) => {
              const dayOccs = visibleByDay.get(dateIso) ?? [];
              const dayNum = Number(dateIso.slice(8, 10));
              const isToday = dateIso === todayIso;
              return (
                <div
                  key={dateIso}
                  className={`px-3 py-2 ${isToday ? 'bg-[var(--rs-accent-soft)]' : ''}`}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span className="tabular-nums font-semibold text-[var(--rs-ink)]">
                      {dayNum}
                    </span>
                    <span className="text-[11px] font-medium uppercase text-[var(--rs-ink-muted)]">
                      {formatWeekdayShort(dateIso)}
                    </span>
                  </div>
                  {dayOccs.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      {dayOccs.slice(0, 3).map((occ) => {
                        const task = taskMap.get(occ.taskId);
                        if (!task) return null;
                        const cls = classMap.get(task.classCode);
                        return (
                          <div
                            key={occ.occurrenceId}
                            className="flex items-center gap-2 rounded-md border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2 py-1 text-xs"
                          >
                            <CategoryCircle
                              classMeta={cls}
                              classCode={task.classCode}
                              size="xs"
                              status={occ.status}
                            />
                            <span className="min-w-0 flex-1 truncate font-medium text-[var(--rs-ink)]">
                              {task.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
