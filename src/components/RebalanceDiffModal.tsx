import React from 'react';
import { ArrowRight, Sparkles, Undo2, X } from 'lucide-react';
import { getDefaultClassColor } from '../data/seedData';
import type { ClassMetadata } from '../types/schedule';
import { formatShortDate } from '../utils/dates';
import type { RebalanceDiffReport } from '../utils/rebalanceDiff';
import { CategoryBadge } from './CategoryBadge';
import { NativeDialog } from './NativeDialog';

interface RebalanceDiffModalProps {
  report: RebalanceDiffReport | null;
  isOpen: boolean;
  classes: ClassMetadata[];
  canUndo: boolean;
  onUndo: () => void;
  onClose: () => void;
}

/**
 * Explainable rebalance diff modal ("See what changed") listing every moved,
 * added, or removed upcoming occurrence with human-readable reasoning and 1-click Undo.
 */
export const RebalanceDiffModal: React.FC<RebalanceDiffModalProps> = ({
  report,
  isOpen,
  classes,
  canUndo,
  onUndo,
  onClose,
}) => {
  const titleId = React.useId();
  if (!isOpen || !report) return null;

  const classMap = new Map(classes.map((c) => [c.classCode, c]));
  const previewChanges = report.changes.slice(0, 40);

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-lg"
    >
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rs-border)] px-4 py-3.5 backdrop-blur-xs sm:px-5"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles
            className="h-5 w-5 shrink-0 text-[var(--rs-accent-text)]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h1
              id={titleId}
              className="truncate text-base font-semibold text-[var(--rs-ink)]"
            >
              What Changed
            </h1>
            <p className="truncate text-xs text-[var(--rs-ink-muted)]">{report.title}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rebalance summary"
          className="rs-btn-ghost cursor-pointer rounded-lg p-1.5"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="tabular-nums rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--rs-accent-soft-ink)]">
            {report.movedCount} moved
          </span>
          {report.addedCount > 0 && (
            <span className="tabular-nums rounded-full border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2.5 py-0.5 font-semibold text-[var(--rs-success-ink)]">
              +{report.addedCount} added
            </span>
          )}
          {report.removedCount > 0 && (
            <span className="tabular-nums rounded-full border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2.5 py-0.5 font-semibold text-[var(--rs-warning-ink)]">
              -{report.removedCount} removed
            </span>
          )}
        </div>

        {previewChanges.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--rs-border-strong)] p-4 text-center text-xs text-[var(--rs-ink-muted)]">
            No upcoming dates needed to shift.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
            {previewChanges.map((item, idx) => {
              const cls = classMap.get(item.classCode);
              const color = cls?.colorHex ?? getDefaultClassColor(item.classCode);
              return (
                <li
                  key={`${item.taskId}-${item.fromDate ?? ''}-${item.toDate ?? ''}-${idx}`}
                  className="px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-semibold text-[var(--rs-ink)]">
                        {item.taskLabel}
                      </span>
                      <CategoryBadge
                        classMeta={cls}
                        classCode={item.classCode}
                        size="xs"
                      />
                    </div>

                    <div className="tabular-nums flex shrink-0 items-center gap-1 font-semibold text-[var(--rs-ink-secondary)]">
                      {item.kind === 'moved' && item.fromDate && item.toDate && (
                        <>
                          <span className="text-[var(--rs-ink-muted)] line-through">
                            {formatShortDate(item.fromDate)}
                          </span>
                          <ArrowRight
                            className="h-3 w-3 text-[var(--rs-accent-text)]"
                            aria-hidden="true"
                          />
                          <span className="text-[var(--rs-accent-text)]">
                            {formatShortDate(item.toDate)}
                          </span>
                        </>
                      )}
                      {item.kind === 'added' && item.toDate && (
                        <span className="text-[var(--rs-success-ink)]">
                          Added {formatShortDate(item.toDate)}
                        </span>
                      )}
                      {item.kind === 'removed' && item.fromDate && (
                        <span className="text-[var(--rs-warning-ink)]">
                          Removed {formatShortDate(item.fromDate)}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 pl-4 text-[11px] text-[var(--rs-ink-muted)]">
                    {item.reason}
                  </p>
                </li>
              );
            })}
          </ul>
        )}

        {report.changes.length > previewChanges.length && (
          <p className="text-center text-[11px] text-[var(--rs-ink-muted)]">
            Showing first {previewChanges.length} of {report.changes.length} adjustments.
          </p>
        )}
      </div>

      <div
        className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5"
        style={{ backgroundColor: 'var(--rs-surface-subtle)' }}
      >
        {canUndo ? (
          <button
            type="button"
            onClick={() => {
              onUndo();
              onClose();
            }}
            className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Undo Rebalance
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onClose}
          className="rs-btn-primary cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold"
        >
          Done
        </button>
      </div>
    </NativeDialog>
  );
};
