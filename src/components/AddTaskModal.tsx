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
import { isValidTaskCode, sanitizeDisplayText } from '../utils/textSafety';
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

  const trimmedLabel = sanitizeDisplayText(label);
  const chosenClassCode = normalizeClassCode(selectedClassCode || '1', '1');
  const autoCode = generateNextTaskCode(existingTasks, chosenClassCode);
  const rawCustomCode = code.trim();
  const hasInvalidCustomCode = rawCustomCode.length > 0 && !isValidTaskCode(rawCustomCode);
  const normalizedCode = (rawCustomCode || autoCode).toUpperCase();
  const existingClass = classes.find((c) => c.classCode === chosenClassCode);
  const classColor = existingClass?.colorHex ?? getDefaultClassColor(chosenClassCode);
  const formId = 'add-task-form';
  const shortCodeErrorId = `${shortCodeId}-error`;

  const supportsNthWeekday =
    cadenceType === 'monthly' ||
    cadenceType === 'quarterly' ||
    cadenceType === 'semi_annual' ||
    cadenceType === 'annual';

  const categoryChoices = Array.from(
    new Map(
      [
        ...existingTasks.map((t) => ({
          classCode: t.classCode,
          name: `Category ${t.classCode}`,
          colorHex: getDefaultClassColor(t.classCode),
          description: '',
        })),
        ...classes,
      ].map((c) => [c.classCode, c]),
    ).values(),
  ).sort((a, b) =>
    formatCategoryDisplayName(a, a.classCode).localeCompare(
      formatCategoryDisplayName(b, b.classCode),
    ),
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedLabel && !rawCustomCode) {
      setError('Enter a task name (e.g., Replace HVAC Filter).');
      return;
    }
    if (hasInvalidCustomCode) {
      setError(
        'Short code must use letters A–Z, numbers 0–9, - or _ (no spaces, emojis, or __). Emojis are welcome in Task Name, Notes, and Checklists.',
      );
      return;
    }
    if (existingTasks.some((t) => t.id === normalizedCode)) {
      setError(`Task code "${normalizedCode}" already exists.`);
      return;
    }

    const parsedInterval = Math.min(365, Math.max(1, Number(intervalDaysInput) || 1));
    const cleanedChecklist = checklist
      .map((i) => ({ ...i, text: sanitizeDisplayText(i.text) }))
      .filter((i) => i.text.length > 0)
      .slice(0, 8);
    onAddTask({
      id: normalizedCode,
      classCode: chosenClassCode,
      label: trimmedLabel || `Task ${normalizedCode}`,
      notes: sanitizeDisplayText(notes, { multiline: true }),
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
          className="rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--rs-danger-ink)]"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor={taskNameId}
          className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
        >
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
          className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base font-medium sm:text-sm"
          required
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={categorySelectId}
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Category
          </label>
          {onCreateCategory && !showNewCategory && (
            <button
              type="button"
              onClick={() => setShowNewCategory(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-[var(--rs-accent-text)] hover:bg-[var(--rs-accent-soft)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Category
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className="h-6 w-6 shrink-0 rounded-full ring-1 ring-black/10"
            style={{ backgroundColor: classColor }}
            aria-hidden="true"
          />
          <select
            id={categorySelectId}
            aria-label="Task category"
            value={chosenClassCode}
            onChange={(e) => setSelectedClassCode(e.target.value)}
            className="rs-input w-full rounded-lg px-3 py-2 text-base sm:text-sm"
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
            heading="New category"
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

      <details className="rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-3 py-2">
        <summary className="cursor-pointer text-xs font-semibold text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]">
          Advanced: Custom Short Code{' '}
          <span className="font-mono font-normal text-[var(--rs-ink-muted)]">
            (auto: {autoCode})
          </span>
        </summary>
        <div className="mt-2.5 space-y-1">
          <label
            htmlFor={shortCodeId}
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Short Code{' '}
            <span className="font-normal text-[var(--rs-ink-muted)]">(optional)</span>
          </label>
          <input
            id={shortCodeId}
            type="text"
            value={code}
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={hasInvalidCustomCode}
            aria-describedby={hasInvalidCustomCode ? shortCodeErrorId : undefined}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError('');
            }}
            placeholder={`Auto: ${autoCode}`}
            className={`rs-input w-full rounded-lg px-3 py-2 font-mono text-base font-semibold uppercase sm:py-1.5 sm:text-sm ${
              hasInvalidCustomCode ? 'border-[var(--rs-danger-border)]' : ''
            }`}
          />
          {hasInvalidCustomCode && (
            <p
              id={shortCodeErrorId}
              role="alert"
              className="text-[11px] font-medium text-[var(--rs-danger-ink)]"
            >
              Short code must use letters A–Z, numbers 0–9, - or _ (no spaces, emojis, or __).
              Emojis are welcome in Task Name, Notes, and Checklists.
            </p>
          )}
          <p className="text-[11px] text-[var(--rs-ink-muted)]">
            Optional compact ID for search or calendar exports. Leave blank to auto-assign{' '}
            <span className="font-mono">{autoCode}</span>.
          </p>
        </div>
      </details>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
            How often?
          </label>
          <select
            value={cadenceType}
            onChange={(e) => {
              const c = e.target.value as CadenceType;
              setCadenceType(c);
              setIntervalDaysInput(String(defaultIntervalForCadence(c)));
            }}
            className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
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
          <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
            Effective Start Date
          </label>
          <input
            type="date"
            value={startDate}
            min={horizonStartDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
            required
          />
        </div>

        {cadenceType === 'every_n_days' && (
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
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
              className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
            Schedule Mode
          </label>
          <select
            value={recurrenceMode}
            onChange={(e) => setRecurrenceMode(e.target.value as RecurrenceMode)}
            className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
          >
            <option value="fixed">Fixed schedule</option>
            <option value="floating">Floating (after completion)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
            On Skip Behavior
          </label>
          <select
            value={skipPolicy}
            onChange={(e) => setSkipPolicy(e.target.value as SkipPolicy)}
            className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
          >
            <option value="skip_cycle">Skip cycle &amp; smooth load</option>
            <option value="reschedule_soonest">Reschedule soonest</option>
          </select>
        </div>
      </div>

      {supportsNthWeekday && (
        <div className="rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--rs-ink-secondary)]">
            <input
              type="checkbox"
              checked={nthEnabled}
              onChange={(e) => setNthEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--rs-border-strong)]"
            />
            Pin to Nth weekday of month (e.g., 1st Saturday)
          </label>
          {nthEnabled && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <select
                aria-label="Which occurrence in month"
                value={nthValue}
                onChange={(e) => setNthValue(Number(e.target.value) as NthWeekdayRule['nth'])}
                className="rs-input rounded-lg px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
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
                className="rs-input rounded-lg px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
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
        <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
          Notes
        </label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional details or instructions..."
          className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] p-3 text-xs text-[var(--rs-accent-soft-ink)]">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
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
        ariaLabel="Add a task"
        onBack={onClose}
        footer={
          <button
            type="submit"
            form={formId}
            className="rs-btn-primary w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold"
          >
            Add task
          </button>
        }
      >
        <form id={formId} onSubmit={handleSubmit} className="rs-panel rounded-xl p-4">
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
      align="top"
    >
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-5 w-5 text-[var(--rs-accent-text)]" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-semibold text-[var(--rs-ink)]">
            Add a recurring task
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rs-btn-ghost cursor-pointer rounded-lg p-1.5"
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
            className="rs-btn-secondary cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rs-btn-primary cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold"
          >
            Add task
          </button>
        </div>
      </form>
    </NativeDialog>
  );
};
