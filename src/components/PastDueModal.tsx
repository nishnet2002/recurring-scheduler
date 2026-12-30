import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FastForward,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { formatCadenceLabel } from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { formatFullDate } from '../utils/dates';
import type { TaskAttention } from '../utils/taskAttention';
import { CategoryBadge, CategoryCircle } from './CategoryBadge';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';
import { SwipeActionRow } from './SwipeActionRow';

interface PastDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  overdueOccurrences: TaskOccurrence[];
  atRiskTasks: Array<{ task: TaskDefinition; attention: TaskAttention }>;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  todayIso: string;
  onMarkDone: (occurrence: TaskOccurrence) => void;
  onBulkMarkDone?: (occurrences: TaskOccurrence[]) => void;
  onBulkSkipAll?: (occurrences: TaskOccurrence[]) => void;
  onMoveToDate: (occurrence: TaskOccurrence, suggestedDate: string) => void;
  onRequestSkip: (occurrence: TaskOccurrence) => void;
  asPage?: boolean;
}

export const PastDueModal: React.FC<PastDueModalProps> = ({
  isOpen,
  onClose,
  overdueOccurrences,
  atRiskTasks,
  tasks,
  classes,
  todayIso,
  onMarkDone,
  onBulkMarkDone,
  onBulkSkipAll,
  onMoveToDate,
  onRequestSkip,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set());

  React.useEffect(() => {
    if (!isOpen) {
      setSelectedIds(new Set());
      return;
    }
    const valid = new Set(overdueOccurrences.map((o) => o.occurrenceId));
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
      }
      return next;
    });
  }, [isOpen, overdueOccurrences]);

  if (!isOpen) return null;

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.classCode, c]));
  const allSelected =
    overdueOccurrences.length > 0 && selectedIds.size === overdueOccurrences.length;
  const selectedOccurrences = overdueOccurrences.filter((o) =>
    selectedIds.has(o.occurrenceId),
  );

  const toggleSelect = (occurrenceId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(occurrenceId)) next.delete(occurrenceId);
      else next.add(occurrenceId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(overdueOccurrences.map((o) => o.occurrenceId)));
    }
  };

  const body = (
    <div className="space-y-5">
      {/* At-Risk / 3+ Consecutive Misses Section */}
      {atRiskTasks.length > 0 && (
        <section aria-label="Tasks missed 3 or more times in a row" className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-warning-ink)]">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Overlooked 3+ times in a row ({atRiskTasks.length})</span>
          </div>
          <ul className="divide-y divide-[var(--rs-warning-border)] rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)]">
            {atRiskTasks.map(({ task, attention }) => {
              const cls = classMap.get(task.classCode);
              return (
                <li
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <CategoryCircle
                      classMeta={cls}
                      classCode={task.classCode}
                      size="sm"
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-base font-semibold text-[var(--rs-ink)]">
                          {task.label}
                        </span>
                        <CategoryBadge
                          classMeta={cls}
                          classCode={task.classCode}
                          size="xs"
                          hideDot
                        />
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--rs-ink-secondary)]">
                        {formatCadenceLabel(task.cadenceType, task.intervalDays)} ·{' '}
                        {attention.lastCompletedDate
                          ? `Last done ${formatFullDate(attention.lastCompletedDate)}`
                          : 'Not completed yet'}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--rs-danger-ink)]">
                    {attention.consecutiveMisses}× missed in a row
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Past-Due Pending Occurrences */}
      <section aria-label="Past-due pending tasks" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
              Past-due pending tasks ({overdueOccurrences.length})
            </h3>
            {isPageMode && overdueOccurrences.length > 0 && (
              <span className="text-[11px] font-medium text-[var(--rs-ink-muted)] sm:hidden">
                Swipe → done · ← move/skip
              </span>
            )}
          </div>
          {overdueOccurrences.length > 0 && (onBulkMarkDone || onBulkSkipAll) && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink-secondary)]">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-[var(--rs-border-strong)]"
              />
              Select all
            </label>
          )}
        </div>

        {overdueOccurrences.length > 0 && (onBulkMarkDone || onBulkSkipAll) && (
          <div className="rs-panel-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl p-2.5">
            {onBulkMarkDone && (
              <button
                type="button"
                disabled={selectedOccurrences.length === 0}
                onClick={() => {
                  onBulkMarkDone(selectedOccurrences);
                  setSelectedIds(new Set());
                }}
                className="rs-btn-done inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mark selected done ({selectedOccurrences.length})
              </button>
            )}
            {onBulkSkipAll && (
              <button
                type="button"
                onClick={() => {
                  onBulkSkipAll(overdueOccurrences);
                  setSelectedIds(new Set());
                  onClose();
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
              >
                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                Skip all &amp; rebalance
              </button>
            )}
          </div>
        )}

        {overdueOccurrences.length === 0 ? (
          <div className="rounded-xl border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] p-4 text-center text-xs font-medium text-[var(--rs-success-ink)]">
            All past-due tasks are caught up.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--rs-border)] overflow-hidden rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
            {overdueOccurrences.map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const cls = classMap.get(task.classCode);
              const checked = selectedIds.has(occ.occurrenceId);

              return (
                <li key={occ.occurrenceId}>
                  <SwipeActionRow
                    enabled={isPageMode}
                    leadingAction={{
                      label: 'Done',
                      tone: 'success',
                      icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />,
                      onCommit: () => onMarkDone(occ),
                      dismissOnCommit: true,
                    }}
                    trailingActions={[
                      {
                        id: 'move',
                        label: 'Move',
                        ariaLabel: `Move ${task.label}`,
                        icon: <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />,
                        tone: 'accent',
                        onClick: () => {
                          if (!isPageMode) onClose();
                          onMoveToDate(occ, todayIso);
                        },
                      },
                      {
                        id: 'skip',
                        label: 'Skip',
                        ariaLabel: `Skip ${task.label}`,
                        icon: <FastForward className="h-4 w-4" aria-hidden="true" />,
                        tone: 'warning',
                        onClick: () => {
                          if (!isPageMode) onClose();
                          onRequestSkip(occ);
                        },
                      },
                    ]}
                  >
                    {({ isTrailingOpen, toggleTrailing, swipeEnabled }) => (
                      <div className="flex flex-col gap-2.5 bg-[var(--rs-surface)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                          {onBulkMarkDone && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${task.label} on ${occ.scheduledDate}`}
                              checked={checked}
                              onChange={() => toggleSelect(occ.occurrenceId)}
                              className="mt-1.5 h-4 w-4 shrink-0 cursor-pointer rounded border-[var(--rs-border-strong)]"
                            />
                          )}
                          <CategoryCircle
                            classMeta={cls}
                            classCode={task.classCode}
                            size="sm"
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-base font-semibold text-[var(--rs-ink)]">
                                {task.label}
                              </span>
                              <CategoryBadge
                                classMeta={cls}
                                classCode={task.classCode}
                                size="xs"
                                hideDot
                              />
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--rs-danger-ink)]">
                              Planned for {formatFullDate(occ.scheduledDate)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onMarkDone(occ)}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Done
                          </button>
                          {swipeEnabled ? (
                            <button
                              type="button"
                              onClick={toggleTrailing}
                              aria-label={`More actions for ${task.label}`}
                              aria-expanded={isTrailingOpen}
                              className="rs-btn-secondary inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg px-2 py-1.5"
                            >
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isPageMode) onClose();
                                  onMoveToDate(occ, todayIso);
                                }}
                                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                Move
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isPageMode) onClose();
                                  onRequestSkip(occ);
                                }}
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                              >
                                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                                Skip
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </SwipeActionRow>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="Catch-Up"
        subtitle={`${overdueOccurrences.length} past due`}
        ariaLabel="Past-due tasks and missed streaks"
        onBack={onClose}
      >
        {body}
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-xl"
    >
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-[var(--rs-danger-ink)]" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-semibold text-[var(--rs-ink)]">
            Catch-Up &amp; Missed Streaks
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rs-btn-ghost cursor-pointer rounded-lg p-1.5"
          aria-label="Close catch-up dialog"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">{body}</div>
    </NativeDialog>
  );
};
