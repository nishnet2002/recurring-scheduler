import React from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  History,
  Plus,
  Search,
  Settings2,
} from 'lucide-react';
import { formatCadenceLabel, getDefaultClassColor } from '../data/seedData';
import type {
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { diffDays, formatShortDate } from '../utils/dates';
import type { TaskAttention } from '../utils/taskAttention';
import { getTaskHistory } from '../utils/taskHistory';

interface TasksOverviewPanelProps {
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  occurrences: TaskOccurrence[];
  todayIso: string;
  taskAttentionMap: Map<string, TaskAttention>;
  searchQuery: string;
  classFilter: string;
  onSearchChange: (q: string) => void;
  onSelectTask: (taskId: string) => void;
  onOpenAddTask: () => void;
  onOpenCatalog: () => void;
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
  onSearchChange,
  onSelectTask,
  onOpenAddTask,
  onOpenCatalog,
  onToggleComplete,
}) => {
  const [sortBy, setSortBy] = React.useState<'next' | 'code' | 'completed'>('next');

  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const rows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (classFilter !== 'ALL' && t.classCode !== classFilter) return false;
        if (q) {
          const hay = `${t.id} ${t.label} ${t.notes}`.toLowerCase();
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
        if (sortBy === 'code') return a.task.id.localeCompare(b.task.id);
        if (sortBy === 'completed') {
          return b.history.totalCompleted - a.history.totalCompleted || a.task.id.localeCompare(b.task.id);
        }
        const aDate =
          a.history.overdueOccurrences[0]?.scheduledDate ??
          a.history.nextScheduledOccurrence?.scheduledDate ??
          '9999-12-31';
        const bDate =
          b.history.overdueOccurrences[0]?.scheduledDate ??
          b.history.nextScheduledOccurrence?.scheduledDate ??
          '9999-12-31';
        return aDate.localeCompare(bDate) || a.task.id.localeCompare(b.task.id);
      });
  }, [tasks, occurrences, todayIso, taskAttentionMap, searchQuery, classFilter, sortBy]);

  return (
    <section
      aria-label="Tasks overview"
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            All Tasks ({rows.length})
          </h2>
          <p className="text-xs text-slate-600">
            Next scheduled date, last completion, and history totals at a glance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter tasks..."
              aria-label="Filter tasks list"
              className="w-40 rounded-lg border border-slate-300 bg-white py-1.5 pr-2.5 pl-8 text-xs focus:border-indigo-500 focus:outline-none sm:w-48"
            />
          </div>

          <select
            aria-label="Sort tasks"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'next' | 'code' | 'completed')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="next">Sort: Next due</option>
            <option value="code">Sort: Task code</option>
            <option value="completed">Sort: Most completed</option>
          </select>

          <button
            type="button"
            onClick={onOpenCatalog}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Manage
          </button>

          <button
            type="button"
            onClick={onOpenAddTask}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
          No tasks match the current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ task, history, attention }) => {
            const cls = classMap.get(task.classCode);
            const color = cls?.colorHex ?? getDefaultClassColor(task.classCode);
            const nextOcc = history.nextScheduledOccurrence;
            const daysUntilNext = nextOcc ? diffDays(todayIso, nextOcc.scheduledDate) : null;
            const firstOverdue = history.overdueOccurrences[0] ?? null;

            return (
              <article
                key={task.id}
                className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-colors hover:border-slate-300"
                style={{ borderLeftWidth: '4px', borderLeftColor: color }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectTask(task.id)}
                        className="cursor-pointer rounded px-2 py-0.5 text-xs font-bold text-white hover:opacity-90"
                        style={{ backgroundColor: color }}
                        aria-label={`Open history for ${task.id}`}
                      >
                        {task.id}
                      </button>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                        {formatCadenceLabel(task.cadenceType, task.intervalDays)}
                      </span>
                      {!task.isActive && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          Paused
                        </span>
                      )}
                      {attention?.isAtRisk && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          {attention.consecutiveMisses}× missed
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 tabular-nums text-[11px] font-medium text-slate-500">
                      {task.effortWeight} pt
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTask(task.id)}
                    className="mt-1.5 block cursor-pointer text-left text-sm font-bold text-slate-900 hover:text-indigo-700"
                  >
                    {task.label}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 text-[11px]">
                  <div>
                    <div className="flex items-center gap-1 font-semibold text-slate-500">
                      <CalendarClock className="h-3 w-3 text-indigo-600" />
                      Next scheduled
                    </div>
                    {nextOcc ? (
                      <p className="mt-0.5 font-bold text-slate-900">
                        {formatShortDate(nextOcc.scheduledDate)}{' '}
                        <span className="font-normal text-slate-500">
                          ({daysUntilNext === 0 ? 'Today' : daysUntilNext === 1 ? 'Tomorrow' : `${daysUntilNext}d`})
                        </span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-slate-500">None</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-1 font-semibold text-slate-500">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      Last done
                    </div>
                    <p className="mt-0.5 font-bold text-slate-900">
                      {history.lastCompletedDate
                        ? formatShortDate(history.lastCompletedDate)
                        : 'Never'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                  <span className="tabular-nums text-slate-600">
                    <strong className="text-emerald-700">{history.totalCompleted}</strong> done ·{' '}
                    <strong className="text-amber-700">{history.totalSkipped}</strong> skipped
                    {history.totalOverdue > 0 && (
                      <>
                        {' '}· <strong className="text-rose-700">{history.totalOverdue}</strong> due
                      </>
                    )}
                  </span>

                  <div className="flex items-center gap-1">
                    {(firstOverdue || nextOcc) && (
                      <button
                        type="button"
                        onClick={() => onToggleComplete(firstOverdue ?? nextOcc!)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-50 px-2 py-1 font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Done
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <History className="h-3 w-3 text-indigo-600" />
                      History
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
