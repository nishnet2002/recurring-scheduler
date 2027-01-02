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
import { SwipePeriodPager } from './SwipePeriodPager';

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

const WEEKDAY_HEADERS_MON = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const WEEKDAY_HEADERS_SUN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

type DayStatus = 'out' | 'current' | 'past' | 'disallowed' | 'conflict' | 'busy' | 'optimal';

interface DayMetaEntry {
  iso: string;
  status: DayStatus;
  label: string;
}

function computeMonthDayMeta(
  monthStart: string,
  occurrence: TaskOccurrence,
  task: TaskDefinition,
  tasks: TaskDefinition[],
  allOccurrences: TaskOccurrence[],
  settings: ScheduleSettings,
  todayIso: string,
): { leadingEmpty: number; dayMeta: DayMetaEntry[] } {
  const horizonStart = settings.horizonStartDate;
  const horizonEnd = addDays(horizonStart, settings.horizonDays - 1);
  const monthDates = getMonthDates(monthStart);
  const leadingEmpty = (() => {
    if (monthDates.length === 0) return 0;
    const dow = getDayOfWeekUTC(monthDates[0]);
    return settings.weekStartsOn === 1 ? (dow + 6) % 7 : dow;
  })();

  const allowed = normalizeAllowedWeekdays(task.allowedWeekdays);
  const allowedSet = allowed ? new Set(allowed) : null;

  const dayMeta: DayMetaEntry[] = monthDates.map((iso) => {
    const outOfRange = iso < horizonStart || iso > horizonEnd;
    const isCurrent = iso === occurrence.scheduledDate;
    const isPast = iso < todayIso;
    const weekdayDisallowed = Boolean(allowedSet && !allowedSet.has(getDayOfWeekUTC(iso)));
    if (outOfRange) {
      return { iso, status: 'out', label: 'Outside schedule horizon' };
    }
    if (isCurrent) {
      return { iso, status: 'current', label: 'Current scheduled date' };
    }
    if (isPast) {
      return { iso, status: 'past', label: 'Past date — confirmation required' };
    }
    if (weekdayDisallowed) {
      return { iso, status: 'disallowed', label: 'Disallowed weekday' };
    }
    const validation = validateMove(
      occurrence,
      iso,
      tasks,
      allOccurrences,
      settings,
      todayIso,
    );
    if (validation.hardViolation || validation.severity === 'error') {
      return {
        iso,
        status: 'conflict',
        label: validation.reasons[0] ?? 'Conflict',
      };
    }
    if (validation.severity === 'warning') {
      return {
        iso,
        status: 'busy',
        label: validation.reasons[0] ?? 'Busy day',
      };
    }
    return { iso, status: 'optimal', label: 'Optimal spacing' };
  });

  return { leadingEmpty, dayMeta };
}

interface MiniMonthGridProps {
  monthStart: string;
  occurrence: TaskOccurrence;
  task: TaskDefinition;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  tasks: TaskDefinition[];
  allOccurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  todayIso: string;
  interactive: boolean;
}

const MiniMonthGrid: React.FC<MiniMonthGridProps> = ({
  monthStart,
  occurrence,
  task,
  selectedDate,
  onSelectDate,
  tasks,
  allOccurrences,
  settings,
  todayIso,
  interactive,
}) => {
  const { leadingEmpty, dayMeta } = React.useMemo(
    () =>
      computeMonthDayMeta(
        monthStart,
        occurrence,
        task,
        tasks,
        allOccurrences,
        settings,
        todayIso,
      ),
    [monthStart, occurrence, task, tasks, allOccurrences, settings, todayIso],
  );

  return (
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
          'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink)] hover:border-[var(--rs-accent)]';
        let dotBg = '';

        if (status === 'out') {
          cellClass = 'border-transparent bg-transparent text-[var(--rs-ink-muted)] opacity-35';
        } else if (status === 'past') {
          cellClass =
            'border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] text-[var(--rs-ink-muted)] hover:border-[var(--rs-danger-border)] hover:bg-[var(--rs-danger-bg)] hover:text-[var(--rs-danger-ink)]';
        } else if (status === 'disallowed') {
          cellClass =
            'border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] text-[var(--rs-ink-muted)] line-through opacity-75 hover:border-[var(--rs-border-strong)]';
        } else if (status === 'conflict') {
          cellClass =
            'border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)] hover:border-[var(--rs-danger-solid)]';
          dotBg = 'var(--rs-danger-solid)';
        } else if (status === 'busy') {
          cellClass =
            'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)] hover:border-[var(--rs-warning-solid)]';
          dotBg = 'var(--rs-warning-solid)';
        } else if (status === 'optimal') {
          cellClass =
            'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)] hover:border-[var(--rs-success-solid)]';
          dotBg = 'var(--rs-load-light-fill)';
        } else if (status === 'current') {
          cellClass =
            'border-[var(--rs-border-strong)] bg-[var(--rs-surface-hover)] font-semibold text-[var(--rs-ink)]';
        }

        if (isSelected) {
          if (status === 'past') {
            cellClass =
              'border-[var(--rs-danger-solid)] bg-[var(--rs-danger-solid)] font-semibold text-[var(--rs-danger-solid-ink)] ring-2 ring-[var(--rs-danger-border)]';
            dotBg = '';
          } else {
            cellClass =
              'border-[var(--rs-accent)] bg-[var(--rs-accent)] font-semibold text-[var(--rs-accent-ink)] ring-2 ring-[var(--rs-accent-soft-border)]';
            dotBg = 'var(--rs-accent-ink)';
          }
        }

        const baseClasses = `tabular-nums relative flex h-9 flex-col items-center justify-center rounded-lg border text-xs ${cellClass} ${
          isToday && !isSelected ? 'ring-1 ring-[var(--rs-accent)]' : ''
        }`;

        if (!interactive) {
          return (
            <div key={iso} className={baseClasses}>
              <span>{dayNum}</span>
              {dotBg && (
                <span
                  className="mt-0.5 h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: dotBg }}
                  aria-hidden="true"
                />
              )}
            </div>
          );
        }

        return (
          <button
            key={iso}
            type="button"
            disabled={isDisabled}
            onClick={() => onSelectDate(iso)}
            title={`${iso} — ${label}`}
            aria-label={`${dayNum} (${iso}), ${label}`}
            aria-pressed={isSelected}
            className={`${baseClasses} cursor-pointer disabled:cursor-not-allowed`}
          >
            <span>{dayNum}</span>
            {dotBg && (
              <span
                className="mt-0.5 h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: dotBg }}
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

/**
 * Interactive month mini-calendar for MoveOccurrenceModal that highlights
 * Optimal, Busy, Conflict, and Disallowed weekday dates at a glance and
 * supports native horizontal scroll-snap month swiping.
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
    getMonthStart(
      selectedDate || (occurrence.scheduledDate < todayIso ? todayIso : occurrence.scheduledDate),
    ),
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
  const prevMonth = addMonths(viewMonth, -1);
  const nextMonth = addMonths(viewMonth, 1);
  const canPrev = viewMonth > firstMonth;
  const canNext = viewMonth < lastMonth;

  const headers =
    settings.weekStartsOn === 1 ? WEEKDAY_HEADERS_MON : WEEKDAY_HEADERS_SUN;

  return (
    <div
      aria-label="Visual move date calendar"
      className="rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => setViewMonth(prevMonth)}
          aria-label="Previous calendar month"
          className="rs-btn-secondary inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="text-xs font-semibold text-[var(--rs-ink)]">
          {formatMonthYear(viewMonth)}
        </span>
        <button
          type="button"
          disabled={!canNext}
          onClick={() => setViewMonth(nextMonth)}
          aria-label="Next calendar month"
          className="rs-btn-secondary inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[0.6875rem] font-semibold text-[var(--rs-ink-muted)]">
        {headers.map((h, i) => (
          <div key={`${h}-${i}`} className="py-0.5">
            {h}
          </div>
        ))}
      </div>

      <SwipePeriodPager
        enabled
        periodKey={viewMonth}
        canPrev={canPrev}
        canNext={canNext}
        onPrev={() => setViewMonth(prevMonth)}
        onNext={() => setViewMonth(nextMonth)}
        prevPreview={
          <MiniMonthGrid
            monthStart={prevMonth}
            occurrence={occurrence}
            task={task}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
            tasks={tasks}
            allOccurrences={allOccurrences}
            settings={settings}
            todayIso={todayIso}
            interactive={false}
          />
        }
        nextPreview={
          <MiniMonthGrid
            monthStart={nextMonth}
            occurrence={occurrence}
            task={task}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
            tasks={tasks}
            allOccurrences={allOccurrences}
            settings={settings}
            todayIso={todayIso}
            interactive={false}
          />
        }
      >
        <MiniMonthGrid
          monthStart={viewMonth}
          occurrence={occurrence}
          task={task}
          selectedDate={selectedDate}
          onSelectDate={onSelectDate}
          tasks={tasks}
          allOccurrences={allOccurrences}
          settings={settings}
          todayIso={todayIso}
          interactive
        />
      </SwipePeriodPager>

      {/* Compact Legend */}
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-[var(--rs-border)] pt-2 text-[0.6875rem] font-medium text-[var(--rs-ink-secondary)]">
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: 'var(--rs-load-light-fill)' }}
            aria-hidden="true"
          />
          Optimal
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: 'var(--rs-warning-solid)' }}
            aria-hidden="true"
          />
          Busy
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: 'var(--rs-danger-solid)' }}
            aria-hidden="true"
          />
          Conflict
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="inline-block h-2 w-2 rounded-[2px] bg-[var(--rs-border-strong)]"
            aria-hidden="true"
          />
          Disallowed
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full border border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)]"
            aria-hidden="true"
          />
          Past
        </span>
      </div>
    </div>
  );
};
