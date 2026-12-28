import React from 'react';
import { CalendarPlus, Sparkles } from 'lucide-react';
import { STARTER_PACKS, type StarterPackId } from '../data/starterPacks';

interface EmptyScheduleStateProps {
  onAddFirstTask: () => void;
  onSelectStarterPack: (packId: StarterPackId) => void;
}

/**
 * Welcoming clean-slate empty state shown when the user has zero recurring tasks,
 * pairing a direct Add First Task CTA with curated one-click starter packs.
 */
export const EmptyScheduleState: React.FC<EmptyScheduleStateProps> = ({
  onAddFirstTask,
  onSelectStarterPack,
}) => {
  const featuredPacks = STARTER_PACKS.filter((p) => p.id !== 'blank');

  return (
    <section
      aria-label="Empty schedule getting started"
      className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:p-8"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
        <Sparkles className="h-6 w-6" aria-hidden="true" />
      </div>

      <h2 className="mt-3 text-lg font-bold text-slate-900">
        Your schedule is a clean slate
      </h2>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
        Create your first recurring routine or load a curated starter pack—we&apos;ll
        spread every task evenly across the next 365 days without pileups.
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onAddFirstTask}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Add Your First Task
        </button>
      </div>

      <div className="mt-7 border-t border-slate-200 pt-6 text-left">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Or load a Starter Pack
          </h3>
          <span className="text-[11px] text-slate-500">
            Rename, edit, or delete any task afterward
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredPacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => onSelectStarterPack(pack.id)}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                    {pack.name}
                  </span>
                  {pack.badge && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                      {pack.badge}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {pack.tagline}
                </p>
              </div>
              <p className="mt-2.5 truncate text-[11px] font-medium text-slate-500">
                {pack.previewItems.slice(0, 2).join(' · ')}
              </p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
