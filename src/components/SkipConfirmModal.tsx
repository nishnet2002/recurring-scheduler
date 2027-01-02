import React from 'react';
import { FastForward } from 'lucide-react';
import type { SkipPolicy, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { formatFullDate } from '../utils/dates';
import { sanitizeDisplayText } from '../utils/textSafety';
import { ResponsiveOverlay } from './ResponsiveOverlay';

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
    const trimmed = sanitizeDisplayText(skipNote, { multiline: true });
    onConfirmSkip(occurrence, policy, trimmed || undefined);
    onClose();
  };

  return (
    <ResponsiveOverlay
      isOpen
      onClose={onClose}
      title={`Skip ${task.label}`}
      mobileSubtitle={formatFullDate(occurrence.scheduledDate)}
      ariaLabel={`Skip ${task.label}`}
      closeButtonLabel="Close skip dialog"
      headerIcon={
        <FastForward
          className="h-5 w-5 shrink-0 text-[var(--rs-warning-ink)]"
          aria-hidden="true"
        />
      }
      maxWidthClass="max-w-md"
      asPage={asPage}
      mobileFooter={
        <button
          type="button"
          onClick={confirmAndClose}
          className="rs-btn-warning w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold"
        >
          Skip and adjust
        </button>
      }
      footer={
        <div className="ml-auto flex justify-end gap-2">
          <button
            type="button"
            data-autofocus="true"
            onClick={onClose}
            className="rs-btn-secondary cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmAndClose}
            className="rs-btn-warning cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Skip and adjust
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-[var(--rs-ink-secondary)]">
          Mark <strong className="text-[var(--rs-ink)]">{task.label}</strong> on{' '}
          <strong className="text-[var(--rs-ink)]">
            {formatFullDate(occurrence.scheduledDate)}
          </strong>{' '}
          as skipped and adjust upcoming tasks to keep the schedule balanced.
        </p>

        <div className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-3 text-xs">
          <label className="flex cursor-pointer items-start gap-2.5 py-2.5">
            <input
              type="radio"
              name="skipPolicyChoice"
              checked={policy === 'skip_cycle'}
              onChange={() => setPolicy('skip_cycle')}
              className="mt-0.5"
            />
            <span>
              <strong className="block text-[var(--rs-ink)]">Skip this time</strong>
              <span className="text-[var(--rs-ink-muted)]">
                Keep the next planned date and adjust nearby tasks to avoid busy days.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 py-2.5">
            <input
              type="radio"
              name="skipPolicyChoice"
              checked={policy === 'reschedule_soonest'}
              onChange={() => setPolicy('reschedule_soonest')}
              className="mt-0.5"
            />
            <span>
              <strong className="block text-[var(--rs-ink)]">
                Replace it on the next available day
              </strong>
              <span className="text-[var(--rs-ink-muted)]">
                Add a make-up task on the next available day and shift later dates.
              </span>
            </span>
          </label>
        </div>

        <div>
          <label
            htmlFor="skip-occurrence-note"
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Note (optional)
          </label>
          <input
            id="skip-occurrence-note"
            type="text"
            value={skipNote}
            onChange={(e) => setSkipNote(e.target.value)}
            placeholder="e.g., Skipped — traveling this week"
            className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-xs"
          />
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
