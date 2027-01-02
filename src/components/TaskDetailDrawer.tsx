import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FastForward,
  History,
  ListChecks,
  Lock,
  LockOpen,
  Pencil,
  RotateCcw,
  StickyNote,
  X,
} from 'lucide-react';
import { formatCadenceLabel } from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { diffDays, formatFullDate, formatShortDate } from '../utils/dates';
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  generateSingleEventIcs,
} from '../utils/icsExport';
import type { TaskAttention } from '../utils/taskAttention';
import { getTaskHistory } from '../utils/taskHistory';
import { safeFilenamePart, sanitizeDisplayText } from '../utils/textSafety';
import { formatAllowedWeekdaysSummary } from '../utils/weekdayRules';
import { CategoryBadge, CategoryCircle } from './CategoryBadge';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';
import { TaskEditForm } from './TaskEditForm';

interface TaskDetailDrawerProps {
  task: TaskDefinition | null;
  focusedOccurrence?: TaskOccurrence | null;
  tasks?: TaskDefinition[];
  classes?: ClassMetadata[];
  classMeta?: ClassMetadata;
  occurrences: TaskOccurrence[];
  todayIso: string;
  attention?: TaskAttention;
  onClose: () => void;
  onToggleComplete: (occurrence: TaskOccurrence) => void;
  onToggleChecklistItem?: (occurrence: TaskOccurrence, itemId: string) => void;
  onOpenMoveModal: (occurrence: TaskOccurrence) => void;
  onRequestSkip?: (occurrence: TaskOccurrence) => void;
  onTogglePin?: (occurrence: TaskOccurrence) => void;
  onUpdateOccurrenceNote?: (occurrence: TaskOccurrence, note: string) => void;
  onSaveTask?: (updated: TaskDefinition, rebalanceFuture: boolean) => void;
  onDeleteTask?: (taskId: string) => void;
  onCreateCategory?: (input: {
    name: string;
    colorHex?: string;
    description?: string;
  }) => Promise<ClassMetadata | null>;
  asPage?: boolean;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  task,
  focusedOccurrence,
  tasks,
  classes,
  classMeta,
  occurrences,
  todayIso,
  attention,
  onClose,
  onToggleComplete,
  onToggleChecklistItem,
  onOpenMoveModal,
  onRequestSkip,
  onTogglePin,
  onUpdateOccurrenceNote,
  onSaveTask,
  onDeleteTask,
  onCreateCategory,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  const history = React.useMemo(
    () => (task ? getTaskHistory(task.id, occurrences, todayIso) : null),
    [task, occurrences, todayIso],
  );

  const [historyTab, setHistoryTab] = React.useState<'completed' | 'skipped' | 'upcoming'>(
    () => (history && history.totalCompleted === 0 ? 'upcoming' : 'completed'),
  );
  const [isEditing, setIsEditing] = React.useState(false);
  const [isEditDirty, setIsEditDirty] = React.useState(false);
  const [confirmDiscardEdit, setConfirmDiscardEdit] = React.useState(false);
  const [editingNoteOccId, setEditingNoteOccId] = React.useState<string | null>(null);
  const [noteDraft, setNoteDraft] = React.useState('');
  const desktopScrollRef = React.useRef<HTMLDivElement | null>(null);
  const calendarMenuRef = React.useRef<HTMLDetailsElement | null>(null);
  const tabsIdPrefix = React.useId();
  const initialCompletedCountRef = React.useRef(history?.totalCompleted ?? 0);
  initialCompletedCountRef.current = history?.totalCompleted ?? 0;

  React.useEffect(() => {
    setHistoryTab(initialCompletedCountRef.current === 0 ? 'upcoming' : 'completed');
    setIsEditing(false);
    setIsEditDirty(false);
    setConfirmDiscardEdit(false);
    setEditingNoteOccId(null);
    setNoteDraft('');
  }, [task?.id]);

  const requestExitEdit = (thenClose = false) => {
    if (isEditDirty) {
      setConfirmDiscardEdit(true);
      return;
    }
    setIsEditing(false);
    setIsEditDirty(false);
    setConfirmDiscardEdit(false);
    if (thenClose) onClose();
  };

  React.useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const detailsEl = calendarMenuRef.current;
      if (detailsEl?.open && !detailsEl.contains(event.target as Node)) {
        detailsEl.open = false;
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && calendarMenuRef.current?.open) {
        event.preventDefault();
        event.stopPropagation();
        calendarMenuRef.current.open = false;
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, []);

  const switchHistoryTab = (tab: 'completed' | 'skipped' | 'upcoming') => {
    setHistoryTab(tab);
    if (isPageMode) {
      if (typeof window !== 'undefined' && window.scrollY > 220) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } else if (desktopScrollRef.current) {
      desktopScrollRef.current.scrollTop = 0;
    }
  };

  if (!task || !history) return null;

  const nextOcc = history.nextScheduledOccurrence;
  const checklistOcc =
    focusedOccurrence && focusedOccurrence.status !== 'skipped'
      ? focusedOccurrence
      : nextOcc;
  const daysUntilNext = nextOcc ? diffDays(todayIso, nextOcc.scheduledDate) : null;
  const daysSinceLast = history.lastCompletedDate
    ? diffDays(history.lastCompletedDate, todayIso)
    : null;

  const formatCompletedTimestamp = (iso?: string) => {
    if (!iso) return null;
    return iso.slice(0, 10);
  };

  const renderOccurrenceNoteBlock = (occ: TaskOccurrence) => {
    const isNoteEditing = editingNoteOccId === occ.occurrenceId;
    if (isNoteEditing && onUpdateOccurrenceNote) {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateOccurrenceNote(occ, sanitizeDisplayText(noteDraft, { multiline: true }));
            setEditingNoteOccId(null);
            setNoteDraft('');
          }}
          className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--rs-border)] pt-2"
        >
          <input
            type="text"
            aria-label={`Note for ${task.label} on ${occ.scheduledDate}`}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="e.g., Changed filter MERV-13"
            className="rs-input min-w-[160px] flex-1 rounded-md px-2.5 py-1.5 text-base sm:py-1 sm:text-xs"
          />
          <button
            type="submit"
            className="rs-btn-primary min-h-8 cursor-pointer rounded-md px-2.5 py-1 text-[0.6875rem] font-semibold"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingNoteOccId(null);
              setNoteDraft('');
            }}
            className="rs-btn-secondary min-h-8 cursor-pointer rounded-md px-2 py-1 text-[0.6875rem] font-semibold"
          >
            Cancel
          </button>
        </form>
      );
    }

    if (!occ.note && !onUpdateOccurrenceNote) return null;

    return (
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[0.6875rem]">
        {occ.note ? (
          <p className="inline-flex items-center gap-1 text-[var(--rs-ink-secondary)]">
            <StickyNote
              className="h-3 w-3 shrink-0 text-[var(--rs-accent-text)]"
              aria-hidden="true"
            />
            <span>{occ.note}</span>
          </p>
        ) : (
          <span />
        )}
        {onUpdateOccurrenceNote && (
          <button
            type="button"
            onClick={() => {
              setEditingNoteOccId(occ.occurrenceId);
              setNoteDraft(occ.note ?? '');
            }}
            className="inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded-md px-2 py-1 font-semibold text-[var(--rs-accent-text)] hover:bg-[var(--rs-accent-soft)] hover:underline"
          >
            {occ.note ? 'Edit note' : '+ Add note'}
          </button>
        )}
      </div>
    );
  };

  const renderCalendarMenu = (occ: TaskOccurrence) => (
    <details ref={calendarMenuRef} className="relative">
      <summary className="rs-btn-secondary inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold [&::-webkit-details-marker]:hidden">
        <CalendarPlus
          className="h-3.5 w-3.5 text-[var(--rs-accent-text)]"
          aria-hidden="true"
        />
        Add to calendar
        <ChevronDown
          className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]"
          aria-hidden="true"
        />
      </summary>
      <div
        className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-1 sm:left-0 sm:right-auto"
        style={{ boxShadow: 'var(--rs-shadow-lg)' }}
      >
        <a
          href={buildGoogleCalendarUrl(occ, task, classMeta)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            if (calendarMenuRef.current) calendarMenuRef.current.open = false;
          }}
          className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-ink)] hover:bg-[var(--rs-surface-subtle)]"
        >
          <ExternalLink
            className="h-3.5 w-3.5 text-[var(--rs-accent-text)]"
            aria-hidden="true"
          />
          Google Calendar
        </a>
        <button
          type="button"
          onClick={() => {
            downloadIcsFile(
              generateSingleEventIcs(occ, task, classMeta),
              `${safeFilenamePart(task.id, 'task')}-${occ.scheduledDate}.ics`,
            );
            if (calendarMenuRef.current) calendarMenuRef.current.open = false;
          }}
          className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--rs-ink)] hover:bg-[var(--rs-surface-subtle)]"
        >
          <CalendarPlus
            className="h-3.5 w-3.5 text-[var(--rs-accent-text)]"
            aria-hidden="true"
          />
          Download .ics
        </button>
      </div>
    </details>
  );

  const metaSection = (
    <div className="space-y-2.5">
      <div className="flex items-start gap-3">
        <CategoryCircle
          classMeta={classMeta}
          classCode={task.classCode}
          size="md"
          status={focusedOccurrence?.status}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="text-lg font-semibold leading-snug tracking-tight text-[var(--rs-ink)]">
            {task.label}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <CategoryBadge classMeta={classMeta} classCode={task.classCode} full hideDot />
            {task.recurrenceMode === 'floating' && (
              <span className="rounded-full border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-info-ink)]">
                Floating
              </span>
            )}
            {!task.isActive && (
              <span className="rounded-full border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-warning-ink)]">
                Paused
              </span>
            )}
            {attention?.isAtRisk && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-danger-ink)]">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {attention.consecutiveMisses}× missed
              </span>
            )}
          </div>
        </div>
      </div>
      <p className="text-xs text-[var(--rs-ink-secondary)]">
        {formatCadenceLabel(
          task.cadenceType,
          task.intervalDays,
          task.nthWeekdayRule,
          task.recurrenceMode,
        )}{' '}
        · {task.effortWeight} {task.effortWeight === 1 ? 'point' : 'points'}
        {task.allowedWeekdays &&
          task.allowedWeekdays.length > 0 &&
          task.allowedWeekdays.length < 7 && (
            <> · {formatAllowedWeekdaysSummary(task.allowedWeekdays)}</>
          )}
      </p>
      {task.notes && (
        <p className="rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2 text-xs text-[var(--rs-ink-secondary)]">
          {task.notes}
        </p>
      )}
      {checklistOcc && task.checklist && task.checklist.length > 0 && (
        <div className="pt-1.5">
          <div className="mb-1 flex items-center justify-between text-[0.6875rem] font-semibold text-[var(--rs-ink-secondary)]">
            <span className="inline-flex items-center gap-1">
              <ListChecks className="h-3.5 w-3.5 text-[var(--rs-accent-text)]" aria-hidden="true" />
              Checklist for {formatShortDate(checklistOcc.scheduledDate)}
            </span>
            <span className="tabular-nums text-[var(--rs-ink-muted)]">
              {(checklistOcc.completedChecklistIds ?? []).filter((id) =>
                task.checklist!.some((c) => c.id === id),
              ).length}
              /{task.checklist.length} steps
            </span>
          </div>
          <ul className="divide-y divide-[var(--rs-border)] border-y border-[var(--rs-border)]">
            {task.checklist.map((step) => {
              const checked = (checklistOcc.completedChecklistIds ?? []).includes(step.id);
              return (
                <li key={step.id}>
                  <label className="flex min-h-9 cursor-pointer select-none touch-manipulation items-center gap-2 py-1.5 text-xs text-[var(--rs-ink)] hover:bg-[var(--rs-surface-subtle)]">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!onToggleChecklistItem}
                      onChange={() => onToggleChecklistItem?.(checklistOcc, step.id)}
                      className="h-4 w-4 shrink-0 rounded border-[var(--rs-border-strong)]"
                    />
                    <span
                      className={
                        checked ? 'text-[var(--rs-ink-muted)] line-through' : ''
                      }
                    >
                      {step.text}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );

  // Flattened hairline-divided 3-column summary strip (zero nested card boxes)
  const summaryCards = (
    <div className="grid grid-cols-2 divide-y divide-[var(--rs-border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <div className="col-span-2 pb-2.5 sm:col-span-1 sm:pr-4 sm:pb-0">
        <div className="flex items-center gap-1 text-[0.6875rem] font-semibold text-[var(--rs-accent-text)]">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Next Scheduled
        </div>
        {nextOcc ? (
          <>
            <p className="mt-1 text-sm font-semibold text-[var(--rs-ink)]">
              {formatShortDate(nextOcc.scheduledDate)}
            </p>
            <p className="text-[0.6875rem] text-[var(--rs-ink-muted)]">
              {daysUntilNext === 0
                ? 'Today'
                : daysUntilNext === 1
                  ? 'Tomorrow'
                  : `In ${daysUntilNext} days`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs font-medium text-[var(--rs-ink-muted)]">
            None scheduled
          </p>
        )}
      </div>

      <div className="pt-2.5 pr-3 sm:px-4 sm:pt-0 sm:pr-4">
        <div className="flex items-center gap-1 text-[0.6875rem] font-semibold text-[var(--rs-success-ink)]">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Last Done
        </div>
        {history.lastCompletedDate ? (
          <>
            <p className="mt-1 text-sm font-semibold text-[var(--rs-ink)]">
              {formatShortDate(history.lastCompletedDate)}
            </p>
            <p className="text-[0.6875rem] text-[var(--rs-ink-muted)]">
              {daysSinceLast === 0
                ? 'Today'
                : daysSinceLast === 1
                  ? 'Yesterday'
                  : `${daysSinceLast}d ago`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs font-medium text-[var(--rs-ink-muted)]">Never yet</p>
        )}
      </div>

      <div className="border-l border-[var(--rs-border)] pt-2.5 pl-3 sm:border-l-0 sm:pl-4 sm:pt-0">
        <div className="flex items-center gap-1 text-[0.6875rem] font-semibold text-[var(--rs-ink-muted)]">
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          Totals
        </div>
        <p className="tabular-nums mt-1 text-sm font-semibold text-[var(--rs-ink)]">
          {history.totalCompleted} done
        </p>
        <p className="tabular-nums text-[0.6875rem] text-[var(--rs-ink-muted)]">
          {history.totalSkipped} skipped · {history.totalOverdue} due
        </p>
      </div>
    </div>
  );

  const selectedDateSection = (() => {
    if (!focusedOccurrence) return null;
    const isCompleted = focusedOccurrence.status === 'completed';
    const isSkipped = focusedOccurrence.status === 'skipped';
    const isFuture = focusedOccurrence.scheduledDate > todayIso;
    const isOverdue = focusedOccurrence.status === 'pending' && focusedOccurrence.scheduledDate < todayIso;
    const dayDiff = diffDays(todayIso, focusedOccurrence.scheduledDate);

    const statusBadge = isCompleted ? (
      <span className="rounded-full border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-success-ink)]">
        Completed
      </span>
    ) : isSkipped ? (
      <span className="rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-ink-muted)]">
        Skipped
      </span>
    ) : isOverdue ? (
      <span className="rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-danger-ink)]">
        Overdue
      </span>
    ) : dayDiff === 0 ? (
      <span className="rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-accent-soft-ink)]">
        Today
      </span>
    ) : dayDiff === 1 ? (
      <span className="rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-ink-secondary)]">
        Tomorrow
      </span>
    ) : (
      <span className="tabular-nums rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-ink-secondary)]">
        In {dayDiff}d
      </span>
    );

    return (
      <section aria-label="Selected date actions" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[var(--rs-ink-secondary)]">
            Scheduled for{' '}
            <strong className="font-semibold text-[var(--rs-ink)]">
              {formatFullDate(focusedOccurrence.scheduledDate)}
            </strong>
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {statusBadge}
            {focusedOccurrence.isPinned && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-warning-ink)]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Pinned
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCompleted ? (
            <button
              type="button"
              onClick={() => onToggleComplete(focusedOccurrence)}
              className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </button>
          ) : isSkipped ? (
            <span className="text-xs font-medium text-[var(--rs-ink-muted)]">
              Skipped on this date
            </span>
          ) : isFuture ? (
            <>
              <button
                type="button"
                onClick={() => onOpenMoveModal(focusedOccurrence)}
                className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Move
              </button>
              {onTogglePin && (
                <button
                  type="button"
                  onClick={() => onTogglePin(focusedOccurrence)}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    focusedOccurrence.isPinned
                      ? 'border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]'
                      : 'rs-btn-secondary'
                  }`}
                >
                  {focusedOccurrence.isPinned ? (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {focusedOccurrence.isPinned ? 'Unpin' : 'Pin'}
                </button>
              )}
              {onRequestSkip && (
                <button
                  type="button"
                  onClick={() => onRequestSkip(focusedOccurrence)}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                >
                  <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                  Skip
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleComplete(focusedOccurrence)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mark Done
              </button>
              {renderCalendarMenu(focusedOccurrence)}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onToggleComplete(focusedOccurrence)}
                className="rs-btn-done inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mark Done
              </button>
              <button
                type="button"
                onClick={() => onOpenMoveModal(focusedOccurrence)}
                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Move
              </button>
              {onRequestSkip && (
                <button
                  type="button"
                  onClick={() => onRequestSkip(focusedOccurrence)}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                >
                  <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                  Skip
                </button>
              )}
              {focusedOccurrence.scheduledDate === todayIso && onTogglePin && (
                <button
                  type="button"
                  onClick={() => onTogglePin(focusedOccurrence)}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    focusedOccurrence.isPinned
                      ? 'border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]'
                      : 'rs-btn-secondary'
                  }`}
                >
                  {focusedOccurrence.isPinned ? (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {focusedOccurrence.isPinned ? 'Unpin' : 'Pin'}
                </button>
              )}
              {renderCalendarMenu(focusedOccurrence)}
            </>
          )}
        </div>

        {renderOccurrenceNoteBlock(focusedOccurrence)}
      </section>
    );
  })();

  const quickActions = !focusedOccurrence && nextOcc ? (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onToggleComplete(nextOcc)}
        className="rs-btn-done inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Mark next done ({formatShortDate(nextOcc.scheduledDate)})
      </button>
      <button
        type="button"
        onClick={() => onOpenMoveModal(nextOcc)}
        className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
      >
        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Move
      </button>
      {onRequestSkip && (
        <button
          type="button"
          onClick={() => onRequestSkip(nextOcc)}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
        >
          <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
          Skip
        </button>
      )}
      {renderCalendarMenu(nextOcc)}
    </div>
  ) : null;

  const historyTabOrder = ['completed', 'skipped', 'upcoming'] as const;
  const handleHistoryTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % historyTabOrder.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + historyTabOrder.length) % historyTabOrder.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = historyTabOrder.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const nextTab = historyTabOrder[nextIdx];
      switchHistoryTab(nextTab);
      document.getElementById(`${tabsIdPrefix}-tab-${nextTab}`)?.focus();
    }
  };

  const tabsBar = (
    <div
      role="tablist"
      aria-label="Task occurrence history"
      className="flex gap-4 border-b border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 pt-2 sm:px-5"
    >
      {(
        [
          {
            id: 'completed' as const,
            label: `Completed (${history.totalCompleted})`,
            activeClass: 'text-[var(--rs-success-ink)]',
          },
          {
            id: 'skipped' as const,
            label: `Skipped (${history.totalSkipped})`,
            activeClass: 'text-[var(--rs-warning-ink)]',
          },
          {
            id: 'upcoming' as const,
            label: `Upcoming (${history.upcomingOccurrences.length})`,
            activeClass: 'text-[var(--rs-accent-text)]',
          },
        ] as const
      ).map((tab, idx) => {
        const selected = historyTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`${tabsIdPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${tabsIdPrefix}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => switchHistoryTab(tab.id)}
            onKeyDown={(e) => handleHistoryTabKeyDown(e, idx)}
            className={`min-h-10 cursor-pointer pb-2.5 text-xs font-semibold transition-colors ${
              selected
                ? tab.activeClass
                : 'text-[var(--rs-ink-muted)] hover:text-[var(--rs-ink)]'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const listContent = (
    <>
      {history.overdueOccurrences.length > 0 && historyTab !== 'upcoming' && (
        <div className="mb-4 rounded-xl border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] p-3">
          <div className="mb-2 text-xs font-semibold text-[var(--rs-danger-ink)]">
            Past-due pending ({history.overdueOccurrences.length})
          </div>
          <ul className="divide-y divide-[var(--rs-danger-border)]">
            {history.overdueOccurrences.map((occ) => (
              <li
                key={occ.occurrenceId}
                className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0 text-xs"
              >
                <span className="font-medium text-[var(--rs-ink)]">
                  {formatFullDate(occ.scheduledDate)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleComplete(occ)}
                    className="min-h-8 cursor-pointer rounded border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2.5 py-1 font-semibold text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMoveModal(occ)}
                    className="rs-btn-secondary min-h-8 cursor-pointer rounded px-2.5 py-1 font-semibold"
                  >
                    Move
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {historyTab === 'completed' &&
        (history.completedOccurrences.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface)] p-6 text-center text-xs text-[var(--rs-ink-muted)]">
            No completed dates logged yet for {task.label}.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
            {history.completedOccurrences.map((occ) => {
              const completedDay = formatCompletedTimestamp(occ.completedAt);
              return (
                <li key={occ.occurrenceId} className="px-3.5 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[var(--rs-success-ink)]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold text-[var(--rs-ink)]">
                          {formatFullDate(occ.scheduledDate)}
                        </p>
                        {completedDay && completedDay !== occ.scheduledDate && (
                          <p className="text-[0.6875rem] text-[var(--rs-ink-muted)]">
                            Marked done on {formatShortDate(completedDay)}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleComplete(occ)}
                      className="rs-btn-ghost inline-flex min-h-8 cursor-pointer items-center gap-1 rounded px-2 py-1 text-[0.6875rem] font-semibold"
                      title="Undo completion"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Undo
                    </button>
                  </div>
                  {renderOccurrenceNoteBlock(occ)}
                </li>
              );
            })}
          </ul>
        ))}

      {historyTab === 'skipped' &&
        (history.skippedOccurrences.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface)] p-6 text-center text-xs text-[var(--rs-ink-muted)]">
            No skipped dates logged for {task.label}.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
            {history.skippedOccurrences.map((occ) => (
              <li key={occ.occurrenceId} className="px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <FastForward
                    className="h-4 w-4 shrink-0 text-[var(--rs-warning-ink)]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-[var(--rs-ink)]">
                      {formatFullDate(occ.scheduledDate)}
                    </p>
                    <p className="text-[0.6875rem] text-[var(--rs-ink-muted)]">Skipped</p>
                  </div>
                </div>
                {renderOccurrenceNoteBlock(occ)}
              </li>
            ))}
          </ul>
        ))}

      {historyTab === 'upcoming' &&
        (history.upcomingOccurrences.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface)] p-6 text-center text-xs text-[var(--rs-ink-muted)]">
            No upcoming occurrences scheduled for {task.label}.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
            {history.upcomingOccurrences.slice(0, 20).map((occ, idx) => (
              <li key={occ.occurrenceId} className="px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[var(--rs-ink)]">
                      {formatFullDate(occ.scheduledDate)}
                      {idx === 0 && (
                        <span className="ml-2 rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-accent-soft-ink)]">
                          Next
                        </span>
                      )}
                    </p>
                    <p className="text-[0.6875rem] text-[var(--rs-ink-muted)]">
                      {occ.scheduledDate === todayIso
                        ? 'Scheduled for today'
                        : `In ${diffDays(todayIso, occ.scheduledDate)} days`}
                      {occ.isPinned ? ' · Pinned' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMoveModal(occ)}
                    className="rs-btn-secondary min-h-8 cursor-pointer rounded px-2.5 py-1 text-[0.6875rem] font-semibold"
                  >
                    Move
                  </button>
                </div>
                {renderOccurrenceNoteBlock(occ)}
              </li>
            ))}
          </ul>
        ))}
    </>
  );

  const discardPrompt = confirmDiscardEdit ? (
    <div
      role="alert"
      className="mb-3 flex flex-col gap-2 rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] p-3 text-xs text-[var(--rs-ink)] sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="font-semibold">Discard unsaved changes?</p>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => setConfirmDiscardEdit(false)}
          className="rs-btn-secondary min-h-9 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold"
        >
          Keep Editing
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirmDiscardEdit(false);
            setIsEditDirty(false);
            setIsEditing(false);
          }}
          className="rs-btn-danger min-h-9 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold"
        >
          Discard
        </button>
      </div>
    </div>
  ) : null;

  const editFormContent = onSaveTask ? (
    <>
      {discardPrompt}
      <TaskEditForm
        task={task}
        tasks={tasks ?? [task]}
        classes={classes ?? (classMeta ? [classMeta] : [])}
        onDirtyChange={setIsEditDirty}
        onSave={(updated, rebalance) => {
          onSaveTask(updated, rebalance);
          setIsEditDirty(false);
          setConfirmDiscardEdit(false);
          setIsEditing(false);
        }}
        onCancel={() => requestExitEdit(false)}
        onDelete={
          onDeleteTask
            ? (taskId) => {
                onDeleteTask(taskId);
                setIsEditDirty(false);
                setConfirmDiscardEdit(false);
                setIsEditing(false);
                onClose();
              }
            : undefined
        }
        onCreateCategory={onCreateCategory}
      />
    </>
  ) : null;

  if (isPageMode) {
    return (
      <MobilePageShell
        title={isEditing ? 'Edit task' : 'Task details'}
        headerRight={
          onSaveTask && !isEditing ? (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </button>
          ) : undefined
        }
        ariaLabel={`Task details for ${task.label} (${task.id})`}
        onBack={isEditing ? () => requestExitEdit(false) : onClose}
        noPadding={!isEditing}
      >
        {isEditing && editFormContent ? (
          editFormContent
        ) : (
          <>
            <div className="border-b border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 py-3.5">
              {metaSection}
            </div>
            {selectedDateSection && (
              <div className="border-b border-[var(--rs-border)] bg-[var(--rs-accent-soft)]/50 px-4 py-3">
                {selectedDateSection}
              </div>
            )}
            <div className="border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-4 py-3.5">
              {summaryCards}
            </div>
            {quickActions && (
              <div className="border-b border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 py-2.5">
                {quickActions}
              </div>
            )}
            <div
              className="sticky z-20"
              style={{ top: 'var(--rs-mobile-header-h, calc(3.5rem + env(safe-area-inset-top, 0px)))' }}
            >
              {tabsBar}
            </div>
            <div
              id={`${tabsIdPrefix}-panel`}
              role="tabpanel"
              aria-labelledby={`${tabsIdPrefix}-tab-${historyTab}`}
              className="px-4 py-4"
            >
              {listContent}
            </div>
          </>
        )}
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen
      onClose={isEditing ? () => requestExitEdit(true) : onClose}
      ariaLabelledBy={titleId}
      closedBy={isEditing && isEditDirty ? 'none' : 'any'}
      variant="drawer"
      maxWidthClass="max-w-lg"
    >
      <div className="flex h-dvh flex-col bg-[var(--rs-surface)]">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--rs-border)] px-5 py-4">
          <div className="min-w-0">
            <h1 id={titleId} className="sr-only">
              Task details for {task.label} ({task.id})
            </h1>
            {isEditing ? (
              <h2 className="text-lg font-semibold text-[var(--rs-ink)]">Edit task</h2>
            ) : (
              metaSection
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onSaveTask && !isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={isEditing ? () => requestExitEdit(true) : onClose}
              className="rs-btn-ghost cursor-pointer rounded-lg p-2"
              aria-label="Close task details"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {isEditing && editFormContent ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
            {editFormContent}
          </div>
        ) : (
          <>
            {/* Selected Date Context Bar (when opened from Today/Week/Month occurrence) */}
            {selectedDateSection && (
              <div className="shrink-0 border-b border-[var(--rs-border)] bg-[var(--rs-accent-soft)]/50 px-5 py-3">
                {selectedDateSection}
              </div>
            )}

            {/* Summary Strip */}
            <div className="shrink-0 border-b border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-5 py-3.5">
              {summaryCards}
            </div>

            {/* Quick Actions for Next / Overdue (when opened from task catalog) */}
            {quickActions && (
              <div className="shrink-0 border-b border-[var(--rs-border)] px-5 py-2.5">
                {quickActions}
              </div>
            )}

            {/* History Tabs */}
            <div className="shrink-0">{tabsBar}</div>

            {/* Scrollable History Lists */}
            <div
              ref={desktopScrollRef}
              id={`${tabsIdPrefix}-panel`}
              role="tabpanel"
              aria-labelledby={`${tabsIdPrefix}-tab-${historyTab}`}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
            >
              {listContent}
            </div>
          </>
        )}
      </div>
    </NativeDialog>
  );
};
