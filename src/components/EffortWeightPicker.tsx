import React from 'react';

interface EffortWeightPickerProps {
  value: number;
  onChange: (weight: number) => void;
  id?: string;
}

const WEIGHT_OPTIONS: ReadonlyArray<{ value: number; hint: string }> = [
  { value: 1, hint: 'Light' },
  { value: 2, hint: 'Easy' },
  { value: 3, hint: 'Medium' },
  { value: 4, hint: 'Heavy' },
  { value: 5, hint: 'Max' },
];

export const EffortWeightPicker: React.FC<EffortWeightPickerProps> = ({
  value,
  onChange,
  id,
}) => {
  const clamped = Math.min(5, Math.max(1, Math.round(value) || 1));

  return (
    <div id={id} data-no-swipe="true">
      <div className="flex items-center justify-between gap-2">
        <span className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
          Effort Weight (1–5 points)
        </span>
        <span className="tabular-nums text-[11px] font-semibold text-[var(--rs-accent-text)]">
          {clamped} {clamped === 1 ? 'pt' : 'pts'} ·{' '}
          {WEIGHT_OPTIONS.find((o) => o.value === clamped)?.hint}
        </span>
      </div>
      <div
        role="radiogroup"
        aria-label="Effort Weight (1–5)"
        className="mt-1.5 grid grid-cols-5 gap-1.5"
      >
        {WEIGHT_OPTIONS.map((option) => {
          const selected = clamped === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${option.value} ${option.value === 1 ? 'point' : 'points'} (${option.hint})`}
              onClick={() => onChange(option.value)}
              className={`flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center ${
                selected
                  ? 'border-[var(--rs-accent)] bg-[var(--rs-accent)] text-[var(--rs-accent-ink)] shadow-[var(--rs-shadow-xs)]'
                  : 'border-[var(--rs-border-strong)] bg-[var(--rs-surface)] text-[var(--rs-ink)] hover:bg-[var(--rs-surface-subtle)]'
              }`}
            >
              <span className="tabular-nums text-sm font-semibold leading-none">
                {option.value}
              </span>
              <span
                className={`mt-1 text-[11px] font-medium leading-none ${
                  selected ? 'opacity-90' : 'text-[var(--rs-ink-muted)]'
                }`}
              >
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
