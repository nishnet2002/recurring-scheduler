import React from 'react';
import { Check, ChevronRight, Layers, Plus, Save, Tag, Trash2, X } from 'lucide-react';
import {
  CLASS_PALETTE,
  extractClassCode,
  formatCadenceLabel,
  formatCategoryDisplayName,
  formatCategoryShortName,
  getDefaultClassColor,
} from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type { ClassMetadata, TaskDefinition } from '../types/schedule';
import { formatAllowedWeekdaysSummary } from '../utils/weekdayRules';
import { CategoryBadge } from './CategoryBadge';
import { CategoryQuickCreate } from './CategoryQuickCreate';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

interface TaskCatalogDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  onSaveClasses: (updatedClasses: ClassMetadata[]) => void;
  onCreateCategory?: (input: {
    name: string;
    colorHex?: string;
    description?: string;
  }) => Promise<ClassMetadata | null>;
  onDeleteCategory?: (classCode: string, reassignToClassCode?: string) => void;
  onOpenAddTask: () => void;
  /** Opens Task Details, where the task can be viewed, edited or deleted. */
  onViewTaskHistory?: (taskId: string) => void;
  initialTab?: 'tasks' | 'classes';
  asPage?: boolean;
}

export const TaskCatalogDrawer: React.FC<TaskCatalogDrawerProps> = ({
  isOpen,
  onClose,
  tasks,
  classes,
  onSaveClasses,
  onCreateCategory,
  onDeleteCategory,
  onOpenAddTask,
  onViewTaskHistory,
  initialTab = 'tasks',
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  const [activeTab, setActiveTab] = React.useState<'tasks' | 'classes'>(initialTab);
  const [selectedClassFilter, setSelectedClassFilter] = React.useState<string>('ALL');
  const [draftClasses, setDraftClasses] = React.useState<ClassMetadata[]>(classes);
  const [deletingClassCode, setDeletingClassCode] = React.useState<string | null>(null);
  const [reassignTargetCode, setReassignTargetCode] = React.useState<string>('');

  React.useEffect(() => {
    setDraftClasses(classes);
  }, [classes, isOpen]);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    } else {
      setDeletingClassCode(null);
    }
  }, [isOpen, initialTab]);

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

  const openTask = (taskId: string) => {
    if (!onViewTaskHistory) return;
    if (!isPageMode) onClose();
    onViewTaskHistory(taskId);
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

        {/* Task Rows: tap a card to open Task Details (view history, edit, delete) */}
        <ul className="space-y-2.5">
          {filteredTasks.map((task) => {
            const cls = classMap.get(task.classCode);
            const color = cls?.colorHex ?? getDefaultClassColor(task.classCode);
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => openTask(task.id)}
                  disabled={!onViewTaskHistory}
                  title={`View history for ${task.label}`}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border border-l-4 p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-default ${
                    task.isActive
                      ? 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      : 'border-slate-200 bg-slate-50 opacity-70'
                  }`}
                  style={{ borderLeftColor: color }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{task.label}</span>
                      <CategoryBadge classMeta={cls} classCode={task.classCode} />
                      {!task.isActive && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Paused
                        </span>
                      )}
                    </span>
                    {task.notes && (
                      <span className="mt-1 block text-xs text-slate-600">{task.notes}</span>
                    )}
                    <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500">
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
                    </span>
                  </span>
                  {onViewTaskHistory && (
                    <ChevronRight
                      className="h-5 w-5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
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
