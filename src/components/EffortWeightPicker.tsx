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
        <span className="block text-xs font-semibold text-slate-700">
          Effort Weight (1–5 points)
        </span>
        <span className="tabular-nums text-[11px] font-semibold text-indigo-700">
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
              className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                selected
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-2xs'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="tabular-nums text-sm font-bold leading-none">
                {option.value}
              </span>
              <span
                className={`mt-1 text-[10px] font-medium leading-none ${
                  selected ? 'text-indigo-100' : 'text-slate-500'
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
