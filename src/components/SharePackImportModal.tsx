import React from 'react';
import { PackagePlus } from 'lucide-react';
import { formatCadenceLabel, getDefaultClassColor } from '../data/seedData';
import type { SanitizedRoutinePack } from '../utils/sharePack';
import { ResponsiveOverlay } from './ResponsiveOverlay';

interface SharePackImportModalProps {
  pack: SanitizedRoutinePack | null;
  onClose: () => void;
  onApply: (pack: SanitizedRoutinePack, mode: 'merge' | 'replace') => void;
  asPage?: boolean;
}

export const SharePackImportModal: React.FC<SharePackImportModalProps> = ({
  pack,
  onClose,
  onApply,
  asPage,
}) => {
  if (!pack) return null;

  const classMap = new Map(pack.classes.map((c) => [c.classCode, c]));

  return (
    <ResponsiveOverlay
      isOpen
      onClose={onClose}
      title="Import Shared Routine Pack"
      mobileTitle="Import Routine Pack"
      mobileSubtitle={`${pack.tasks.length} ${pack.tasks.length === 1 ? 'task' : 'tasks'}`}
      ariaLabel="Preview shared routine pack"
      closeButtonLabel="Close pack preview"
      headerIcon={
        <PackagePlus
          className="h-5 w-5 text-[var(--rs-accent-text)]"
          aria-hidden="true"
        />
      }
      maxWidthClass="max-w-lg"
      asPage={asPage}
      mobileFooter={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onApply(pack, 'replace');
              onClose();
            }}
            className="rs-btn-secondary flex-1 cursor-pointer rounded-xl px-3 py-3 text-xs font-semibold"
          >
            Replace Schedule
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(pack, 'merge');
              onClose();
            }}
            className="rs-btn-primary flex-1 cursor-pointer rounded-xl px-3 py-3 text-xs font-semibold"
          >
            Merge into Schedule
          </button>
        </div>
      }
      footer={
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rs-btn-secondary cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(pack, 'replace');
              onClose();
            }}
            className="rs-btn-secondary cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            Replace Schedule
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(pack, 'merge');
              onClose();
            }}
            className="rs-btn-primary cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            Merge into Schedule
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--rs-ink)]">{pack.name}</h2>
          {pack.description && (
            <p className="mt-1 text-xs text-[var(--rs-ink-secondary)]">
              {pack.description}
            </p>
          )}
          <p className="mt-2 rounded-lg border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-3 py-2 text-[0.6875rem] text-[var(--rs-success-ink)]">
            Sanitized routine preset — contains {pack.tasks.length}{' '}
            {pack.tasks.length === 1 ? 'task' : 'tasks'} with zero personal completion
            history or vacation dates.
          </p>
        </div>

        {pack.classes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {pack.classes.map((cls) => (
              <span
                key={cls.classCode}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-ink-secondary)]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: cls.colorHex }}
                  aria-hidden="true"
                />
                {cls.name}
              </span>
            ))}
          </div>
        )}

        <ul className="max-h-72 divide-y divide-[var(--rs-border)] overflow-y-auto rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
          {pack.tasks.map((t) => {
            const color =
              classMap.get(t.classCode)?.colorHex ?? getDefaultClassColor(t.classCode);
            return (
              <li
                key={t.id}
                className="flex items-start justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
                      {t.id}
                    </span>
                    <span className="text-xs font-semibold text-[var(--rs-ink)]">
                      {t.label}
                    </span>
                  </div>
                  <p className="mt-0.5 pl-4 text-[0.6875rem] text-[var(--rs-ink-muted)]">
                    {formatCadenceLabel(
                      t.cadenceType,
                      t.intervalDays,
                      t.nthWeekdayRule,
                      t.recurrenceMode,
                    )}{' '}
                    · {t.effortWeight} pt{t.effortWeight === 1 ? '' : 's'}
                    {t.checklist && t.checklist.length > 0
                      ? ` · ${t.checklist.length} steps`
                      : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </ResponsiveOverlay>
  );
};
