import React from 'react';
import { History, Layers, Plus, Save, Tag, Trash2, X } from 'lucide-react';
import {
  defaultIntervalForCadence,
  extractClassCode,
  formatCadenceLabel,
  getDefaultClassColor,
} from '../data/seedData';
import type {
  CadenceType,
  ClassMetadata,
  SkipPolicy,
  TaskDefinition,
} from '../types/schedule';
import { formatAllowedWeekdaysSummary } from '../utils/weekdayRules';
import { WeekdayRulePicker } from './WeekdayRulePicker';

interface TaskCatalogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  onSaveTask: (updated: TaskDefinition, rebalanceFuture: boolean) => void;
  onDeleteTask: (taskId: string) => void;
  onSaveClasses: (updatedClasses: ClassMetadata[]) => void;
  onOpenAddTask: () => void;
  onViewTaskHistory?: (taskId: string) => void;
}

export const TaskCatalogDrawer: React.FC<TaskCatalogDrawerProps> = ({
  isOpen,
  onClose,
  tasks,
  classes,
  onSaveTask,
  onDeleteTask,
  onSaveClasses,
  onOpenAddTask,
  onViewTaskHistory,
}) => {
  const [activeTab, setActiveTab] = React.useState<'tasks' | 'classes'>('tasks');
  const [selectedClassFilter, setSelectedClassFilter] = React.useState<string>('ALL');
  const [editingTaskId, setEditingTaskId] = React.useState<string | null>(null);
  const [draftTask, setDraftTask] = React.useState<TaskDefinition | null>(null);
  const [rebalanceOnSave, setRebalanceOnSave] = React.useState<boolean>(true);
  const [draftClasses, setDraftClasses] = React.useState<ClassMetadata[]>(classes);

  React.useEffect(() => {
    setDraftClasses(classes);
  }, [classes, isOpen]);

  if (!isOpen) return null;

  const classMap = new Map(classes.map((c) => [c.classCode, c]));
  const distinctClasses = Array.from(
    new Set([
      ...classes.map((c) => c.classCode),
      ...tasks.map((t) => extractClassCode(t.id)),
    ]),
  ).sort();

  const filteredTasks = tasks
    .filter((t) =>
      selectedClassFilter === 'ALL' ? true : t.classCode === selectedClassFilter,
    )
    .sort((a, b) => a.id.localeCompare(b.id));

  const startEdit = (task: TaskDefinition) => {
    setEditingTaskId(task.id);
    setDraftTask({ ...task });
    setRebalanceOnSave(false);
  };

  const handleCadenceChange = (cadence: CadenceType) => {
    if (!draftTask) return;
    setDraftTask({
      ...draftTask,
      cadenceType: cadence,
      intervalDays: defaultIntervalForCadence(cadence),
    });
    setRebalanceOnSave(true);
  };

  const commitTaskEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTask) return;
    const normalizedId = draftTask.id.trim().toUpperCase();
    const derivedClass = extractClassCode(normalizedId);
    const original = tasks.find((t) => t.id === editingTaskId);
    const structuralChange =
      !original ||
      original.cadenceType !== draftTask.cadenceType ||
      original.intervalDays !== draftTask.intervalDays ||
      original.effortWeight !== draftTask.effortWeight ||
      original.isActive !== draftTask.isActive ||
      original.startDate !== draftTask.startDate ||
      JSON.stringify(original.allowedWeekdays ?? []) !==
        JSON.stringify(draftTask.allowedWeekdays ?? []);

    onSaveTask(
      {
        ...draftTask,
        id: normalizedId,
        classCode: derivedClass,
        label: draftTask.label.trim() || `Task ${normalizedId}`,
      },
      rebalanceOnSave || structuralChange,
    );
    setEditingTaskId(null);
    setDraftTask(null);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Task Labels & Category Manager"
    >
      <div className="flex h-dvh w-full max-w-2xl flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Task Labels & Categories
            </h2>
            <p className="text-xs text-slate-600">
              First character of every Task Code defines its Category (e.g., 1A1 → Category 1,
              2A → Category 2).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close Task Manager"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 pt-2">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className={`inline-flex cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                activeTab === 'tasks'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Tag className="h-4 w-4" />
              Tasks ({tasks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('classes')}
              className={`inline-flex cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                activeTab === 'classes'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="h-4 w-4" />
              Categories ({distinctClasses.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAddTask();
            }}
            className="mb-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Task
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'tasks' ? (
            <div className="space-y-4">
              {/* Class filter chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedClassFilter('ALL')}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    selectedClassFilter === 'ALL'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  All ({tasks.length})
                </button>
                {distinctClasses.map((code) => {
                  const cls = classMap.get(code);
                  const count = tasks.filter((t) => t.classCode === code).length;
                  const active = selectedClassFilter === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setSelectedClassFilter(code)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: cls?.colorHex ?? getDefaultClassColor(code),
                        }}
                      />
                      Category {code} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Task Rows */}
              <div className="space-y-2.5">
                {filteredTasks.map((task) => {
                  const cls = classMap.get(task.classCode);
                  const color = cls?.colorHex ?? getDefaultClassColor(task.classCode);
                  const isEditing = editingTaskId === task.id && draftTask;

                  if (isEditing && draftTask) {
                    return (
                      <form
                        key={task.id}
                        onSubmit={commitTaskEdit}
                        className="rounded-xl border-2 border-indigo-500 bg-indigo-50/30 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="rounded px-2 py-0.5 text-xs font-bold text-white"
                              style={{ backgroundColor: color }}
                            >
                              {draftTask.id}
                            </span>
                            <span className="text-xs font-medium text-slate-600">
                              Category {extractClassCode(draftTask.id)}
                            </span>
                          </div>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                            <input
                              type="checkbox"
                              checked={draftTask.isActive}
                              onChange={(e) => {
                                setDraftTask({ ...draftTask, isActive: e.target.checked });
                                setRebalanceOnSave(true);
                              }}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Active
                          </label>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Label / Name
                            </label>
                            <input
                              type="text"
                              value={draftTask.label}
                              onChange={(e) =>
                                setDraftTask({ ...draftTask, label: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                              placeholder="Descriptive task label"
                              required
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              How often?
                            </label>
                            <select
                              value={draftTask.cadenceType}
                              onChange={(e) =>
                                handleCadenceChange(e.target.value as CadenceType)
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                            >
                              <option value="every_4_weeks">Every 4 Weeks (28d)</option>
                              <option value="monthly">Calendar Monthly</option>
                              <option value="biweekly">Biweekly (14d)</option>
                              <option value="weekly">Weekly (7d)</option>
                              <option value="every_n_days">Every N Days</option>
                            </select>
                          </div>

                          {draftTask.cadenceType === 'every_n_days' && (
                            <div>
                              <label className="block text-xs font-semibold text-slate-700">
                                Interval Days
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={90}
                                value={draftTask.intervalDays}
                                onChange={(e) => {
                                  setDraftTask({
                                    ...draftTask,
                                    intervalDays: Math.max(1, Number(e.target.value) || 1),
                                  });
                                  setRebalanceOnSave(true);
                                }}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                              />
                            </div>
                          )}

                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Effort Weight (1–5)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={5}
                              value={draftTask.effortWeight}
                              onChange={(e) => {
                                setDraftTask({
                                  ...draftTask,
                                  effortWeight: Math.min(
                                    5,
                                    Math.max(1, Number(e.target.value) || 1),
                                  ),
                                });
                                setRebalanceOnSave(true);
                              }}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700">
                              Default Skip Policy
                            </label>
                            <select
                              value={draftTask.skipPolicy}
                              onChange={(e) =>
                                setDraftTask({
                                  ...draftTask,
                                  skipPolicy: e.target.value as SkipPolicy,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                            >
                              <option value="skip_cycle">
                                Skip cycle & smooth future load
                              </option>
                              <option value="reschedule_soonest">
                                Reschedule replacement soonest
                              </option>
                            </select>
                          </div>
                        </div>

                        <WeekdayRulePicker
                          value={draftTask.allowedWeekdays}
                          onChange={(next) => {
                            setDraftTask({ ...draftTask, allowedWeekdays: next });
                            setRebalanceOnSave(true);
                          }}
                        />

                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Notes / Checklist
                          </label>
                          <textarea
                            rows={2}
                            value={draftTask.notes}
                            onChange={(e) =>
                              setDraftTask({ ...draftTask, notes: e.target.value })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                            <input
                              type="checkbox"
                              checked={rebalanceOnSave}
                              onChange={(e) => setRebalanceOnSave(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                            />
                            Adjust upcoming tasks to keep days balanced
                          </label>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTaskId(null);
                                setDraftTask(null);
                              }}
                              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                              <Save className="h-3.5 w-3.5" />
                              Save Task
                            </button>
                          </div>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={task.id}
                      className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                        task.isActive
                          ? 'border-slate-200 bg-white hover:border-slate-300'
                          : 'border-slate-200 bg-slate-50 opacity-70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="rounded px-2 py-0.5 text-xs font-bold text-white"
                            style={{ backgroundColor: color }}
                          >
                            {task.id}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {task.label}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            Category {task.classCode}
                          </span>
                          {!task.isActive && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              Paused
                            </span>
                          )}
                        </div>
                        {task.notes && (
                          <p className="mt-1 text-xs text-slate-600">{task.notes}</p>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-500">
                          <span>Frequency: {formatCadenceLabel(task.cadenceType, task.intervalDays)}</span>
                          <span>Effort: {task.effortWeight} points</span>
                          <span>Starts: {task.startDate}</span>
                          {task.allowedWeekdays && task.allowedWeekdays.length > 0 && task.allowedWeekdays.length < 7 && (
                            <span className="font-medium text-indigo-700">
                              {formatAllowedWeekdaysSummary(task.allowedWeekdays)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {onViewTaskHistory && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onViewTaskHistory(task.id);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            title={`View history for ${task.id}`}
                          >
                            <History className="h-3.5 w-3.5 text-indigo-600" />
                            History
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(task)}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Edit Label
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          title={`Remove task ${task.id}`}
                          aria-label={`Delete task ${task.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-600">
                Customize display names and accent colors for each Category prefix derived
                from the first character of task codes.
              </p>

              {distinctClasses.map((code) => {
                const existing = draftClasses.find((c) => c.classCode === code) ?? {
                  classCode: code,
                  name: `Category ${code}`,
                  colorHex: getDefaultClassColor(code),
                  description: '',
                };

                const updateCls = (patch: Partial<ClassMetadata>) => {
                  const next = draftClasses.some((c) => c.classCode === code)
                    ? draftClasses.map((c) =>
                        c.classCode === code ? { ...c, ...patch } : c,
                      )
                    : [...draftClasses, { ...existing, ...patch }];
                  setDraftClasses(next);
                };

                return (
                  <div
                    key={code}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white"
                        style={{ backgroundColor: existing.colorHex }}
                      >
                        {code}
                      </span>
                      <div className="flex-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Category {code} Name
                        </label>
                        <input
                          type="text"
                          value={existing.name}
                          onChange={(e) => updateCls({ name: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Color
                        </label>
                        <input
                          type="color"
                          value={existing.colorHex}
                          onChange={(e) => updateCls({ colorHex: e.target.value })}
                          className="mt-1 h-9 w-14 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Description
                      </label>
                      <input
                        type="text"
                        value={existing.description}
                        onChange={(e) => updateCls({ description: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onSaveClasses(draftClasses)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Save className="h-4 w-4" />
                  Save Categories
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
