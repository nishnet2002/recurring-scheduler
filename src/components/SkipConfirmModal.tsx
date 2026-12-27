import React from 'react';
import { FastForward, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useIsMobile } from '../hooks/useIsMobile';
import type { SkipPolicy, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { formatFullDate } from '../utils/dates';
import { MobilePageShell } from './MobilePageShell';

interface SkipConfirmModalProps {
  occurrence: TaskOccurrence | null;
  task: TaskDefinition | null;
  onClose: () => void;
  onConfirmSkip: (occurrence: TaskOccurrence, policy: SkipPolicy) => void;
  asPage?: boolean;
}

export const SkipConfirmModal: React.FC<SkipConfirmModalProps> = ({
  occurrence,
  task,
  onClose,
  onConfirmSkip,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  useBodyScrollLock(Boolean(occurrence && task) && !isPageMode);

  const [policy, setPolicy] = React.useState<SkipPolicy>('skip_cycle');

  React.useEffect(() => {
    if (task) {
      setPolicy(task.skipPolicy);
    }
  }, [task]);

  if (!occurrence || !task) return null;

  const confirmAndClose = () => {
    onConfirmSkip(occurrence, policy);
    onClose();
  };

  const body = (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        Mark <strong>{task.id}</strong> ({task.label}) on{' '}
        <strong>{formatFullDate(occurrence.scheduledDate)}</strong> as skipped and
        adjust upcoming tasks to keep the schedule balanced.
      </p>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
        <label className="flex cursor-pointer items-start gap-2.5 py-1">
          <input
            type="radio"
            name="skipPolicyChoice"
            checked={policy === 'skip_cycle'}
            onChange={() => setPolicy('skip_cycle')}
            className="mt-0.5 text-indigo-600"
          />
          <span>
            <strong className="block text-slate-900">Skip this time</strong>
            <span className="text-slate-600">
              Keep the next planned date and adjust nearby tasks to avoid busy days.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 py-1">
          <input
            type="radio"
            name="skipPolicyChoice"
            checked={policy === 'reschedule_soonest'}
            onChange={() => setPolicy('reschedule_soonest')}
            className="mt-0.5 text-indigo-600"
          />
          <span>
            <strong className="block text-slate-900">
              Replace it on the next available day
            </strong>
            <span className="text-slate-600">
              Add a make-up task on the next available day and shift later dates.
            </span>
          </span>
        </label>
      </div>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title={`Skip ${task.id}`}
        subtitle={formatFullDate(occurrence.scheduledDate)}
        ariaLabel={`Skip ${task.id}`}
        onBack={onClose}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 active:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmAndClose}
              className="flex-1 cursor-pointer rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white active:bg-amber-700"
            >
              Skip and adjust
            </button>
          </div>
        }
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          {body}
        </div>
      </MobilePageShell>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/45 p-2 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Skip ${task.id}`}
    >
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2">
            <FastForward className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Skip {task.id} and adjust the schedule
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

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {body}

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
              onClick={confirmAndClose}
              className="cursor-pointer rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Skip and adjust
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
