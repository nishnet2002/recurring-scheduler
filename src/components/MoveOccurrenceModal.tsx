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
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addDays, formatFullDate, formatShortDate, getTodayISO } from '../utils/dates';
import { findQuickRescheduleOptions } from '../utils/quickReschedule';
import { MobilePageShell } from './MobilePageShell';
import { MoveMiniCalendar } from './MoveMiniCalendar';
import { NativeDialog } from './NativeDialog';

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
  const titleId = React.useId();
  const customDateId = React.useId();

  const [targetDate, setTargetDate] = React.useState(
    () => initialTargetDate || occurrence?.scheduledDate || '',
  );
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
  const validation = validateMove(
    occurrence,
    targetDate,
    tasks,
    allOccurrences,
    settings,
    effectiveToday,
  );

  const canSubmit =
    Boolean(targetDate) && !isSameDay && (!validation.hardViolation || overrideHard);

  const confirmAndClose = () => {
    if (!canSubmit) return;
    onConfirmMove(occurrence, targetDate, rebalanceFollowing);
    onClose();
  };

  const body = (
    <div className="space-y-4">
      <div className="rounded-lg bg-[var(--rs-surface-subtle)] px-3 py-2.5 text-xs text-[var(--rs-ink-secondary)]">
        Planned for{' '}
        <strong className="text-[var(--rs-ink)]">
          {formatFullDate(occurrence.scheduledDate)}
        </strong>
      </div>

      {quickOptions.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--rs-accent-text)]" aria-hidden="true" />
            <span>Quick reschedule</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {quickOptions.map((opt) => {
              const selected = targetDate === opt.date;
              const dotColor =
                opt.severity === 'error'
                  ? 'var(--rs-danger-solid)'
                  : opt.severity === 'warning'
                    ? 'var(--rs-warning-solid)'
                    : 'var(--rs-load-light-fill)';
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setTargetDate(opt.date);
                    setOverrideHard(false);
                  }}
                  className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left sm:flex-col sm:items-start sm:gap-0.5 ${
                    selected
                      ? 'border-[var(--rs-accent)] bg-[var(--rs-accent-soft)] ring-1 ring-[var(--rs-accent)]'
                      : 'border-[var(--rs-border)] bg-[var(--rs-surface)] hover:bg-[var(--rs-surface-subtle)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink)]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: dotColor }}
                      aria-hidden="true"
                    />
                    {opt.label}
                  </span>
                  <span className="tabular-nums text-[11px] font-medium text-[var(--rs-ink-muted)]">
                    {formatShortDate(opt.date)} · {opt.dayPoints} pt
                    {opt.dayPoints === 1 ? '' : 's'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <MoveMiniCalendar
        occurrence={occurrence}
        task={task}
        selectedDate={targetDate}
        onSelectDate={(iso) => {
          setTargetDate(iso);
          setOverrideHard(false);
        }}
        tasks={tasks}
        allOccurrences={allOccurrences}
        settings={settings}
        todayIso={effectiveToday}
      />

      <div>
        <label
          htmlFor={customDateId}
          className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
        >
          Or enter a specific date
        </label>
        <input
          id={customDateId}
          type="date"
          value={targetDate}
          min={settings.horizonStartDate}
          max={horizonEnd}
          onChange={(e) => {
            setTargetDate(e.target.value);
            setOverrideHard(false);
          }}
          className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
        />
      </div>

      {!isSameDay && targetDate && (
        <div
          className={`rounded-xl border p-3 text-xs ${
            validation.severity === 'error'
              ? 'border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)]'
              : validation.severity === 'warning'
                ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
                : 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            {validation.severity === 'error' ? (
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : validation.severity === 'warning' ? (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {validation.isPastDate
                ? validation.reasons.length > 1
                  ? 'Past date & schedule conflict'
                  : 'Moving to a past date'
                : validation.severity === 'error'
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
            <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-[var(--rs-danger-border)] pt-2 font-semibold">
              <input
                type="checkbox"
                checked={overrideHard}
                onChange={(e) => setOverrideHard(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--rs-danger-border)]"
              />
              {validation.isPastDate ? 'Move to this past date anyway' : 'Move it here anyway'}
            </label>
          )}
        </div>
      )}

      <div className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] px-3 text-xs">
        <label className="flex cursor-pointer items-start gap-2.5 py-2.5">
          <input
            type="radio"
            name="moveMode"
            checked={!rebalanceFollowing}
            onChange={() => setRebalanceFollowing(false)}
            className="mt-0.5"
          />
          <span>
            <strong className="block text-[var(--rs-ink)]">Move just this task</strong>
            <span className="text-[var(--rs-ink-muted)]">
              Leave later tasks on their current dates.
            </span>
          </span>
        </label>

        <label className="flex cursor-pointer items-start gap-2.5 py-2.5">
          <input
            type="radio"
            name="moveMode"
            checked={rebalanceFollowing}
            onChange={() => setRebalanceFollowing(true)}
            className="mt-0.5"
          />
          <span>
            <strong className="block text-[var(--rs-ink)]">
              Move this and adjust later tasks
            </strong>
            <span className="text-[var(--rs-ink-muted)]">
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
        title="Move Task"
        subtitle={task.label}
        ariaLabel={`Move ${task.label}`}
        onBack={onClose}
        footer={
          <button
            type="button"
            disabled={!canSubmit}
            onClick={confirmAndClose}
            className="rs-btn-primary w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            Confirm Move
          </button>
        }
      >
        <div className="rs-panel rounded-xl p-4">{body}</div>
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
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <ArrowRightLeft className="h-5 w-5 shrink-0 text-[var(--rs-accent-text)]" aria-hidden="true" />
          <h1 id={titleId} className="truncate text-base font-semibold text-[var(--rs-ink)]">
            Move {task.label}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rs-btn-ghost cursor-pointer rounded-lg p-1.5"
          aria-label="Close move modal"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {body}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rs-btn-secondary cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={confirmAndClose}
            className="rs-btn-primary cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            Confirm Move
          </button>
        </div>
      </div>
    </NativeDialog>
  );
};
