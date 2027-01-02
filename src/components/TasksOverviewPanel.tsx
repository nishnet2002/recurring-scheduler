import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
import { formatCadenceLabel } from '../data/seedData';
import type {
  CadenceType,
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { diffDays, formatShortDate } from '../utils/dates';
import type { TaskAttention } from '../utils/taskAttention';
import { getTaskHistory } from '../utils/taskHistory';
import { normalizeCompareKey } from '../utils/textSafety';
import { CategoryBadge, CategoryCircle } from './CategoryBadge';

interface TasksOverviewPanelProps {
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  occurrences: TaskOccurrence[];
  todayIso: string;
  taskAttentionMap: Map<string, TaskAttention>;
  searchQuery: string;
  classFilter: string;
  cadenceFilter?: CadenceType | 'ALL';
  onSelectTask: (taskId: string) => void;
  onToggleComplete: (occurrence: TaskOccurrence) => void;
}

export const TasksOverviewPanel: React.FC<TasksOverviewPanelProps> = ({
  tasks,
  classes,
  occurrences,
  todayIso,
  taskAttentionMap,
  searchQuery,
  classFilter,
  cadenceFilter = 'ALL',
  onSelectTask,
  onToggleComplete,
}) => {
  const [sortBy, setSortBy] = React.useState<'next' | 'name' | 'completed'>('next');

  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const rows = React.useMemo(() => {
    const q = normalizeCompareKey(searchQuery);
    return tasks
      .filter((t) => {
        if (classFilter !== 'ALL' && t.classCode !== classFilter) return false;
        if (cadenceFilter !== 'ALL' && t.cadenceType !== cadenceFilter) return false;
        if (q) {
          const hay = normalizeCompareKey(`${t.id} ${t.label} ${t.notes}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((task) => ({
        task,
        history: getTaskHistory(task.id, occurrences, todayIso),
        attention: taskAttentionMap.get(task.id),
      }))
      .sort((a, b) => {
        if (sortBy === 'name') {
          return (
            a.task.label.localeCompare(b.task.label) ||
            a.task.id.localeCompare(b.task.id)
          );
        }
        if (sortBy === 'completed') {
          return (
            b.history.totalCompleted - a.history.totalCompleted ||
            a.task.label.localeCompare(b.task.label)
          );
        }
        const aDate =
          a.history.overdueOccurrences[0]?.scheduledDate ??
          a.history.nextScheduledOccurrence?.scheduledDate ??
          '9999-12-31';
        const bDate =
          b.history.overdueOccurrences[0]?.scheduledDate ??
          b.history.nextScheduledOccurrence?.scheduledDate ??
          '9999-12-31';
        return aDate.localeCompare(bDate) || a.task.label.localeCompare(b.task.label);
      });
  }, [
    tasks,
    occurrences,
    todayIso,
    taskAttentionMap,
    searchQuery,
    classFilter,
    cadenceFilter,
    sortBy,
  ]);

  return (
    <section
      aria-label="Tasks overview"
      className="rs-panel rs-surface-card space-y-4 rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="tabular-nums text-base font-semibold tracking-tight text-[var(--rs-ink)]">
          {rows.length} {rows.length === 1 ? 'task' : 'tasks'}
        </h2>

        <select
          aria-label="Sort tasks"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'next' | 'name' | 'completed')}
          className="rs-input min-h-9 rounded-lg px-2.5 py-1.5 text-base font-medium sm:text-xs"
        >
          <option value="next">Next due</option>
          <option value="name">Name (A–Z)</option>
          <option value="completed">Most completed</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--rs-border-strong)] p-10 text-center text-xs text-[var(--rs-ink-muted)]">
          No tasks match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ task, history, attention }) => {
            const cls = classMap.get(task.classCode);
            const nextOcc = history.nextScheduledOccurrence;
            const daysUntilNext = nextOcc ? diffDays(todayIso, nextOcc.scheduledDate) : null;
            const firstOverdue = history.overdueOccurrences[0] ?? null;

            return (
              <article
                key={task.id}
                className="rs-task-card flex flex-col justify-between gap-3 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-4 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <CategoryCircle
                        classMeta={cls}
                        classCode={task.classCode}
                        size="lg"
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onSelectTask(task.id)}
                          aria-label={`Open details for ${task.label}`}
                          title={`View history for ${task.label}`}
                          className="rs-card-trigger rs-card-title block max-w-full cursor-pointer text-left text-base font-semibold leading-snug text-[var(--rs-ink)]"
                        >
                          {task.label}
                        </button>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <CategoryBadge classMeta={cls} classCode={task.classCode} hideDot />
                          <span className="rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--rs-ink-secondary)]">
                            {formatCadenceLabel(task.cadenceType, task.intervalDays)}
                          </span>
                          {!task.isActive && (
                            <span className="rounded-full border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-warning-ink)]">
                              Paused
                            </span>
                          )}
                          {attention?.isAtRisk && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-danger-ink)]">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              {attention.consecutiveMisses}× missed
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums text-[11px] font-medium text-[var(--rs-ink-muted)]">
                      {task.effortWeight} pt
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--rs-border)] pt-2.5 text-xs">
                  <div>
                    <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--rs-ink-muted)]">
                      <CalendarClock
                        className="h-3 w-3 text-[var(--rs-accent-text)]"
                        aria-hidden="true"
                      />
                      Next
                    </div>
                    {nextOcc ? (
                      <p className="tabular-nums mt-0.5 font-semibold text-[var(--rs-ink)]">
                        {formatShortDate(nextOcc.scheduledDate)}{' '}
                        <span className="font-normal text-[var(--rs-ink-muted)]">
                          (
                          {daysUntilNext === 0
                            ? 'Today'
                            : daysUntilNext === 1
                              ? 'Tomorrow'
                              : `${daysUntilNext}d`}
                          )
                        </span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[var(--rs-ink-muted)]">None</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--rs-ink-muted)]">
                      <CheckCircle2
                        className="h-3 w-3 text-[var(--rs-success-ink)]"
                        aria-hidden="true"
                      />
                      Last
                    </div>
                    <p className="tabular-nums mt-0.5 font-semibold text-[var(--rs-ink)]">
                      {history.lastCompletedDate
                        ? formatShortDate(history.lastCompletedDate)
                        : 'Never'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rs-border)] pt-2.5 text-[11px]">
                  <span className="tabular-nums text-[var(--rs-ink-secondary)]">
                    <strong className="text-[var(--rs-success-ink)]">
                      {history.totalCompleted}
                    </strong>{' '}
                    done ·{' '}
                    <strong className="text-[var(--rs-warning-ink)]">
                      {history.totalSkipped}
                    </strong>{' '}
                    skipped
                    {history.totalOverdue > 0 && (
                      <>
                        {' '}
                        ·{' '}
                        <strong className="text-[var(--rs-danger-ink)]">
                          {history.totalOverdue}
                        </strong>{' '}
                        due
                      </>
                    )}
                  </span>

                  {(firstOverdue || nextOcc) && (() => {
                    const targetOcc = firstOverdue ?? nextOcc!;
                    const isOverdueTarget = Boolean(firstOverdue);
                    const dateLabel = formatShortDate(targetOcc.scheduledDate);
                    return (
                      <button
                        type="button"
                        onClick={() => onToggleComplete(targetOcc)}
                        aria-label={`Mark ${task.label} done for ${isOverdueTarget ? `overdue ${dateLabel}` : dateLabel}`}
                        className={`relative z-10 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 font-semibold ${
                          isOverdueTarget
                            ? 'border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)] hover:bg-[var(--rs-danger-hover)]'
                            : 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Done ({isOverdueTarget ? `overdue ${dateLabel}` : dateLabel})
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
