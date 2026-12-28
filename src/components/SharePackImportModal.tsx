import React from 'react';
import { PackagePlus, X } from 'lucide-react';
import { formatCadenceLabel, getDefaultClassColor } from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type { SanitizedRoutinePack } from '../utils/sharePack';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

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
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  if (!pack) return null;

  const classMap = new Map(pack.classes.map((c) => [c.classCode, c]));

  const body = (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">{pack.name}</h2>
        {pack.description && (
          <p className="mt-1 text-xs text-slate-600">{pack.description}</p>
        )}
        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900">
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
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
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

      <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
        {pack.tasks.map((t) => {
          const color =
            classMap.get(t.classCode)?.colorHex ?? getDefaultClassColor(t.classCode);
          return (
            <li key={t.id} className="flex items-start justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                    style={{ backgroundColor: color }}
                  >
                    {t.id}
                  </span>
                  <span className="text-xs font-bold text-slate-900">{t.label}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600">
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
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="Import Routine Pack"
        subtitle={`${pack.tasks.length} tasks`}
        ariaLabel="Preview shared routine pack"
        onBack={onClose}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onApply(pack, 'replace');
                onClose();
              }}
              className="flex-1 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-3 text-xs font-semibold text-slate-700 active:bg-slate-50"
            >
              Replace Schedule
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(pack, 'merge');
                onClose();
              }}
              className="flex-1 cursor-pointer rounded-xl bg-indigo-600 px-3 py-3 text-xs font-semibold text-white active:bg-indigo-700"
            >
              Merge into Schedule
            </button>
          </div>
        }
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          {body}
        </div>
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-lg"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <PackagePlus className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-bold text-slate-900">
            Import Shared Routine Pack
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close pack preview"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">{body}</div>

      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(pack, 'replace');
            onClose();
          }}
          className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Replace Schedule
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(pack, 'merge');
            onClose();
          }}
          className="cursor-pointer rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          Merge into Schedule
        </button>
      </div>
    </NativeDialog>
  );
};
