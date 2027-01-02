import React from 'react';
import {
  ALL_WEEKDAYS,
  formatAllowedWeekdaysSummary,
  normalizeAllowedWeekdays,
} from '../utils/weekdayRules';

const PILL_OPTIONS: Array<{ dow: number; short: string; label: string }> = [
  { dow: 1, short: 'M', label: 'Monday' },
  { dow: 2, short: 'T', label: 'Tuesday' },
  { dow: 3, short: 'W', label: 'Wednesday' },
  { dow: 4, short: 'T', label: 'Thursday' },
  { dow: 5, short: 'F', label: 'Friday' },
  { dow: 6, short: 'S', label: 'Saturday' },
  { dow: 0, short: 'S', label: 'Sunday' },
];

interface WeekdayRulePickerProps {
  value?: number[];
  onChange: (next?: number[]) => void;
}

export const WeekdayRulePicker: React.FC<WeekdayRulePickerProps> = ({
  value,
  onChange,
}) => {
  const selected = React.useMemo(() => {
    const normalized = normalizeAllowedWeekdays(value);
    return new Set(normalized ?? ALL_WEEKDAYS);
  }, [value]);

  const toggleDay = (dow: number) => {
    const next = new Set(selected);
    if (next.has(dow)) {
      if (next.size <= 1) return; // Guardrail: keep at least 1 allowed day
      next.delete(dow);
    } else {
      next.add(dow);
    }
    onChange(normalizeAllowedWeekdays(Array.from(next)));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--rs-ink-secondary)]">Allowed days</span>
        <div className="flex items-center gap-2.5 text-[0.6875rem] font-semibold">
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="cursor-pointer text-[var(--rs-accent-text)] hover:underline"
          >
            Any
          </button>
          <button
            type="button"
            onClick={() => onChange([1, 2, 3, 4, 5])}
            className="cursor-pointer text-[var(--rs-accent-text)] hover:underline"
          >
            Weekdays
          </button>
          <button
            type="button"
            onClick={() => onChange([0, 6])}
            className="cursor-pointer text-[var(--rs-accent-text)] hover:underline"
          >
            Weekends
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Allowed days of week">
        {PILL_OPTIONS.map((item) => {
          const active = selected.has(item.dow);
          return (
            <button
              key={item.dow}
              type="button"
              onClick={() => toggleDay(item.dow)}
              aria-pressed={active}
              aria-label={item.label}
              title={item.label}
              className={`h-9 cursor-pointer rounded-lg border text-xs font-semibold ${
                active
                  ? 'border-[var(--rs-accent)] bg-[var(--rs-accent)] text-[var(--rs-accent-ink)]'
                  : 'border-[var(--rs-border-strong)] bg-[var(--rs-surface)] text-[var(--rs-ink-muted)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)]'
              }`}
            >
              {item.short}
            </button>
          );
        })}
      </div>

      <p
        className="truncate text-[0.6875rem] text-[var(--rs-ink-muted)]"
        title={formatAllowedWeekdaysSummary(value)}
      >
        Rule:{' '}
        <span className="font-medium text-[var(--rs-ink-secondary)]">
          {formatAllowedWeekdaysSummary(value)}
        </span>
      </p>
    </div>
  );
};
