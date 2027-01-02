import React from 'react';
import { Check, Plus } from 'lucide-react';
import { CLASS_PALETTE, pickNextCategoryColor } from '../data/seedData';
import type { ClassMetadata } from '../types/schedule';
import {
  graphemeLength,
  normalizeCompareKey,
  sanitizeDisplayText,
} from '../utils/textSafety';

const COLOR_LABELS: Record<string, string> = {
  '#2F6F5E': 'Pine',
  '#3B6B8C': 'Slate Blue',
  '#A65D3B': 'Terracotta',
  '#6B7B3A': 'Olive',
  '#8A5A44': 'Umber',
  '#2B7A78': 'Sea Teal',
  '#B45309': 'Amber',
  '#52606D': 'Stone',
};

interface CategoryQuickCreateProps {
  existingClasses: ClassMetadata[];
  onCreate: (input: {
    name: string;
    colorHex: string;
    description: string;
  }) => Promise<ClassMetadata | null> | ClassMetadata | null;
  onCancel?: () => void;
  showDescription?: boolean;
  submitLabel?: string;
  heading?: string;
}

/**
 * Reusable inline category creator. Uses non-form controls so it can safely be
 * embedded inside Add/Edit task forms without nesting <form> elements.
 */
export const CategoryQuickCreate: React.FC<CategoryQuickCreateProps> = ({
  existingClasses,
  onCreate,
  onCancel,
  showDescription = false,
  submitLabel = 'Add Category',
  heading = 'New Category',
}) => {
  const [name, setName] = React.useState('');
  const [colorHex, setColorHex] = React.useState(() =>
    pickNextCategoryColor(existingClasses),
  );
  const [description, setDescription] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const nameId = React.useId();
  const descId = React.useId();
  const customColorId = React.useId();

  const handleSubmit = async () => {
    const trimmed = sanitizeDisplayText(name);
    if (!trimmed) {
      setError('Enter a category name (e.g., Health, Home, Work).');
      return;
    }
    if (graphemeLength(trimmed) > 40) {
      setError('Category name must be 40 characters or fewer.');
      return;
    }
    const cleanDesc = sanitizeDisplayText(description);
    if (graphemeLength(cleanDesc) > 120) {
      setError('Category description must be 120 characters or fewer.');
      return;
    }
    const duplicate = existingClasses.some(
      (c) => normalizeCompareKey(c.name) === normalizeCompareKey(trimmed),
    );
    if (duplicate) {
      setError(`Category "${trimmed}" already exists.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await onCreate({
        name: trimmed,
        colorHex,
        description: cleanDesc,
      });
      if (created) {
        setName('');
        setDescription('');
        setColorHex(pickNextCategoryColor([...existingClasses, created]));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--rs-ink)]">{heading}</span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-md px-2 py-0.5 text-xs font-semibold text-[var(--rs-accent-soft-ink)] hover:bg-[var(--rs-surface)]"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--rs-danger-ink)]"
        >
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={showDescription ? '' : 'sm:col-span-2'}>
          <label
            htmlFor={nameId}
            className="block text-xs font-semibold text-[var(--rs-accent-soft-ink)]"
          >
            Category Name
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            maxLength={160}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="e.g., Health & Fitness, Finance, Home"
            className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base font-medium sm:py-1.5 sm:text-sm"
          />
        </div>

        {showDescription && (
          <div>
            <label
              htmlFor={descId}
              className="block text-xs font-semibold text-[var(--rs-accent-soft-ink)]"
            >
              Description{' '}
              <span className="font-normal opacity-85">(optional)</span>
            </label>
            <input
              id={descId}
              type="text"
              value={description}
              maxLength={400}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="What belongs in this category?"
              className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:py-1.5 sm:text-sm"
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="block text-[0.6875rem] font-semibold text-[var(--rs-accent-soft-ink)]">
            Accent Color
          </span>
          <div
            role="radiogroup"
            aria-label="Category accent color"
            className="flex flex-wrap items-center gap-1.5"
          >
            {CLASS_PALETTE.map((hex) => {
              const selected = colorHex.toUpperCase() === hex.toUpperCase();
              const swatchName = COLOR_LABELS[hex] ?? hex;
              return (
                <button
                  key={hex}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${swatchName} color`}
                  onClick={() => setColorHex(hex)}
                  className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white transition-transform ${
                    selected
                      ? 'scale-105 ring-2 ring-[var(--rs-focus-ring)] ring-offset-2 ring-offset-[var(--rs-accent-soft)]'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              );
            })}
            <label
              htmlFor={customColorId}
              className="rs-btn-secondary inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2 text-[0.6875rem] font-medium"
            >
              <span>Custom</span>
              <input
                id={customColorId}
                type="color"
                aria-label="Custom category color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handleSubmit();
          }}
          className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {submitLabel}
        </button>
      </div>
    </div>
  );
};
