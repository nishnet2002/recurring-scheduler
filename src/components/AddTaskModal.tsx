import React from 'react';
import { CalendarPlus, Plus, Sparkles, X } from 'lucide-react';
import {
  defaultIntervalForCadence,
  formatCategoryDisplayName,
  generateNextTaskCode,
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
import { getTodayISO } from '../utils/dates';
import { CategoryQuickCreate } from './CategoryQuickCreate';
import { ChecklistEditor } from './ChecklistEditor';
import { EffortWeightPicker } from './EffortWeightPicker';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';
import { WeekdayRulePicker } from './WeekdayRulePicker';

interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingTasks: TaskDefinition[];
  classes: ClassMetadata[];
  horizonStartDate: string;
  onAddTask: (task: TaskDefinition) => void;
  onCreateCategory?: (input: {
    name: string;
    colorHex?: string;
    description?: string;
  }) => Promise<ClassMetadata | null>;
  asPage?: boolean;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({
  isOpen,
  onClose,
  existingTasks,
  classes,
  horizonStartDate,
  onAddTask,
  onCreateCategory,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();
  const taskNameId = React.useId();
  const categorySelectId = React.useId();
  const shortCodeId = React.useId();

  const defaultClass = classes[0]?.classCode ?? '1';
  const [label, setLabel] = React.useState('');
  const [selectedClassCode, setSelectedClassCode] = React.useState(defaultClass);
  const [showNewCategory, setShowNewCategory] = React.useState(false);
  const [code, setCode] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [cadenceType, setCadenceType] = React.useState<CadenceType>('biweekly');
  const [intervalDaysInput, setIntervalDaysInput] = React.useState('14');
  const [effortWeight, setEffortWeight] = React.useState(1);
  const [skipPolicy, setSkipPolicy] = React.useState<SkipPolicy>('skip_cycle');
  const [allowedWeekdays, setAllowedWeekdays] = React.useState<number[] | undefined>(
    undefined,
  );
  const [recurrenceMode, setRecurrenceMode] = React.useState<RecurrenceMode>('fixed');
  const [nthEnabled, setNthEnabled] = React.useState(false);
  const [nthValue, setNthValue] = React.useState<NthWeekdayRule['nth']>(1);
  const [nthWeekday, setNthWeekday] = React.useState<number>(6);
  const [checklist, setChecklist] = React.useState<ChecklistItem[]>([]);
  const [startDate, setStartDate] = React.useState(getTodayISO());
  const [error, setError] = React.useState('');

  const wasOpenRef = React.useRef(false);
  React.useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setLabel('');
      setSelectedClassCode(classes[0]?.classCode ?? '1');
      setShowNewCategory(false);
      setCode('');
      setNotes('');
      setCadenceType('biweekly');
      setIntervalDaysInput('14');
      setEffortWeight(1);
      setSkipPolicy('skip_cycle');
      setAllowedWeekdays(undefined);
      setRecurrenceMode('fixed');
      setNthEnabled(false);
      setNthValue(1);
      setNthWeekday(6);
      setChecklist([]);
      setStartDate(getTodayISO() >= horizonStartDate ? getTodayISO() : horizonStartDate);
      setError('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, horizonStartDate, classes]);

  if (!isOpen) return null;

  const trimmedLabel = label.trim();
  const chosenClassCode = normalizeClassCode(selectedClassCode || '1', '1');
  const autoCode = generateNextTaskCode(existingTasks, chosenClassCode);
  const normalizedCode = (code.trim() || autoCode).toUpperCase();
  const existingClass = classes.find((c) => c.classCode === chosenClassCode);
  const classColor = existingClass?.colorHex ?? getDefaultClassColor(chosenClassCode);
  const formId = 'add-task-form';

  const supportsNthWeekday =
    cadenceType === 'monthly' ||
    cadenceType === 'quarterly' ||
    cadenceType === 'semi_annual' ||
    cadenceType === 'annual';

  const categoryChoices = Array.from(
    new Map(
      [
        ...classes,
        ...existingTasks.map((t) => ({
          classCode: t.classCode,
          name: `Category ${t.classCode}`,
          colorHex: getDefaultClassColor(t.classCode),
          description: '',
        })),
      ].map((c) => [c.classCode, c]),
    ).values(),
  ).sort((a, b) =>
    formatCategoryDisplayName(a, a.classCode).localeCompare(
      formatCategoryDisplayName(b, b.classCode),
    ),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedLabel && !code.trim()) {
      setError('Enter a task name (e.g., Replace HVAC Filter).');
      return;
    }
    if (existingTasks.some((t) => t.id === normalizedCode)) {
      setError(`Task code "${normalizedCode}" already exists.`);
      return;
    }

    const parsedInterval = Math.min(365, Math.max(1, Number(intervalDaysInput) || 1));
    const cleanedChecklist = checklist
      .map((i) => ({ ...i, text: i.text.trim() }))
      .filter((i) => i.text.length > 0)
      .slice(0, 8);
    onAddTask({
      id: normalizedCode,
      classCode: chosenClassCode,
      label: trimmedLabel || `Task ${normalizedCode}`,
      notes: notes.trim(),
      cadenceType,
      intervalDays:
        cadenceType === 'every_n_days'
          ? parsedInterval
          : defaultIntervalForCadence(cadenceType),
      effortWeight: Math.min(5, Math.max(1, effortWeight)),
      skipPolicy,
      allowedWeekdays,
      recurrenceMode,
      ...(supportsNthWeekday && nthEnabled
        ? { nthWeekdayRule: { nth: nthValue, weekday: nthWeekday } }
        : {}),
      ...(cleanedChecklist.length > 0 ? { checklist: cleanedChecklist } : {}),
      startDate,
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  const formFields = (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      )}

      <div>
        <label htmlFor={taskNameId} className="block text-xs font-semibold text-slate-700">
          Task Name
        </label>
        <input
          id={taskNameId}
          type="text"
          data-autofocus="true"
          value={label}
          onChange={(e) => {
            setLabel(e.target.value);
            setError('');
          }}
          placeholder="e.g., Replace HVAC air filter"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-medium focus:border-indigo-500 focus:outline-none sm:text-sm"
          required
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={categorySelectId}
            className="block text-xs font-semibold text-slate-700"
          >
            Category
          </label>
          {onCreateCategory && !showNewCategory && (
            <button
              type="button"
              onClick={() => setShowNewCategory(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Category
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className="h-6 w-6 shrink-0 rounded-full border border-slate-200"
            style={{ backgroundColor: classColor }}
            aria-hidden="true"
          />
          <select
            id={categorySelectId}
            aria-label="Task category"
            value={chosenClassCode}
            onChange={(e) => setSelectedClassCode(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-sm"
          >
            {categoryChoices.map((c) => (
              <option key={c.classCode} value={c.classCode}>
                {formatCategoryDisplayName(c, c.classCode)}
              </option>
            ))}
          </select>
        </div>

        {onCreateCategory && showNewCategory && (
          <CategoryQuickCreate
            existingClasses={categoryChoices}
            heading="Create & select a category"
            submitLabel="Create"
            onCancel={() => setShowNewCategory(false)}
            onCreate={async (input) => {
              const created = await onCreateCategory(input);
              if (created) {
                setSelectedClassCode(created.classCode);
                setShowNewCategory(false);
              }
              return created;
            }}
          />
        )}
      </div>

      <details className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
        <summary className="cursor-pointer text-xs font-semibold text-slate-600 hover:text-slate-900">
          Advanced: Custom Short Code{' '}
          <span className="font-mono font-normal text-slate-500">(auto: {autoCode})</span>
        </summary>
        <div className="mt-2.5 space-y-1">
          <label htmlFor={shortCodeId} className="block text-xs font-semibold text-slate-700">
            Short Code <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <input
            id={shortCodeId}
            type="text"
            value={code}
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError('');
            }}
            placeholder={`Auto: ${autoCode}`}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-base font-semibold uppercase focus:border-indigo-500 focus:outline-none sm:py-1.5 sm:text-sm"
          />
          <p className="text-[11px] text-slate-500">
            Optional compact ID for search or calendar exports. Leave blank to auto-assign{' '}
            <span className="font-mono">{autoCode}</span>.
          </p>
        </div>
      </details>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            How often?
          </label>
          <select
            value={cadenceType}
            onChange={(e) => {
              const c = e.target.value as CadenceType;
              setCadenceType(c);
              setIntervalDaysInput(String(defaultIntervalForCadence(c)));
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-sm"
          >
            <option value="biweekly">Biweekly (Every 2 Weeks)</option>
            <option value="weekly">Weekly</option>
            <option value="every_4_weeks">Every 4 Weeks (28 days)</option>
            <option value="monthly">Calendar Monthly</option>
            <option value="quarterly">Quarterly (3 Months)</option>
            <option value="semi_annual">Semi-Annual (6 Months)</option>
            <option value="annual">Annual (Yearly)</option>
            <option value="every_n_days">Every N Days</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Effective Start Date
          </label>
          <input
            type="date"
            value={startDate}
            min={horizonStartDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-sm"
            required
          />
        </div>

        {cadenceType === 'every_n_days' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Repeat Every (Days)
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              value={intervalDaysInput}
              onChange={(e) => setIntervalDaysInput(e.target.value)}
              onBlur={() => {
                const parsed = Math.min(365, Math.max(1, Number(intervalDaysInput) || 1));
                setIntervalDaysInput(String(parsed));
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Schedule Mode
          </label>
          <select
            value={recurrenceMode}
            onChange={(e) => setRecurrenceMode(e.target.value as RecurrenceMode)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
          >
            <option value="fixed">Fixed schedule</option>
            <option value="floating">Floating (after completion)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            On Skip Behavior
          </label>
          <select
            value={skipPolicy}
            onChange={(e) => setSkipPolicy(e.target.value as SkipPolicy)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
          >
            <option value="skip_cycle">Skip cycle & smooth load</option>
            <option value="reschedule_soonest">Reschedule soonest</option>
          </select>
        </div>
      </div>

      {supportsNthWeekday && (
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={nthEnabled}
              onChange={(e) => setNthEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Pin to Nth weekday of month (e.g., 1st Saturday)
          </label>
          {nthEnabled && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <select
                aria-label="Which occurrence in month"
                value={nthValue}
                onChange={(e) => setNthValue(Number(e.target.value) as NthWeekdayRule['nth'])}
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
                value={nthWeekday}
                onChange={(e) => setNthWeekday(Number(e.target.value))}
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

      <EffortWeightPicker value={effortWeight} onChange={setEffortWeight} />

      <WeekdayRulePicker value={allowedWeekdays} onChange={setAllowedWeekdays} />

      <ChecklistEditor items={checklist} onChange={setChecklist} />

      <div>
        <label className="block text-xs font-semibold text-slate-700">Notes</label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional details or instructions..."
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-sm"
        />
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <span>
          Dates before <strong>{startDate}</strong> remain frozen. All future unpinned
          tasks from <strong>{startDate}</strong> onward will automatically rebalance to
          prevent bunching and 4-week overlaps.
        </span>
      </div>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="Add task"
        subtitle="New recurring task"
        ariaLabel="Add a task"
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
              type="submit"
              form={formId}
              className="flex-1 cursor-pointer rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-xs active:bg-indigo-700"
            >
              Add task
            </button>
          </div>
        }
      >
        <form id={formId} onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          {formFields}
        </form>
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-lg"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-bold text-slate-900">
            Add a recurring task
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
        {formFields}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Add task
          </button>
        </div>
      </form>
    </NativeDialog>
  );
};
