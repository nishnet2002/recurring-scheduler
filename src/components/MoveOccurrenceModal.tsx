import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { validateMove } from '../engine/scheduler';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addDays, formatFullDate, formatShortDate, getTodayISO } from '../utils/dates';
import { findQuickRescheduleOptions } from '../utils/quickReschedule';
import { MobilePageShell } from './MobilePageShell';

interface MoveOccurrenceModalProps {
  occurrence: TaskOccurrence | null;
  initialTargetDate?: string | null;
  onClose: () => void;
  tasks: TaskDefinition[];
  allOccurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  todayIso?: string;
  onConfirmMove: (
    occurrence: TaskOccurrence,
    targetDate: string,
    rebalanceFollowing: boolean,
  ) => void;
  asPage?: boolean;
}

export const MoveOccurrenceModal: React.FC<MoveOccurrenceModalProps> = ({
  occurrence,
  initialTargetDate,
  onClose,
  tasks,
  allOccurrences,
  settings,
  todayIso,
  onConfirmMove,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  useBodyScrollLock(Boolean(occurrence) && !isPageMode);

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

  const effectiveToday = todayIso ?? getTodayISO();
  const quickOptions = React.useMemo(
    () =>
      occurrence
        ? findQuickRescheduleOptions(
            occurrence,
            tasks,
            allOccurrences,
            settings,
            effectiveToday,
          )
        : [],
    [occurrence, tasks, allOccurrences, settings, effectiveToday],
  );

  if (!occurrence) return null;

  const task = tasks.find((t) => t.id === occurrence.taskId);
  if (!task) return null;

  const horizonEnd = addDays(settings.horizonStartDate, settings.horizonDays - 1);
  const isSameDay = targetDate === occurrence.scheduledDate;
  const validation = validateMove(occurrence, targetDate, tasks, allOccurrences, settings);

  const canSubmit =
    Boolean(targetDate) && !isSameDay && (!validation.hardViolation || overrideHard);

  const confirmAndClose = () => {
    if (!canSubmit) return;
    onConfirmMove(occurrence, targetDate, rebalanceFollowing);
    onClose();
  };

  const body = (
    <div className="space-y-4">
      <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
        Planned for{' '}
        <strong className="text-slate-900">
          {formatFullDate(occurrence.scheduledDate)}
        </strong>
      </div>

      {quickOptions.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            <span>Quick reschedule</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {quickOptions.map((opt) => {
              const selected = targetDate === opt.date;
              const dotColor =
                opt.severity === 'error'
                  ? 'bg-rose-500'
                  : opt.severity === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setTargetDate(opt.date);
                    setOverrideHard(false);
                  }}
                  className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors sm:flex-col sm:items-start sm:gap-0.5 ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/80 ring-1 ring-indigo-600'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} aria-hidden="true" />
                    {opt.label}
                  </span>
                  <span className="tabular-nums text-[11px] font-medium text-slate-600">
                    {formatShortDate(opt.date)} · {opt.dayPoints} pt
                    {opt.dayPoints === 1 ? '' : 's'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700">
          Pick a specific date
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
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-sm"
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
                ? 'Schedule conflict'
                : validation.severity === 'warning'
                  ? 'Dates may be close together'
                  : 'Good spacing'}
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
              Move it here anyway
            </label>
          )}
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
        <label className="flex cursor-pointer items-start gap-2.5 py-1">
          <input
            type="radio"
            name="moveMode"
            checked={!rebalanceFollowing}
            onChange={() => setRebalanceFollowing(false)}
            className="mt-0.5 text-indigo-600"
          />
          <span>
            <strong className="block text-slate-900">
              Move just this task
            </strong>
            <span className="text-slate-600">
              Leave later tasks on their current dates.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 py-1">
          <input
            type="radio"
            name="moveMode"
            checked={rebalanceFollowing}
            onChange={() => setRebalanceFollowing(true)}
            className="mt-0.5 text-indigo-600"
          />
          <span>
            <strong className="block text-slate-900">
              Move this and adjust later tasks
            </strong>
            <span className="text-slate-600">
              Shift later tasks to keep the schedule balanced.
            </span>
          </span>
        </label>
      </div>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title={`Move ${task.id}`}
        subtitle={task.label}
        ariaLabel={`Move ${task.id}`}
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
              disabled={!canSubmit}
              onClick={confirmAndClose}
              className="flex-1 cursor-pointer rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white active:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Confirm Move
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
      aria-label={`Move ${task.id}`}
    >
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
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

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {body}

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
              onClick={confirmAndClose}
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
