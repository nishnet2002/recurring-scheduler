import React from 'react';
import { ArrowRight, Sparkles, Undo2, X } from 'lucide-react';
import { getDefaultClassColor } from '../data/seedData';
import type { ClassMetadata } from '../types/schedule';
import { formatShortDate } from '../utils/dates';
import type { RebalanceDiffReport } from '../utils/rebalanceDiff';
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
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur-xs sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
          <div className="min-w-0">
            <h1 id={titleId} className="truncate text-base font-bold text-slate-900">
              What Changed
            </h1>
            <p className="truncate text-xs text-slate-600">{report.title}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rebalance summary"
          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="tabular-nums rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800">
            {report.movedCount} moved
          </span>
          {report.addedCount > 0 && (
            <span className="tabular-nums rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
              +{report.addedCount} added
            </span>
          )}
          {report.removedCount > 0 && (
            <span className="tabular-nums rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800">
              -{report.removedCount} removed
            </span>
          )}
        </div>

        {previewChanges.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-600">
            No upcoming dates needed to shift.
          </p>
        ) : (
          <ul className="space-y-2">
            {previewChanges.map((item, idx) => {
              const color =
                classMap.get(item.classCode)?.colorHex ??
                getDefaultClassColor(item.classCode);
              return (
                <li
                  key={`${item.taskId}-${item.fromDate ?? ''}-${item.toDate ?? ''}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs"
                  style={{ borderLeftWidth: '3px', borderLeftColor: color }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-bold text-slate-900">
                        {item.taskLabel}
                      </span>
                      <span
                        className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {item.taskId}
                      </span>
                    </div>

                    <div className="tabular-nums flex shrink-0 items-center gap-1 font-semibold text-slate-700">
                      {item.kind === 'moved' && item.fromDate && item.toDate && (
                        <>
                          <span className="text-slate-500 line-through">
                            {formatShortDate(item.fromDate)}
                          </span>
                          <ArrowRight className="h-3 w-3 text-indigo-600" aria-hidden="true" />
                          <span className="text-indigo-700">
                            {formatShortDate(item.toDate)}
                          </span>
                        </>
                      )}
                      {item.kind === 'added' && item.toDate && (
                        <span className="text-emerald-700">
                          Added {formatShortDate(item.toDate)}
                        </span>
                      )}
                      {item.kind === 'removed' && item.fromDate && (
                        <span className="text-amber-700">
                          Removed {formatShortDate(item.fromDate)}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">{item.reason}</p>
                </li>
              );
            })}
          </ul>
        )}

        {report.changes.length > previewChanges.length && (
          <p className="text-center text-[11px] text-slate-500">
            Showing first {previewChanges.length} of {report.changes.length} adjustments.
          </p>
        )}
      </div>

      <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur-xs sm:px-5">
        {canUndo ? (
          <button
            type="button"
            onClick={() => {
              onUndo();
              onClose();
            }}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
          className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          Done
        </button>
      </div>
    </NativeDialog>
  );
};
