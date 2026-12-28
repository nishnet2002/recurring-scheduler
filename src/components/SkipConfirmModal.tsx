import React from 'react';
import { FastForward, X } from 'lucide-react';
import { useIsMobile } from '../hooks/useIsMobile';
import type { SkipPolicy, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { formatFullDate } from '../utils/dates';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

interface SkipConfirmModalProps {
  occurrence: TaskOccurrence | null;
  task: TaskDefinition | null;
  onClose: () => void;
  onConfirmSkip: (occurrence: TaskOccurrence, policy: SkipPolicy, note?: string) => void;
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
  const titleId = React.useId();

  const [policy, setPolicy] = React.useState<SkipPolicy>('skip_cycle');
  const [skipNote, setSkipNote] = React.useState('');

  React.useEffect(() => {
    if (task) {
      setPolicy(task.skipPolicy);
    }
    if (occurrence) {
      setSkipNote(occurrence.note ?? '');
    }
  }, [task, occurrence]);

  if (!occurrence || !task) return null;

  const confirmAndClose = () => {
    const trimmed = skipNote.trim();
    onConfirmSkip(occurrence, policy, trimmed || undefined);
    onClose();
  };

  const body = (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        Mark <strong>{task.label}</strong>{' '}
        <span className="font-mono text-xs text-slate-500">({task.id})</span> on{' '}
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

      <div>
        <label
          htmlFor="skip-occurrence-note"
          className="block text-xs font-semibold text-slate-700"
        >
          Note (optional)
        </label>
        <input
          id="skip-occurrence-note"
          type="text"
          value={skipNote}
          onChange={(e) => setSkipNote(e.target.value)}
          placeholder="e.g., Skipped — traveling this week"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-xs"
        />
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
    <NativeDialog
      isOpen
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-md"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <FastForward className="h-5 w-5 text-amber-600" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-bold text-slate-900">
            Skip {task.id} and adjust the schedule
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close skip dialog"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {body}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            data-autofocus="true"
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
    </NativeDialog>
  );
};
