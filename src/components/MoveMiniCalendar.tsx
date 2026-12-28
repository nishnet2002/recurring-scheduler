import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { validateMove } from '../engine/scheduler';
import type {
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import {
  addDays,
  addMonths,
  formatMonthYear,
  getDayOfWeekUTC,
  getMonthDates,
  getMonthStart,
} from '../utils/dates';
import { normalizeAllowedWeekdays } from '../utils/weekdayRules';

interface MoveMiniCalendarProps {
  occurrence: TaskOccurrence;
  task: TaskDefinition;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  tasks: TaskDefinition[];
  allOccurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  todayIso: string;
}

const WEEKDAY_HEADERS_MON = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_HEADERS_SUN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Interactive month mini-calendar for MoveOccurrenceModal that highlights
 * Optimal, Busy, Conflict, and Disallowed weekday dates at a glance.
 */
export const MoveMiniCalendar: React.FC<MoveMiniCalendarProps> = ({
  occurrence,
  task,
  selectedDate,
  onSelectDate,
  tasks,
  allOccurrences,
  settings,
  todayIso,
}) => {
  const [viewMonth, setViewMonth] = React.useState<string>(() =>
    getMonthStart(selectedDate || occurrence.scheduledDate),
  );

  React.useEffect(() => {
    if (selectedDate) {
      const targetMonth = getMonthStart(selectedDate);
      setViewMonth(targetMonth);
    }
  }, [selectedDate]);

  const horizonStart = settings.horizonStartDate;
  const horizonEnd = addDays(horizonStart, settings.horizonDays - 1);
  const firstMonth = getMonthStart(horizonStart);
  const lastMonth = getMonthStart(horizonEnd);

  const monthDates = React.useMemo(() => getMonthDates(viewMonth), [viewMonth]);
  const leadingEmpty = React.useMemo(() => {
    if (monthDates.length === 0) return 0;
    const dow = getDayOfWeekUTC(monthDates[0]); // 0=Sun..6=Sat
    return settings.weekStartsOn === 1 ? (dow + 6) % 7 : dow;
  }, [monthDates, settings.weekStartsOn]);

  const dayMeta = React.useMemo(() => {
    const allowed = normalizeAllowedWeekdays(task.allowedWeekdays);
    const allowedSet = allowed ? new Set(allowed) : null;
    return monthDates.map((iso) => {
      const outOfRange = iso < horizonStart || iso > horizonEnd;
      const isCurrent = iso === occurrence.scheduledDate;
      const weekdayDisallowed = Boolean(allowedSet && !allowedSet.has(getDayOfWeekUTC(iso)));
      if (outOfRange) {
        return { iso, status: 'out' as const, label: 'Outside schedule horizon' };
      }
      if (isCurrent) {
        return { iso, status: 'current' as const, label: 'Current scheduled date' };
      }
      if (weekdayDisallowed) {
        return { iso, status: 'disallowed' as const, label: 'Disallowed weekday' };
      }
      const validation = validateMove(occurrence, iso, tasks, allOccurrences, settings);
      if (validation.hardViolation || validation.severity === 'error') {
        return {
          iso,
          status: 'conflict' as const,
          label: validation.reasons[0] ?? 'Conflict',
        };
      }
      if (validation.severity === 'warning') {
        return {
          iso,
          status: 'busy' as const,
          label: validation.reasons[0] ?? 'Busy day',
        };
      }
      return { iso, status: 'optimal' as const, label: 'Optimal spacing' };
    });
  }, [
    monthDates,
    horizonStart,
    horizonEnd,
    occurrence,
    task.allowedWeekdays,
    tasks,
    allOccurrences,
    settings,
  ]);

  const headers =
    settings.weekStartsOn === 1 ? WEEKDAY_HEADERS_MON : WEEKDAY_HEADERS_SUN;

  return (
    <div
      aria-label="Visual move date calendar"
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={viewMonth <= firstMonth}
          onClick={() => setViewMonth(addMonths(viewMonth, -1))}
          aria-label="Previous calendar month"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="text-xs font-bold text-slate-900">
          {formatMonthYear(viewMonth)}
        </span>
        <button
          type="button"
          disabled={viewMonth >= lastMonth}
          onClick={() => setViewMonth(addMonths(viewMonth, 1))}
          aria-label="Next calendar month"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-500">
        {headers.map((h, i) => (
          <div key={`${h}-${i}`} className="py-0.5">
            {h}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: leadingEmpty }).map((_, idx) => (
          <div key={`empty-${idx}`} aria-hidden="true" />
        ))}
        {dayMeta.map(({ iso, status, label }) => {
          const dayNum = Number(iso.slice(8, 10));
          const isSelected = iso === selectedDate;
          const isToday = iso === todayIso;
          const isDisabled = status === 'out';

          let cellClass =
            'border-slate-200 bg-white text-slate-800 hover:border-indigo-400';
          let dotClass = '';

          if (status === 'out') {
            cellClass = 'border-transparent bg-transparent text-slate-400 opacity-40';
          } else if (status === 'disallowed') {
            cellClass =
              'border-slate-200/70 bg-slate-100 text-slate-500 line-through opacity-75 hover:border-slate-400';
          } else if (status === 'conflict') {
            cellClass =
              'border-rose-200 bg-rose-50 text-rose-900 hover:border-rose-400';
            dotClass = 'bg-rose-500';
          } else if (status === 'busy') {
            cellClass =
              'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400';
            dotClass = 'bg-amber-500';
          } else if (status === 'optimal') {
            cellClass =
              'border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:border-emerald-400';
            dotClass = 'bg-emerald-500';
          } else if (status === 'current') {
            cellClass = 'border-slate-400 bg-slate-100 font-bold text-slate-900';
          }

          if (isSelected) {
            cellClass =
              'border-indigo-600 bg-indigo-600 font-bold text-white ring-2 ring-indigo-300';
            dotClass = 'bg-white';
          }

          return (
            <button
              key={iso}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectDate(iso)}
              title={`${iso} — ${label}`}
              aria-label={`${iso}, ${label}`}
              aria-pressed={isSelected}
              className={`tabular-nums relative flex h-9 cursor-pointer flex-col items-center justify-center rounded-lg border text-xs transition-colors disabled:cursor-not-allowed ${cellClass} ${
                isToday && !isSelected ? 'ring-1 ring-indigo-500' : ''
              }`}
            >
              <span>{dayNum}</span>
              {dotClass && (
                <span
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${dotClass}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Compact Legend */}
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-[10px] font-medium text-slate-600">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
          Optimal
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
          Busy
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
          Conflict
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-xs bg-slate-300" aria-hidden="true" />
          Disallowed
        </span>
      </div>
    </div>
  );
};
