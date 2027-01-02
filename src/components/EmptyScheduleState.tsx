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
      className="rs-panel rs-surface-card rounded-2xl p-6 text-center sm:p-10"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]">
        <Sparkles className="h-6 w-6" aria-hidden="true" />
      </div>

      <h2 className="mt-4 text-xl font-semibold tracking-tight text-[var(--rs-ink)]">
        Your schedule is a clean slate
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--rs-ink-secondary)]">
        Create your first recurring routine or load a curated starter pack—we&apos;ll
        spread every task evenly across the next 365 days without pileups.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={onAddFirstTask}
          className="rs-btn-primary inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          Add Your First Task
        </button>
      </div>

      <div className="mt-8 border-t border-[var(--rs-border)] pt-6 text-left">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--rs-ink-muted)]">
            Or load a Starter Pack
          </h3>
          <span className="text-xs text-[var(--rs-ink-muted)]">
            Rename, edit, or delete any task afterward
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {featuredPacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => onSelectStarterPack(pack.id)}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-4 text-left transition-colors hover:border-[var(--rs-accent-soft-border)] hover:bg-[var(--rs-accent-soft)]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--rs-ink)] group-hover:text-[var(--rs-accent-text)]">
                    {pack.name}
                  </span>
                  {pack.badge && (
                    <span className="rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-accent-soft-ink)]">
                      {pack.badge}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                  {pack.tagline}
                </p>
              </div>
              <p className="mt-3 truncate text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
                {pack.previewItems.slice(0, 2).join(' · ')}
              </p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
