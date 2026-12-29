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
  Pencil,
  RotateCcw,
  StickyNote,
  X,
} from 'lucide-react';
import {
  formatCadenceLabel,
  formatCategoryShortName,
  getDefaultClassColor,
} from '../data/seedData';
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
import { formatAllowedWeekdaysSummary } from '../utils/weekdayRules';
import { CategoryBadge } from './CategoryBadge';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';
import { TaskEditForm } from './TaskEditForm';

interface TaskDetailDrawerProps {
  task: TaskDefinition | null;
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
  onUpdateOccurrenceNote,
  onSaveTask,
  onDeleteTask,
  onCreateCategory,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  const [historyTab, setHistoryTab] = React.useState<'completed' | 'skipped' | 'upcoming'>(
    'completed',
  );
  const [isEditing, setIsEditing] = React.useState(false);
  const [editingNoteOccId, setEditingNoteOccId] = React.useState<string | null>(null);
  const [noteDraft, setNoteDraft] = React.useState('');
  const desktopScrollRef = React.useRef<HTMLDivElement | null>(null);
  const calendarMenuRef = React.useRef<HTMLDetailsElement | null>(null);

  React.useEffect(() => {
    setHistoryTab('completed');
    setIsEditing(false);
    setEditingNoteOccId(null);
    setNoteDraft('');
  }, [task?.id]);

  React.useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const detailsEl = calendarMenuRef.current;
      if (detailsEl?.open && !detailsEl.contains(event.target as Node)) {
        detailsEl.open = false;
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && calendarMenuRef.current?.open) {
        calendarMenuRef.current.open = false;
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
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

  const history = React.useMemo(
    () => (task ? getTaskHistory(task.id, occurrences, todayIso) : null),
    [task, occurrences, todayIso],
  );

  if (!task || !history) return null;

  const classColor = classMeta?.colorHex ?? getDefaultClassColor(task.classCode);
  const nextOcc = history.nextScheduledOccurrence;
  const daysUntilNext = nextOcc ? diffDays(todayIso, nextOcc.scheduledDate) : null;
  const daysSinceLast = history.lastCompletedDate
    ? diffDays(history.lastCompletedDate, todayIso)
    : null;

  const formatCompletedTimestamp = (iso?: string) => {
    if (!iso) return null;
    return iso.slice(0, 10);
  };

  const metaSection = (
    <div className="space-y-2">
      <h2 className="text-lg font-bold text-slate-900">{task.label}</h2>
      <div className="flex flex-wrap items-center gap-1.5">
        <CategoryBadge classMeta={classMeta} classCode={task.classCode} full />
        {task.recurrenceMode === 'floating' && (
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
            Floating
          </span>
        )}
        {!task.isActive && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
            Paused
          </span>
        )}
        {attention?.isAtRisk && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
            <AlertTriangle className="h-3 w-3" />
            {attention.consecutiveMisses}× missed
          </span>
        )}
      </div>
      <p className="text-xs text-slate-600">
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
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
          {task.notes}
        </p>
      )}
      {nextOcc && task.checklist && task.checklist.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1">
              <ListChecks className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              Checklist for {formatShortDate(nextOcc.scheduledDate)}
            </span>
            <span className="tabular-nums text-slate-500">
              {(nextOcc.completedChecklistIds ?? []).filter((id) =>
                task.checklist!.some((c) => c.id === id),
              ).length}
              /{task.checklist.length} steps
            </span>
          </div>
          <ul>
            {task.checklist.map((step) => {
              const checked = (nextOcc.completedChecklistIds ?? []).includes(step.id);
              return (
                <li key={step.id}>
                  <label className="flex min-h-9 cursor-pointer select-none touch-manipulation items-center gap-2 rounded-lg px-1.5 py-1.5 text-xs text-slate-800 hover:bg-white">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!onToggleChecklistItem}
                      onChange={() => onToggleChecklistItem?.(nextOcc, step.id)}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600"
                    />
                    <span className={checked ? 'text-slate-500 line-through' : ''}>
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

  const summaryCards = (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      <div className="col-span-2 rounded-xl border border-indigo-200 bg-white p-3 sm:col-span-1">
        <div className="flex items-center gap-1 text-[11px] font-semibold text-indigo-700">
          <CalendarClock className="h-3.5 w-3.5" />
          Next Scheduled
        </div>
        {nextOcc ? (
          <>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {formatShortDate(nextOcc.scheduledDate)}
            </p>
            <p className="text-[11px] text-slate-500">
              {daysUntilNext === 0
                ? 'Today'
                : daysUntilNext === 1
                  ? 'Tomorrow'
                  : `In ${daysUntilNext} days`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs font-medium text-slate-500">None scheduled</p>
        )}
      </div>

      <div className="rounded-xl border border-emerald-200 bg-white p-3">
        <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Last Done
        </div>
        {history.lastCompletedDate ? (
          <>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {formatShortDate(history.lastCompletedDate)}
            </p>
            <p className="text-[11px] text-slate-500">
              {daysSinceLast === 0
                ? 'Today'
                : daysSinceLast === 1
                  ? 'Yesterday'
                  : `${daysSinceLast}d ago`}
            </p>
          </>
        ) : (
          <p className="mt-1 text-xs font-medium text-slate-500">Never yet</p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
          <History className="h-3.5 w-3.5" />
          Totals
        </div>
        <p className="tabular-nums mt-1 text-sm font-bold text-slate-900">
          {history.totalCompleted} done
        </p>
        <p className="tabular-nums text-[11px] text-slate-500">
          {history.totalSkipped} skipped · {history.totalOverdue} due
        </p>
      </div>
    </div>
  );

  const quickActions = nextOcc ? (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onToggleComplete(nextOcc)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Mark next done ({formatShortDate(nextOcc.scheduledDate)})
      </button>
      <button
        type="button"
        onClick={() => onOpenMoveModal(nextOcc)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Move
      </button>
      <details ref={calendarMenuRef} className="relative">
        <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          <CalendarPlus className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
          Add to calendar
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        </summary>
        <div className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1 shadow-lg sm:left-0 sm:right-auto">
          <a
            href={buildGoogleCalendarUrl(nextOcc, task, classMeta)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (calendarMenuRef.current) calendarMenuRef.current.open = false;
            }}
            className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ExternalLink className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Google Calendar
          </a>
          <button
            type="button"
            onClick={() => {
              downloadIcsFile(
                generateSingleEventIcs(nextOcc, task, classMeta),
                `${task.id}-${nextOcc.scheduledDate}.ics`,
              );
              if (calendarMenuRef.current) calendarMenuRef.current.open = false;
            }}
            className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Download .ics
          </button>
        </div>
      </details>
    </div>
  ) : null;

  const tabsBar = (
    <div className="flex gap-4 border-b border-slate-200 bg-white px-4 pt-2 sm:px-5">
      <button
        type="button"
        onClick={() => switchHistoryTab('completed')}
        className={`min-h-10 cursor-pointer border-b-2 pb-2.5 text-xs font-semibold transition-colors ${
          historyTab === 'completed'
            ? 'border-emerald-600 text-emerald-700'
            : 'border-transparent text-slate-600 hover:text-slate-900'
        }`}
      >
        Completed ({history.totalCompleted})
      </button>
      <button
        type="button"
        onClick={() => switchHistoryTab('skipped')}
        className={`min-h-10 cursor-pointer border-b-2 pb-2.5 text-xs font-semibold transition-colors ${
          historyTab === 'skipped'
            ? 'border-amber-600 text-amber-700'
            : 'border-transparent text-slate-600 hover:text-slate-900'
        }`}
      >
        Skipped ({history.totalSkipped})
      </button>
      <button
        type="button"
        onClick={() => switchHistoryTab('upcoming')}
        className={`min-h-10 cursor-pointer border-b-2 pb-2.5 text-xs font-semibold transition-colors ${
          historyTab === 'upcoming'
            ? 'border-indigo-600 text-indigo-700'
            : 'border-transparent text-slate-600 hover:text-slate-900'
        }`}
      >
        Upcoming ({history.upcomingOccurrences.length})
      </button>
    </div>
  );

  const renderOccurrenceNoteBlock = (occ: TaskOccurrence) => {
    const isEditing = editingNoteOccId === occ.occurrenceId;
    if (isEditing && onUpdateOccurrenceNote) {
      return (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateOccurrenceNote(occ, noteDraft.trim());
            setEditingNoteOccId(null);
            setNoteDraft('');
          }}
          className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2"
        >
          <input
            type="text"
            aria-label={`Note for ${task.label} on ${occ.scheduledDate}`}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="e.g., Changed filter MERV-13"
            className="min-w-[160px] flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base focus:border-indigo-500 focus:outline-none sm:py-1 sm:text-xs"
          />
          <button
            type="submit"
            className="cursor-pointer rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingNoteOccId(null);
              setNoteDraft('');
            }}
            className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
        </form>
      );
    }

    if (!occ.note && !onUpdateOccurrenceNote) return null;

    return (
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
        {occ.note ? (
          <p className="inline-flex items-center gap-1 text-slate-700">
            <StickyNote className="h-3 w-3 shrink-0 text-indigo-600" aria-hidden="true" />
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
            className="shrink-0 cursor-pointer font-semibold text-indigo-700 hover:underline"
          >
            {occ.note ? 'Edit note' : '+ Add note'}
          </button>
        )}
      </div>
    );
  };

  const listContent = (
    <>
      {history.overdueOccurrences.length > 0 && historyTab !== 'upcoming' && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
          <div className="mb-2 text-xs font-semibold text-rose-900">
            Past-due pending ({history.overdueOccurrences.length})
          </div>
          <div className="space-y-1.5">
            {history.overdueOccurrences.map((occ) => (
              <div
                key={occ.occurrenceId}
                className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs shadow-2xs"
              >
                <span className="font-medium text-slate-900">
                  {formatFullDate(occ.scheduledDate)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleComplete(occ)}
                    className="min-h-8 cursor-pointer rounded bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    Done
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMoveModal(occ)}
                    className="min-h-8 cursor-pointer rounded border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Move
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {historyTab === 'completed' &&
        (history.completedOccurrences.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No completed dates logged yet for {task.label}.
          </div>
        ) : (
          <ul className="space-y-2">
            {history.completedOccurrences.map((occ) => {
              const completedDay = formatCompletedTimestamp(occ.completedAt);
              return (
                <li
                  key={occ.occurrenceId}
                  className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <div>
                        <p className="font-semibold text-slate-900">
                          {formatFullDate(occ.scheduledDate)}
                        </p>
                        {completedDay && completedDay !== occ.scheduledDate && (
                          <p className="text-[11px] text-slate-500">
                            Marked done on {formatShortDate(completedDay)}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleComplete(occ)}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-emerald-100 hover:text-slate-900"
                      title="Undo completion"
                    >
                      <RotateCcw className="h-3 w-3" />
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
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No skipped dates logged for {task.label}.
          </div>
        ) : (
          <ul className="space-y-2">
            {history.skippedOccurrences.map((occ) => (
              <li
                key={occ.occurrenceId}
                className="rounded-xl border border-amber-200/80 bg-amber-50/40 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <FastForward className="h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold text-slate-900">
                      {formatFullDate(occ.scheduledDate)}
                    </p>
                    <p className="text-[11px] text-slate-500">Skipped</p>
                  </div>
                </div>
                {renderOccurrenceNoteBlock(occ)}
              </li>
            ))}
          </ul>
        ))}

      {historyTab === 'upcoming' &&
        (history.upcomingOccurrences.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No upcoming occurrences scheduled for {task.label}.
          </div>
        ) : (
          <ul className="space-y-2">
            {history.upcomingOccurrences.slice(0, 20).map((occ, idx) => (
              <li
                key={occ.occurrenceId}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {formatFullDate(occ.scheduledDate)}
                      {idx === 0 && (
                        <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                          Next
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {occ.scheduledDate === todayIso
                        ? 'Scheduled for today'
                        : `In ${diffDays(todayIso, occ.scheduledDate)} days`}
                      {occ.isPinned ? ' · Pinned' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMoveModal(occ)}
                    className="min-h-8 cursor-pointer rounded border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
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

  const editFormContent = onSaveTask ? (
    <TaskEditForm
      task={task}
      tasks={tasks ?? [task]}
      classes={classes ?? (classMeta ? [classMeta] : [])}
      onSave={(updated, rebalance) => {
        onSaveTask(updated, rebalance);
        setIsEditing(false);
      }}
      onCancel={() => setIsEditing(false)}
      onDelete={
        onDeleteTask
          ? (taskId) => {
              onDeleteTask(taskId);
              setIsEditing(false);
              onClose();
            }
          : undefined
      }
      onCreateCategory={onCreateCategory}
    />
  ) : null;

  if (isPageMode) {
    return (
      <MobilePageShell
        title={isEditing ? 'Edit task' : 'Task details'}
        subtitle={formatCategoryShortName(classMeta, task.classCode)}
        badge={
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: classColor }}
            aria-hidden="true"
          />
        }
        headerRight={
          onSaveTask && !isEditing ? (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </button>
          ) : undefined
        }
        ariaLabel={`Task details for ${task.label} (${task.id})`}
        onBack={isEditing ? () => setIsEditing(false) : onClose}
        noPadding={!isEditing}
      >
        {isEditing && editFormContent ? (
          editFormContent
        ) : (
          <>
            <div className="border-b border-slate-200 bg-white px-4 py-3.5">
              {metaSection}
            </div>
            <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3.5">
              {summaryCards}
            </div>
            {quickActions && (
              <div className="border-b border-slate-200 bg-white px-4 py-2.5">
                {quickActions}
              </div>
            )}
            <div className="sticky top-14 z-20">{tabsBar}</div>
            <div className="px-4 py-4">{listContent}</div>
          </>
        )}
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen
      onClose={onClose}
      ariaLabelledBy={titleId}
      variant="drawer"
      maxWidthClass="max-w-lg"
    >
      <div className="flex h-dvh flex-col bg-white">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h1 id={titleId} className="sr-only">
              Task details for {task.label} ({task.id})
            </h1>
            {isEditing ? (
              <h2 className="text-lg font-bold text-slate-900">Edit task</h2>
            ) : (
              metaSection
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onSaveTask && !isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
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
            {/* Summary Cards */}
            <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
              {summaryCards}
            </div>

            {/* Quick Actions for Next / Overdue */}
            {quickActions && (
              <div className="shrink-0 border-b border-slate-200 px-5 py-2.5">
                {quickActions}
              </div>
            )}

            {/* History Tabs */}
            <div className="shrink-0">{tabsBar}</div>

            {/* Scrollable History Lists */}
            <div
              ref={desktopScrollRef}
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
