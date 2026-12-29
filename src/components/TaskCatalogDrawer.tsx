import React from 'react';
import { Check, Save, Trash2, X } from 'lucide-react';
import {
  CLASS_PALETTE,
  extractClassCode,
  formatCategoryDisplayName,
  getDefaultClassColor,
} from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type { ClassMetadata, TaskDefinition } from '../types/schedule';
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
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  const [draftClasses, setDraftClasses] = React.useState<ClassMetadata[]>(classes);
  const [deletingClassCode, setDeletingClassCode] = React.useState<string | null>(null);
  const [reassignTargetCode, setReassignTargetCode] = React.useState<string>('');

  React.useEffect(() => {
    setDraftClasses(classes);
  }, [classes, isOpen]);

  React.useEffect(() => {
    if (!isOpen) {
      setDeletingClassCode(null);
    }
  }, [isOpen]);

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

  const bodyContent = (
    <div className="space-y-4">
      {onCreateCategory && (
        <CategoryQuickCreate
          existingClasses={draftClasses}
          showDescription
          heading="New category"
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
              className="space-y-3 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className="mt-5 h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: existing.colorHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
                      Name
                    </label>
                    <input
                      type="text"
                      aria-label={`Category name for ${formatCategoryDisplayName(existing, code)}`}
                      value={existing.name}
                      onChange={(e) => updateCls({ name: e.target.value })}
                      className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base font-medium sm:py-1.5 sm:text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-6">
                  <span className="tabular-nums rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--rs-ink-secondary)]">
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
                      className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg p-1.5 text-[var(--rs-ink-muted)] hover:bg-[var(--rs-danger-bg)] hover:text-[var(--rs-danger-ink)]"
                      title="Delete category"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {isDeleting && taskCount > 0 && otherCategories.length > 0 && (
                <div className="space-y-2 rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] p-3 text-xs">
                  <p className="font-semibold text-[var(--rs-danger-ink)]">
                    Move {taskCount} {taskCount === 1 ? 'task' : 'tasks'} to another
                    category before removing:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Reassign tasks to category"
                      value={reassignTargetCode}
                      onChange={(e) => setReassignTargetCode(e.target.value)}
                      className="rs-input flex-1 rounded-lg px-2.5 py-2 text-base font-medium sm:py-1.5 sm:text-xs"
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
                      className="rs-btn-danger inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3 py-1 text-xs font-semibold sm:min-h-8"
                    >
                      Move &amp; Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingClassCode(null)}
                      className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1 text-xs font-semibold sm:min-h-8"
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
                      className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-white transition-transform sm:h-6 sm:w-6 ${
                        selected
                          ? 'scale-105 ring-2 ring-[var(--rs-focus-ring)] ring-offset-2 ring-offset-[var(--rs-surface)]'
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
                  className="ml-1 h-7 w-9 cursor-pointer rounded border border-[var(--rs-border-strong)] bg-[var(--rs-surface)] p-0.5"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--rs-ink-secondary)]">
                  Description
                </label>
                <input
                  type="text"
                  value={existing.description}
                  onChange={(e) => updateCls({ description: e.target.value })}
                  placeholder="Optional description..."
                  className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
          className="rs-btn-primary inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold sm:w-auto sm:rounded-lg sm:py-2"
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
        title="Categories"
        subtitle={`${distinctClasses.length} ${distinctClasses.length === 1 ? 'category' : 'categories'}`}
        ariaLabel="Categories"
        onBack={onClose}
      >
        {bodyContent}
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
      <div className="flex h-dvh flex-col bg-[var(--rs-surface)]">
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--rs-border)] px-5 py-4">
          <div>
            <h1 id={titleId} className="text-lg font-semibold text-[var(--rs-ink)]">
              Categories ({distinctClasses.length})
            </h1>
            <p className="text-xs text-[var(--rs-ink-muted)]">
              Group tasks by color across every calendar view.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rs-btn-ghost cursor-pointer rounded-lg p-2"
            aria-label="Close Categories"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
          {bodyContent}
        </div>
      </div>
    </NativeDialog>
  );
};
