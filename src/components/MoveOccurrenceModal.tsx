import React from 'react';
import { AlertTriangle, ArrowRightLeft, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { validateMove } from '../engine/scheduler';
import type {
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addDays, formatFullDate } from '../utils/dates';

interface MoveOccurrenceModalProps {
  occurrence: TaskOccurrence | null;
  initialTargetDate?: string | null;
  onClose: () => void;
  tasks: TaskDefinition[];
  allOccurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  onConfirmMove: (
    occurrence: TaskOccurrence,
    targetDate: string,
    rebalanceFollowing: boolean,
  ) => void;
}

export const MoveOccurrenceModal: React.FC<MoveOccurrenceModalProps> = ({
  occurrence,
  initialTargetDate,
  onClose,
  tasks,
  allOccurrences,
  settings,
  onConfirmMove,
}) => {
  const [targetDate, setTargetDate] = React.useState('');
  const [rebalanceFollowing, setRebalanceFollowing] = React.useState(false);
  const [overrideHard, setOverrideHard] = React.useState(false);

  React.useEffect(() => {
    if (occurrence) {
      setTargetDate(initialTargetDate || occurrence.scheduledDate);
      setRebalanceFollowing(false);
      setOverrideHard(false);
    }
  }, [occurrence, initialTargetDate]);

  if (!occurrence) return null;

  const task = tasks.find((t) => t.id === occurrence.taskId);
  if (!task) return null;

  const horizonEnd = addDays(settings.horizonStartDate, settings.horizonDays - 1);
  const isSameDay = targetDate === occurrence.scheduledDate;
  const validation = validateMove(occurrence, targetDate, tasks, allOccurrences, settings);

  const canSubmit =
    Boolean(targetDate) && !isSameDay && (!validation.hardViolation || overrideHard);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Move ${task.id}`}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Move {task.id} — {task.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close move modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            Currently scheduled on{' '}
            <strong className="text-slate-900">
              {formatFullDate(occurrence.scheduledDate)}
            </strong>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Target Date (within 1-year horizon)
            </label>
            <input
              type="date"
              value={targetDate}
              min={settings.horizonStartDate}
              max={horizonEnd}
              onChange={(e) => {
                setTargetDate(e.target.value);
                setOverrideHard(false);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {!isSameDay && targetDate && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                validation.severity === 'error'
                  ? 'border-rose-300 bg-rose-50 text-rose-900'
                  : validation.severity === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                {validation.severity === 'error' ? (
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                ) : validation.severity === 'warning' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                )}
                <span>
                  {validation.severity === 'error'
                    ? 'Constraint Violation Detected'
                    : validation.severity === 'warning'
                      ? 'Soft Spacing Warning'
                      : 'Optimal Date'}
                </span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {validation.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>

              {validation.hardViolation && (
                <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-rose-200 pt-2 font-semibold text-rose-900">
                  <input
                    type="checkbox"
                    checked={overrideHard}
                    onChange={(e) => setOverrideHard(e.target.checked)}
                    className="h-4 w-4 rounded border-rose-400 text-rose-600"
                  />
                  Force override constraint rule
                </label>
              )}
            </div>
          )}

          <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-xs">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="moveMode"
                checked={!rebalanceFollowing}
                onChange={() => setRebalanceFollowing(false)}
                className="mt-0.5 text-indigo-600"
              />
              <span>
                <strong className="block text-slate-900">
                  Move this occurrence only (Pin to date)
                </strong>
                <span className="text-slate-600">
                  Keeps future occurrences where they are and locks this slot.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="moveMode"
                checked={rebalanceFollowing}
                onChange={() => setRebalanceFollowing(true)}
                className="mt-0.5 text-indigo-600"
              />
              <span>
                <strong className="block text-slate-900">
                  Move & rebalance future cadence from target date
                </strong>
                <span className="text-slate-600">
                  Pins this move and rebalances all subsequent unpinned occurrences
                  smoothly.
                </span>
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => {
                if (canSubmit) {
                  onConfirmMove(occurrence, targetDate, rebalanceFollowing);
                  onClose();
                }
              }}
              className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Confirm Move
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
