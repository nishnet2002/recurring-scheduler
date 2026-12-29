import React from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import {
  defaultIntervalForCadence,
  extractClassCode,
  formatCategoryDisplayName,
  getDefaultClassColor,
  normalizeClassCode,
} from '../data/seedData';
import type {
  CadenceType,
  ChecklistItem,
  ClassMetadata,
  NthWeekdayRule,
  RecurrenceMode,
  SkipPolicy,
  TaskDefinition,
} from '../types/schedule';
import { CategoryQuickCreate } from './CategoryQuickCreate';
import { ChecklistEditor } from './ChecklistEditor';
import { EffortWeightPicker } from './EffortWeightPicker';
import { WeekdayRulePicker } from './WeekdayRulePicker';

interface TaskEditFormProps {
  task: TaskDefinition;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  onSave: (updated: TaskDefinition, rebalanceFuture: boolean) => void;
  onCancel: () => void;
  onDelete?: (taskId: string) => void;
  onCreateCategory?: (input: {
    name: string;
    colorHex?: string;
    description?: string;
  }) => Promise<ClassMetadata | null>;
}

const NTH_CADENCES: CadenceType[] = ['monthly', 'quarterly', 'semi_annual', 'annual'];

/**
 * Full task editor (name, category, cadence, effort, weekdays, checklist, notes).
 * Rendered inline inside Task Details so viewing, editing and deleting a task all
 * happen in one place.
 */
export const TaskEditForm: React.FC<TaskEditFormProps> = ({
  task,
  tasks,
  classes,
  onSave,
  onCancel,
  onDelete,
  onCreateCategory,
}) => {
  const [draftTask, setDraftTask] = React.useState<TaskDefinition>({ ...task });
  const [draftIntervalInput, setDraftIntervalInput] = React.useState(
    String(task.intervalDays),
  );
  const [rebalanceOnSave, setRebalanceOnSave] = React.useState(false);
  const [showInlineNewCategory, setShowInlineNewCategory] = React.useState(false);
  const fieldIdPrefix = React.useId();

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

  const draftColor =
    classMap.get(draftTask.classCode)?.colorHex ??
    getDefaultClassColor(draftTask.classCode);

  const handleCadenceChange = (cadence: CadenceType) => {
    const nextInterval = defaultIntervalForCadence(cadence);
    setDraftTask({
      ...draftTask,
      cadenceType: cadence,
      intervalDays: nextInterval,
      ...(NTH_CADENCES.includes(cadence) ? {} : { nthWeekdayRule: undefined }),
    });
    setDraftIntervalInput(String(nextInterval));
    setRebalanceOnSave(true);
  };

  const commitTaskEdit = (e: React.FormEvent) => {
    e.preventDefault();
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
    const original = tasks.find((t) => t.id === task.id);
    const structuralChange =
      !original ||
      original.cadenceType !== normalizedTask.cadenceType ||
      original.intervalDays !== normalizedTask.intervalDays ||
      original.effortWeight !== normalizedTask.effortWeight ||
      original.isActive !== normalizedTask.isActive ||
      original.startDate !== normalizedTask.startDate ||
      JSON.stringify(original.allowedWeekdays ?? []) !==
        JSON.stringify(normalizedTask.allowedWeekdays ?? []);

    onSave(normalizedTask, rebalanceOnSave || structuralChange);
  };

  const id = (suffix: string) => `${fieldIdPrefix}-${suffix}`;

  return (
    <form
      onSubmit={commitTaskEdit}
      aria-label={`Edit ${task.label}`}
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
        <label htmlFor={id('label')} className="block text-xs font-semibold text-slate-700">
          Task Name
        </label>
        <input
          id={id('label')}
          type="text"
          value={draftTask.label}
          onChange={(e) => setDraftTask({ ...draftTask, label: e.target.value })}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-medium focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
          placeholder="Descriptive task label"
          required
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={id('category')}
            className="block text-xs font-semibold text-slate-700"
          >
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
            id={id('category')}
            aria-label="Task category"
            value={draftTask.classCode}
            onChange={(e) => setDraftTask({ ...draftTask, classCode: e.target.value })}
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
                setDraftTask((prev) => ({ ...prev, classCode: created.classCode }));
                setShowInlineNewCategory(false);
              }
              return created;
            }}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={id('cadence')} className="block text-xs font-semibold text-slate-700">
            How often?
          </label>
          <select
            id={id('cadence')}
            value={draftTask.cadenceType}
            onChange={(e) => handleCadenceChange(e.target.value as CadenceType)}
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
            <label
              htmlFor={id('interval')}
              className="block text-xs font-semibold text-slate-700"
            >
              Interval Days
            </label>
            <input
              id={id('interval')}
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
          <label htmlFor={id('mode')} className="block text-xs font-semibold text-slate-700">
            Schedule Mode
          </label>
          <select
            id={id('mode')}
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
          <label htmlFor={id('skip')} className="block text-xs font-semibold text-slate-700">
            Default Skip Policy
          </label>
          <select
            id={id('skip')}
            value={draftTask.skipPolicy}
            onChange={(e) =>
              setDraftTask({ ...draftTask, skipPolicy: e.target.value as SkipPolicy })
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:py-1.5 sm:text-sm"
          >
            <option value="skip_cycle">Skip cycle &amp; smooth future load</option>
            <option value="reschedule_soonest">Reschedule replacement soonest</option>
          </select>
        </div>
      </div>

      {NTH_CADENCES.includes(draftTask.cadenceType) && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={Boolean(draftTask.nthWeekdayRule)}
              onChange={(e) => {
                setDraftTask({
                  ...draftTask,
                  nthWeekdayRule: e.target.checked ? { nth: 1, weekday: 6 } : undefined,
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
        <label htmlFor={id('notes')} className="block text-xs font-semibold text-slate-700">
          Notes
        </label>
        <textarea
          id={id('notes')}
          rows={2}
          value={draftTask.notes}
          onChange={(e) => setDraftTask({ ...draftTask, notes: e.target.value })}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
        />
      </div>

      <label className="inline-flex cursor-pointer items-center gap-1.5 pt-1 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={rebalanceOnSave}
          onChange={(e) => setRebalanceOnSave(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-indigo-600"
        />
        Adjust upcoming tasks to keep days balanced
      </label>

      <div className="flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-3">
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(task.id)}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 sm:py-1.5"
            aria-label={`Delete task ${task.label}`}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-9 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:py-1.5"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:py-1.5"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Task
          </button>
        </div>
      </div>
    </form>
  );
};
