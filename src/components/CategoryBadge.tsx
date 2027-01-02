import React from 'react';
import { Check } from 'lucide-react';
import {
  formatCategoryDisplayName,
  formatCategoryShortName,
  getDefaultClassColor,
} from '../data/seedData';
import type { ClassMetadata, OccurrenceStatus } from '../types/schedule';

interface CategoryCircleProps {
  classMeta?: ClassMetadata;
  classCode: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  status?: OccurrenceStatus;
  className?: string;
}

const CIRCLE_SIZE_CLASSES: Record<NonNullable<CategoryCircleProps['size']>, string> = {
  xs: 'h-4 w-4',
  sm: 'h-6 w-6',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

/**
 * Pure solid category-color circular anchor (no letters) giving every task card
 * an unmistakable profile-picture-style visual cue while honoring Quiet Almanac restraint.
 */
export const CategoryCircle: React.FC<CategoryCircleProps> = ({
  classMeta,
  classCode,
  size = 'md',
  status,
  className = '',
}) => {
  const color = classMeta?.colorHex ?? getDefaultClassColor(classCode);
  const isCompleted = status === 'completed';
  const isSkipped = status === 'skipped';
  const showCornerCheck = isCompleted && (size === 'md' || size === 'lg');

  return (
    <span
      aria-hidden="true"
      className={`rs-category-avatar relative inline-flex shrink-0 items-center justify-center rounded-full ${CIRCLE_SIZE_CLASSES[size]} ${
        isCompleted
          ? 'opacity-85 ring-2 ring-[var(--rs-success-border)]'
          : isSkipped
            ? 'opacity-45 grayscale-[35%]'
            : ''
      } ${className}`}
      style={{ backgroundColor: color }}
    >
      {showCornerCheck && (
        <span className="absolute -right-0.5 -bottom-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full border border-[var(--rs-surface)] bg-[var(--rs-success-solid)] text-[var(--rs-success-solid-ink)]">
          <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
        </span>
      )}
    </span>
  );
};

interface CategoryBadgeProps {
  classMeta?: ClassMetadata;
  classCode: string;
  /** Compact removes extra horizontal padding for tight calendar cells */
  size?: 'xs' | 'sm';
  /** Show full category name instead of stripping legacy "Category 1 — ..." subtitle */
  full?: boolean;
  /** Hide the leading dot when already paired with a CategoryCircle */
  hideDot?: boolean;
  className?: string;
}

/**
 * Displays a category consistently across the app: a category-tinted pill
 * with readable theme ink and an optional leading color pip.
 */
export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  classMeta,
  classCode,
  size = 'sm',
  full = false,
  hideDot = false,
  className = '',
}) => {
  const color = classMeta?.colorHex ?? getDefaultClassColor(classCode);
  const label = full
    ? formatCategoryDisplayName(classMeta, classCode)
    : formatCategoryShortName(classMeta, classCode);

  const sizing =
    size === 'xs'
      ? 'gap-1 px-2 py-0.5 text-[0.6875rem] font-semibold leading-tight'
      : 'gap-1.5 px-2.5 py-0.5 text-xs font-semibold leading-snug';

  return (
    <span
      className={`rs-category-pill inline-flex max-w-full items-center rounded-full border ${sizing} ${className}`}
      style={{ '--rs-cat-color': color } as React.CSSProperties}
      title={formatCategoryDisplayName(classMeta, classCode)}
    >
      {!hideDot && (
        <span
          className={`shrink-0 rounded-full ring-1 ring-black/15 ${size === 'xs' ? 'h-1.5 w-1.5' : 'h-2 w-2'}`}
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
};

interface TaskCodeTagProps {
  code: string;
  labelPrefix?: string;
  className?: string;
}

/**
 * Quiet, muted monospace identifier for a task's optional short code so it
 * stays visually distinct from both the primary Task Name and the Category badge.
 */
export const TaskCodeTag: React.FC<TaskCodeTagProps> = ({
  code,
  labelPrefix,
  className = '',
}) => (
  <span
    className={`inline-flex shrink-0 items-center rounded border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-1.5 py-0.5 font-mono text-[0.6875rem] font-medium text-[var(--rs-ink-muted)] ${className}`}
    title={`Task code: ${code}`}
  >
    {labelPrefix ? `${labelPrefix} ${code}` : code}
  </span>
);
