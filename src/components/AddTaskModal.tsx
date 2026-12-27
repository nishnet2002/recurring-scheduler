import React from 'react';
import { CalendarPlus, Sparkles, X } from 'lucide-react';
import {
  defaultIntervalForCadence,
  extractClassCode,
  getDefaultClassColor,
} from '../data/seedData';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  CadenceType,
  ClassMetadata,
  SkipPolicy,
  TaskDefinition,
} from '../types/schedule';
import { getTodayISO } from '../utils/dates';
import { EffortWeightPicker } from './EffortWeightPicker';
import { MobilePageShell } from './MobilePageShell';
import { WeekdayRulePicker } from './WeekdayRulePicker';

interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingTasks: TaskDefinition[];
  classes: ClassMetadata[];
  horizonStartDate: string;
  onAddTask: (task: TaskDefinition) => void;
  asPage?: boolean;
}

export const AddTaskModal: React.FC<AddTaskModalProps> = ({
  isOpen,
  onClose,
  existingTasks,
  classes,
  horizonStartDate,
  onAddTask,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  useBodyScrollLock(isOpen && !isPageMode);

  const [code, setCode] = React.useState('');
  const [label, setLabel] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [cadenceType, setCadenceType] = React.useState<CadenceType>('biweekly');
  const [intervalDaysInput, setIntervalDaysInput] = React.useState('14');
  const [effortWeight, setEffortWeight] = React.useState(1);
  const [skipPolicy, setSkipPolicy] = React.useState<SkipPolicy>('skip_cycle');
  const [allowedWeekdays, setAllowedWeekdays] = React.useState<number[] | undefined>(
    undefined,
  );
  const [startDate, setStartDate] = React.useState(getTodayISO());
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    if (isOpen) {
      setCode('');
      setLabel('');
      setNotes('');
      setCadenceType('biweekly');
      setIntervalDaysInput('14');
      setEffortWeight(1);
      setSkipPolicy('skip_cycle');
      setAllowedWeekdays(undefined);
      setStartDate(getTodayISO() >= horizonStartDate ? getTodayISO() : horizonStartDate);
      setError('');
    }
  }, [isOpen, horizonStartDate]);

  if (!isOpen) return null;

  const normalizedCode = code.trim().toUpperCase();
  const derivedClass = extractClassCode(normalizedCode || '1');
  const existingClass = classes.find((c) => c.classCode === derivedClass);
  const classColor = existingClass?.colorHex ?? getDefaultClassColor(derivedClass);
  const formId = 'add-task-form';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedCode) {
      setError('Task code is required (e.g., 1F1 or 2EB).');
      return;
    }
    if (existingTasks.some((t) => t.id === normalizedCode)) {
      setError(`Task code "${normalizedCode}" already exists.`);
      return;
    }

    const parsedInterval = Math.min(90, Math.max(1, Number(intervalDaysInput) || 1));
    onAddTask({
      id: normalizedCode,
      classCode: derivedClass,
      label: label.trim() || `Task ${normalizedCode}`,
      notes: notes.trim(),
      cadenceType,
      intervalDays:
        cadenceType === 'every_n_days'
          ? parsedInterval
          : defaultIntervalForCadence(cadenceType),
      effortWeight: Math.min(5, Math.max(1, effortWeight)),
      skipPolicy,
      allowedWeekdays,
      startDate,
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  const formFields = (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Task Code (First char = Category)
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError('');
              }}
              placeholder="e.g., 1F1, 2E1"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-semibold uppercase focus:border-indigo-500 focus:outline-none sm:text-sm"
              required
            />
            <span
              className="shrink-0 rounded-md px-2 py-1.5 text-xs font-bold text-white"
              style={{ backgroundColor: classColor }}
              title="Auto-derived category from first character"
            >
              Category {derivedClass}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Task Label / Name
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g., Biweekly Sensor Calibration"
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:border-indigo-500 focus:outline-none sm:text-sm"
          />
        </div>
      </div>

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
              max={90}
              value={intervalDaysInput}
              onChange={(e) => setIntervalDaysInput(e.target.value)}
              onBlur={() => {
                const parsed = Math.min(90, Math.max(1, Number(intervalDaysInput) || 1));
                setIntervalDaysInput(String(parsed));
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
            />
          </div>
        )}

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

      <EffortWeightPicker value={effortWeight} onChange={setEffortWeight} />

      <WeekdayRulePicker value={allowedWeekdays} onChange={setAllowedWeekdays} />

      <div>
        <label className="block text-xs font-semibold text-slate-700">Notes</label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional checklist or instructions..."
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/45 p-2 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add a task"
    >
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              Add a recurring task
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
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
      </div>
    </div>
  );
};
