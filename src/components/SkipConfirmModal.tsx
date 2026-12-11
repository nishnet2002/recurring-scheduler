import React from 'react';
import { FastForward, X } from 'lucide-react';
import type { SkipPolicy, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { formatFullDate } from '../utils/dates';

interface SkipConfirmModalProps {
  occurrence: TaskOccurrence | null;
  task: TaskDefinition | null;
  onClose: () => void;
  onConfirmSkip: (occurrence: TaskOccurrence, policy: SkipPolicy) => void;
}

export const SkipConfirmModal: React.FC<SkipConfirmModalProps> = ({
  occurrence,
  task,
  onClose,
  onConfirmSkip,
}) => {
  const [policy, setPolicy] = React.useState<SkipPolicy>('skip_cycle');

  React.useEffect(() => {
    if (task) {
      setPolicy(task.skipPolicy);
    }
  }, [task]);

  if (!occurrence || !task) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Skip ${task.id}`}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <FastForward className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Skip {task.id} & Rebalance Future
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close skip dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-sm text-slate-700">
            Mark <strong>{task.id}</strong> ({task.label}) on{' '}
            <strong>{formatFullDate(occurrence.scheduledDate)}</strong> as skipped and
            rebalance the future schedule window.
          </p>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="skipPolicyChoice"
                checked={policy === 'skip_cycle'}
                onChange={() => setPolicy('skip_cycle')}
                className="mt-0.5 text-indigo-600"
              />
              <span>
                <strong className="block text-slate-900">
                  Skip this cycle & smooth surrounding load
                </strong>
                <span className="text-slate-600">
                  Logs this occurrence as skipped, respects cooldown before next cycle, and
                  rebalances future tasks to remove gaps or spikes.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="skipPolicyChoice"
                checked={policy === 'reschedule_soonest'}
                onChange={() => setPolicy('reschedule_soonest')}
                className="mt-0.5 text-indigo-600"
              />
              <span>
                <strong className="block text-slate-900">
                  Reschedule replacement soonest
                </strong>
                <span className="text-slate-600">
                  Logs this date as skipped, places a replacement occurrence in the earliest
                  non-overlapping future day, and shifts subsequent cycles.
                </span>
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmSkip(occurrence, policy);
                onClose();
              }}
              className="cursor-pointer rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Skip & Rebalance
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
