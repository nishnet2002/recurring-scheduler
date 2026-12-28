import React from 'react';
import {
  formatCategoryDisplayName,
  formatCategoryShortName,
  getDefaultClassColor,
} from '../data/seedData';
import type { ClassMetadata } from '../types/schedule';

interface CategoryBadgeProps {
  classMeta?: ClassMetadata;
  classCode: string;
  /** Compact removes extra horizontal padding for tight calendar cells */
  size?: 'xs' | 'sm';
  /** Show full category name instead of stripping legacy "Category 1 — ..." subtitle */
  full?: boolean;
  className?: string;
}

/**
 * Displays a category consistently across the app: a color-coded dot paired
 * with the human-readable category name on a neutral surface.
 */
export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  classMeta,
  classCode,
  size = 'sm',
  full = false,
  className = '',
}) => {
  const color = classMeta?.colorHex ?? getDefaultClassColor(classCode);
  const label = full
    ? formatCategoryDisplayName(classMeta, classCode)
    : formatCategoryShortName(classMeta, classCode);

  const sizing =
    size === 'xs'
      ? 'gap-1 px-1.5 py-0.5 text-[10px]'
      : 'gap-1.5 px-2 py-0.5 text-[11px]';

  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full border border-slate-200 bg-slate-50 font-medium text-slate-700 ${sizing} ${className}`}
      title={formatCategoryDisplayName(classMeta, classCode)}
    >
      <span
        className={`shrink-0 rounded-full ${size === 'xs' ? 'h-1.5 w-1.5' : 'h-2 w-2'}`}
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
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
    className={`inline-flex shrink-0 items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 ${className}`}
    title={`Task code: ${code}`}
  >
    {labelPrefix ? `${labelPrefix} ${code}` : code}
  </span>
);
