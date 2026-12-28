import React from 'react';
import { Check, History, Layers, Plus, Save, Tag, Trash2, X } from 'lucide-react';
import {
  CLASS_PALETTE,
  defaultIntervalForCadence,
  extractClassCode,
  formatCadenceLabel,
  formatCategoryDisplayName,
  formatCategoryShortName,
  getDefaultClassColor,
  normalizeClassCode,
} from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  CadenceType,
  ChecklistItem,
  ClassMetadata,
  NthWeekdayRule,
  RecurrenceMode,
  SkipPolicy,
  TaskDefinition,
} from '../types/schedule';
import { formatAllowedWeekdaysSummary } from '../utils/weekdayRules';
import { CategoryBadge } from './CategoryBadge';
import { CategoryQuickCreate } from './CategoryQuickCreate';
import { ChecklistEditor } from './ChecklistEditor';
import { EffortWeightPicker } from './EffortWeightPicker';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';
import { WeekdayRulePicker } from './WeekdayRulePicker';

interface TaskCatalogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  onSaveTask: (updated: TaskDefinition, rebalanceFuture: boolean) => void;
  onDeleteTask: (taskId: string) => void;
  onSaveClasses: (updatedClasses: ClassMetadata[]) => void;
  onCreateCategory?: (input: {
    name: string;
    colorHex?: string;
    description?: string;
  }) => Promise<ClassMetadata | null>;
  onDeleteCategory?: (classCode: string, reassignToClassCode?: string) => void;
  onOpenAddTask: () => void;
  onViewTaskHistory?: (taskId: string) => void;
  initialEditTaskId?: string | null;
  asPage?: boolean;
}

export const TaskCatalogDrawer: React.FC<TaskCatalogDrawerProps> = ({
  isOpen,
  onClose,
  tasks,
  classes,
  onSaveTask,
  onDeleteTask,
  onSaveClasses,
  onCreateCategory,
  onDeleteCategory,
  onOpenAddTask,
  onViewTaskHistory,
  initialEditTaskId,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  const initialTask =
    isOpen && initialEditTaskId
      ? tasks.find((t) => t.id === initialEditTaskId) ?? null
      : null;

  const [activeTab, setActiveTab] = React.useState<'tasks' | 'classes'>('tasks');
  const [selectedClassFilter, setSelectedClassFilter] = React.useState<string>('ALL');
  const [editingTaskId, setEditingTaskId] = React.useState<string | null>(
    initialTask?.id ?? null,
  );
  const [draftTask, setDraftTask] = React.useState<TaskDefinition | null>(
    initialTask ? { ...initialTask } : null,
  );
  const [draftIntervalInput, setDraftIntervalInput] = React.useState(
    initialTask ? String(initialTask.intervalDays) : '14',
  );
  const [rebalanceOnSave, setRebalanceOnSave] = React.useState<boolean>(false);
  const [showInlineNewCategory, setShowInlineNewCategory] = React.useState(false);
  const [draftClasses, setDraftClasses] = React.useState<ClassMetadata[]>(classes);
  const [deletingClassCode, setDeletingClassCode] = React.useState<string | null>(null);
  const [reassignTargetCode, setReassignTargetCode] = React.useState<string>('');
  const editFormRef = React.useRef<HTMLFormElement | null>(null);
  const appliedInitialEditRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    setDraftClasses(classes);
  }, [classes, isOpen]);

  React.useEffect(() => {
    if (!isOpen) {
      appliedInitialEditRef.current = null;
      setEditingTaskId(null);
      setDraftTask(null);
      setShowInlineNewCategory(false);
      setDeletingClassCode(null);
      return;
    }
    if (initialEditTaskId && appliedInitialEditRef.current !== initialEditTaskId) {
      const target = tasks.find((t) => t.id === initialEditTaskId);
      if (target) {
        appliedInitialEditRef.current = initialEditTaskId;
        setActiveTab('tasks');
        setSelectedClassFilter('ALL');
        setEditingTaskId(target.id);
        setDraftTask({ ...target });
        setDraftIntervalInput(String(target.intervalDays));
        setRebalanceOnSave(false);
        setShowInlineNewCategory(false);
        if (typeof window !== 'undefined') {
          window.requestAnimationFrame(() => {
            editFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        }
      }
    }
  }, [isOpen, initialEditTaskId, tasks]);

  if (!isOpen) return null;

  const classMap = new Map(classes.map((c) => [c.classCode, c]));
  const distinctClasses = Array.from(
    new Set([
      ...classes.map((c) => c.classCode),
      ...tasks.map((t) => t.classCode || extractClassCode(t.id)),
    ]),
  ).sort((a, b) =>
    formatCategoryDisplayName(classMap.get(a), a).localeCompare(
      formatCategoryDisplayName(classMap.get(b), b),
    ),
  );

  const filteredTasks = tasks
    .filter((t) =>
      selectedClassFilter === 'ALL' ? true : t.classCode === selectedClassFilter,
    )
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));

  const startEdit = (task: TaskDefinition) => {
    setEditingTaskId(task.id);
    setDraftTask({ ...task });
    setDraftIntervalInput(String(task.intervalDays));
    setRebalanceOnSave(false);
    setShowInlineNewCategory(false);
  };

  const handleCadenceChange = (cadence: CadenceType) => {
    if (!draftTask) return;
    const nextInterval = defaultIntervalForCadence(cadence);
    const supportsNth =
      cadence === 'monthly' ||
      cadence === 'quarterly' ||
      cadence === 'semi_annual' ||
      cadence === 'annual';
    setDraftTask({
      ...draftTask,
      cadenceType: cadence,
      intervalDays: nextInterval,
      ...(supportsNth ? {} : { nthWeekdayRule: undefined }),
    });
    setDraftIntervalInput(String(nextInterval));
    setRebalanceOnSave(true);
  };

  const commitTaskEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTask) return;
    const normalizedId = draftTask.id.trim().toUpperCase();
    const chosenClass = normalizeClassCode(
      draftTask.classCode,
      extractClassCode(normalizedId),
    );
    const parsedInterval =
      draftTask.cadenceType === 'every_n_days'
        ? Math.min(365, Math.max(1, Number(draftIntervalInput) || 1))
        : defaultIntervalForCadence(draftTask.cadenceType);
    const normalizedTask: TaskDefinition = {
      ...draftTask,
      id: normalizedId,
      classCode: chosenClass,
      intervalDays: parsedInterval,
      effortWeight: Math.min(5, Math.max(1, draftTask.effortWeight)),
      label: draftTask.label.trim() || `Task ${normalizedId}`,
    };
    const original = tasks.find((t) => t.id === editingTaskId);
    const structuralChange =
      !original ||
      original.cadenceType !== normalizedTask.cadenceType ||
      original.intervalDays !== normalizedTask.intervalDays ||
      original.effortWeight !== normalizedTask.effortWeight ||
      original.isActive !== normalizedTask.isActive ||
      original.startDate !== normalizedTask.startDate ||
      JSON.stringify(original.allowedWeekdays ?? []) !==
        JSON.stringify(normalizedTask.allowedWeekdays ?? []);

    onSaveTask(normalizedTask, rebalanceOnSave || structuralChange);
    setEditingTaskId(null);
    setDraftTask(null);
    setShowInlineNewCategory(false);
  };

  const tabsBar = (
    <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 pt-2 sm:px-5">
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
            activeTab === 'tasks'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Tag className="h-4 w-4" aria-hidden="true" />
          Tasks ({tasks.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('classes')}
          className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
            activeTab === 'classes'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="h-4 w-4" aria-hidden="true" />
          Categories ({distinctClasses.length})
        </button>
      </div>

      {!isPageMode && (
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenAddTask();
          }}
          className="mb-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Task
        </button>
      )}
    </div>
  );

  const bodyContent =
    activeTab === 'tasks' ? (
      <div className="space-y-4">
        {/* Category filter chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedClassFilter('ALL')}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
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
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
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
                  aria-hidden="true"
                />
                <span>{formatCategoryShortName(cls, code)}</span>
                <span className="opacity-75">({count})</span>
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
              const draftColor =
                classMap.get(draftTask.classCode)?.colorHex ??
                getDefaultClassColor(draftTask.classCode);
              return (
                <form
                  key={task.id}
                  ref={editFormRef}
                  onSubmit={commitTaskEdit}
                  className="space-y-3 rounded-xl border-2 border-indigo-500 bg-indigo-50/30 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                      Editing Task
                    </span>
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

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Task Name
                    </label>
                    <input
                      type="text"
                      value={draftTask.label}
                      onChange={(e) =>
                        setDraftTask({ ...draftTask, label: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-medium focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
                      placeholder="Descriptive task label"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Category
                      </label>
                      {onCreateCategory && !showInlineNewCategory && (
                        <button
                          type="button"
                          onClick={() => setShowInlineNewCategory(true)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          New Category
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-5 w-5 shrink-0 rounded-full border border-slate-200"
                        style={{ backgroundColor: draftColor }}
                        aria-hidden="true"
                      />
                      <select
                        aria-label="Task category"
                        value={draftTask.classCode}
                        onChange={(e) =>
                          setDraftTask({ ...draftTask, classCode: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-medium text-slate-800 focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
                      >
                        {distinctClasses.map((code) => (
                          <option key={code} value={code}>
                            {formatCategoryDisplayName(classMap.get(code), code)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {onCreateCategory && showInlineNewCategory && (
                      <CategoryQuickCreate
                        existingClasses={classes}
                        heading="Create & assign category"
                        submitLabel="Create"
                        onCancel={() => setShowInlineNewCategory(false)}
                        onCreate={async (input) => {
                          const created = await onCreateCategory(input);
                          if (created) {
                            setDraftTask((prev) =>
                              prev ? { ...prev, classCode: created.classCode } : prev,
                            );
                            setShowInlineNewCategory(false);
                          }
                          return created;
                        }}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        How often?
                      </label>
                      <select
                        value={draftTask.cadenceType}
                        onChange={(e) =>
                          handleCadenceChange(e.target.value as CadenceType)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
                      >
                        <option value="every_4_weeks">Every 4 Weeks (28d)</option>
                        <option value="monthly">Calendar Monthly</option>
                        <option value="quarterly">Quarterly (3 Mos)</option>
                        <option value="semi_annual">Semi-Annual (6 Mos)</option>
                        <option value="annual">Annual (Yearly)</option>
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
                          inputMode="numeric"
                          min={1}
                          max={365}
                          value={draftIntervalInput}
                          onChange={(e) => {
                            setDraftIntervalInput(e.target.value);
                            setRebalanceOnSave(true);
                          }}
                          onBlur={() => {
                            const parsed = Math.min(365, Math.max(1, Number(draftIntervalInput) || 1));
                            setDraftIntervalInput(String(parsed));
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Schedule Mode
                      </label>
                      <select
                        value={draftTask.recurrenceMode ?? 'fixed'}
                        onChange={(e) => {
                          setDraftTask({
                            ...draftTask,
                            recurrenceMode: e.target.value as RecurrenceMode,
                          });
                          setRebalanceOnSave(true);
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      >
                        <option value="fixed">Fixed schedule</option>
                        <option value="floating">Floating (after completion)</option>
                      </select>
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
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      >
                        <option value="skip_cycle">
                          Skip cycle &amp; smooth future load
                        </option>
                        <option value="reschedule_soonest">
                          Reschedule replacement soonest
                        </option>
                      </select>
                    </div>
                  </div>

                  {(draftTask.cadenceType === 'monthly' ||
                    draftTask.cadenceType === 'quarterly' ||
                    draftTask.cadenceType === 'semi_annual' ||
                    draftTask.cadenceType === 'annual') && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(draftTask.nthWeekdayRule)}
                          onChange={(e) => {
                            setDraftTask({
                              ...draftTask,
                              nthWeekdayRule: e.target.checked
                                ? { nth: 1, weekday: 6 }
                                : undefined,
                            });
                            setRebalanceOnSave(true);
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        Pin to Nth weekday of month (e.g., 1st Saturday)
                      </label>
                      {draftTask.nthWeekdayRule && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <select
                            aria-label="Which occurrence in month"
                            value={draftTask.nthWeekdayRule.nth}
                            onChange={(e) => {
                              setDraftTask({
                                ...draftTask,
                                nthWeekdayRule: {
                                  ...draftTask.nthWeekdayRule!,
                                  nth: Number(e.target.value) as NthWeekdayRule['nth'],
                                },
                              });
                              setRebalanceOnSave(true);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value={1}>1st</option>
                            <option value={2}>2nd</option>
                            <option value={3}>3rd</option>
                            <option value={4}>4th</option>
                            <option value={-1}>Last</option>
                          </select>
                          <select
                            aria-label="Weekday of month"
                            value={draftTask.nthWeekdayRule.weekday}
                            onChange={(e) => {
                              setDraftTask({
                                ...draftTask,
                                nthWeekdayRule: {
                                  ...draftTask.nthWeekdayRule!,
                                  weekday: Number(e.target.value),
                                },
                              });
                              setRebalanceOnSave(true);
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <option value={0}>Sunday</option>
                            <option value={1}>Monday</option>
                            <option value={2}>Tuesday</option>
                            <option value={3}>Wednesday</option>
                            <option value={4}>Thursday</option>
                            <option value={5}>Friday</option>
                            <option value={6}>Saturday</option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  <EffortWeightPicker
                    value={draftTask.effortWeight}
                    onChange={(weight) => {
                      setDraftTask({ ...draftTask, effortWeight: weight });
                      setRebalanceOnSave(true);
                    }}
                  />

                  <WeekdayRulePicker
                    value={draftTask.allowedWeekdays}
                    onChange={(next) => {
                      setDraftTask({ ...draftTask, allowedWeekdays: next });
                      setRebalanceOnSave(true);
                    }}
                  />

                  <ChecklistEditor
                    items={draftTask.checklist ?? []}
                    onChange={(next: ChecklistItem[]) =>
                      setDraftTask({
                        ...draftTask,
                        checklist: next.length > 0 ? next : undefined,
                      })
                    }
                  />

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={draftTask.notes}
                      onChange={(e) =>
                        setDraftTask({ ...draftTask, notes: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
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

                    <div className="flex w-full items-center gap-2 sm:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTaskId(null);
                          setDraftTask(null);
                          setShowInlineNewCategory(false);
                        }}
                        className="flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none sm:py-1.5"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:flex-none sm:py-1.5"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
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
                className={`flex flex-col gap-3 rounded-xl border border-l-4 p-3.5 transition-colors sm:flex-row sm:items-start sm:justify-between ${
                  task.isActive
                    ? 'border-slate-200 bg-white hover:border-slate-300'
                    : 'border-slate-200 bg-slate-50 opacity-70'
                }`}
                style={{ borderLeftColor: color }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{task.label}</span>
                    <CategoryBadge classMeta={cls} classCode={task.classCode} />
                    {!task.isActive && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Paused
                      </span>
                    )}
                  </div>
                  {task.notes && (
                    <p className="mt-1 text-xs text-slate-600">{task.notes}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>
                      {formatCadenceLabel(
                        task.cadenceType,
                        task.intervalDays,
                        task.nthWeekdayRule,
                        task.recurrenceMode,
                      )}
                    </span>
                    <span>
                      {task.effortWeight} {task.effortWeight === 1 ? 'point' : 'points'}
                    </span>
                    <span>Starts {task.startDate}</span>
                    {task.allowedWeekdays &&
                      task.allowedWeekdays.length > 0 &&
                      task.allowedWeekdays.length < 7 && (
                        <span className="font-medium text-indigo-700">
                          {formatAllowedWeekdaysSummary(task.allowedWeekdays)}
                        </span>
                      )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 sm:border-t-0 sm:pt-0">
                  {onViewTaskHistory && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPageMode) onClose();
                        onViewTaskHistory(task.id);
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      title={`View history for ${task.label}`}
                    >
                      <History className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                      History
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(task)}
                    className="min-h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="ml-auto inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 sm:ml-0"
                    title={`Remove task ${task.label}`}
                    aria-label={`Delete task ${task.id}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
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
          Create categories to group tasks by area of life (like Home, Health, or Work)
          and pick an accent color for quick scanning across every calendar view.
        </p>

        {onCreateCategory && (
          <CategoryQuickCreate
            existingClasses={draftClasses}
            showDescription
            heading="Add a New Category"
            submitLabel="Add Category"
            onCreate={async (input) => {
              const created = await onCreateCategory(input);
              if (created) {
                setDraftClasses((prev) =>
                  prev.some((c) => c.classCode === created.classCode)
                    ? prev
                    : [...prev, created],
                );
              }
              return created;
            }}
          />
        )}

        <div className="space-y-3">
          {distinctClasses.map((code) => {
            const existing = draftClasses.find((c) => c.classCode === code) ?? {
              classCode: code,
              name: `Category ${code}`,
              colorHex: getDefaultClassColor(code),
              description: '',
            };
            const taskCount = tasks.filter((t) => t.classCode === code).length;
            const otherCategories = distinctClasses.filter((c) => c !== code);
            const canDelete =
              Boolean(onDeleteCategory) &&
              (taskCount === 0 || otherCategories.length > 0);
            const isDeleting = deletingClassCode === code;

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
                className="space-y-3 rounded-xl border border-l-4 border-slate-200 bg-white p-4 sm:bg-slate-50/50"
                style={{ borderLeftColor: existing.colorHex }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-slate-200"
                      style={{ backgroundColor: existing.colorHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Category Name
                      </label>
                      <input
                        type="text"
                        aria-label={`Category name for ${formatCategoryDisplayName(existing, code)}`}
                        value={existing.name}
                        onChange={(e) => updateCls({ name: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-medium sm:py-1.5 sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <span className="tabular-nums rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {taskCount} {taskCount === 1 ? 'task' : 'tasks'}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          if (taskCount === 0) {
                            onDeleteCategory?.(code);
                            setDraftClasses((prev) =>
                              prev.filter((c) => c.classCode !== code),
                            );
                          } else {
                            setDeletingClassCode(isDeleting ? null : code);
                            setReassignTargetCode(otherCategories[0] ?? '');
                          }
                        }}
                        aria-label={`Delete category ${formatCategoryDisplayName(existing, code)}`}
                        className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Delete category"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {isDeleting && taskCount > 0 && otherCategories.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs">
                    <p className="font-semibold text-rose-900">
                      Move {taskCount} {taskCount === 1 ? 'task' : 'tasks'} to another
                      category before removing:
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Reassign tasks to category"
                        value={reassignTargetCode}
                        onChange={(e) => setReassignTargetCode(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                      >
                        {otherCategories.map((targetCode) => (
                          <option key={targetCode} value={targetCode}>
                            {formatCategoryDisplayName(
                              classMap.get(targetCode),
                              targetCode,
                            )}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCategory?.(code, reassignTargetCode);
                          setDraftClasses((prev) =>
                            prev.filter((c) => c.classCode !== code),
                          );
                          setDeletingClassCode(null);
                        }}
                        className="inline-flex min-h-8 cursor-pointer items-center rounded-lg bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                      >
                        Move &amp; Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingClassCode(null)}
                        className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  {CLASS_PALETTE.map((hex) => {
                    const selected =
                      existing.colorHex.toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => updateCls({ colorHex: hex })}
                        aria-label={`Set ${formatCategoryDisplayName(existing, code)} color to ${hex}`}
                        aria-pressed={selected}
                        className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white transition-transform ${
                          selected
                            ? 'scale-105 ring-2 ring-indigo-600 ring-offset-1'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      >
                        {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                      </button>
                    );
                  })}
                  <input
                    type="color"
                    aria-label={`Custom color for ${formatCategoryDisplayName(existing, code)}`}
                    value={existing.colorHex}
                    onChange={(e) => updateCls({ colorHex: e.target.value })}
                    className="ml-1 h-7 w-9 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Description
                  </label>
                  <input
                    type="text"
                    value={existing.description}
                    onChange={(e) => updateCls({ description: e.target.value })}
                    placeholder="Optional description..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onSaveClasses(draftClasses)}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 sm:w-auto sm:rounded-lg sm:py-2"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            Save Categories
          </button>
        </div>
      </div>
    );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="Tasks & Categories"
        subtitle="Manage routines, names & colors"
        ariaLabel="Task Labels & Category Manager"
        onBack={onClose}
        noPadding
        headerRight={
          <button
            type="button"
            onClick={onOpenAddTask}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white active:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New
          </button>
        }
      >
        <div className="sticky top-14 z-20">{tabsBar}</div>
        <div className="px-3.5 py-4">{bodyContent}</div>
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      variant="drawer"
      maxWidthClass="max-w-2xl"
    >
      <div className="flex h-dvh flex-col bg-white">
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h1 id={titleId} className="text-lg font-bold text-slate-900">
              Tasks &amp; Categories
            </h1>
            <p className="text-xs text-slate-600">
              Organize routines into custom categories, pick accent colors, and edit
              schedules anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close Task Manager"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="shrink-0">{tabsBar}</div>

        {/* Drawer Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
          {bodyContent}
        </div>
      </div>
    </NativeDialog>
  );
};
