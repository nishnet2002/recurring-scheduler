import React from 'react';
import { Calendar, CalendarRange, Database, Settings, Sun, Undo2 } from 'lucide-react';
import { formatShortDate } from '../utils/dates';

interface AppHeaderProps {
  appMode: 'today' | 'plan';
  loading?: boolean;
  horizonStartDate?: string;
  horizonEnd?: string;
  horizonDays?: number;
  undoCount?: number;
  latestUndoLabel?: string;
  changesSinceBackup?: number;
  onSwitchMode?: (mode: 'today' | 'plan') => void;
  onUndo?: () => void;
  onOpenSettings?: () => void;
}

/**
 * Shared sticky top application bar used by both the hydration skeleton and
 * the live workspace so header geometry never shifts on load.
 */
export const AppHeader: React.FC<AppHeaderProps> = ({
  appMode,
  loading = false,
  horizonStartDate,
  horizonEnd,
  horizonDays,
  undoCount = 0,
  latestUndoLabel,
  changesSinceBackup = 0,
  onSwitchMode,
  onUndo,
  onOpenSettings,
}) => {
  const modePillClass = (active: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
      active
        ? 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink)] shadow-[var(--rs-shadow-xs)]'
        : 'border-transparent text-[var(--rs-ink-secondary)]'
    }`;

  return (
    <header
      className="sticky top-0 z-30 border-b border-[var(--rs-border)] backdrop-blur-xs"
      style={{ backgroundColor: 'var(--rs-header-glass)' }}
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--rs-accent)] text-[var(--rs-accent-ink)] shadow-[var(--rs-shadow-xs)] sm:h-9 sm:w-9">
            <Calendar className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            {loading ? (
              <span className="sr-only truncate text-base font-semibold tracking-tight text-[var(--rs-ink)] sm:not-sr-only">
                Recurring Schedule
              </span>
            ) : (
              <>
                <h1 className="truncate text-base font-semibold tracking-tight text-[var(--rs-ink)]">
                  <span className="sr-only sm:not-sr-only">Recurring Schedule</span>
                </h1>
                {appMode === 'plan' && horizonStartDate && horizonEnd && horizonDays && (
                  <div className="hidden flex-wrap items-center gap-2 text-xs text-[var(--rs-ink-muted)] lg:flex">
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--rs-success-ink)]">
                      <Database className="h-3 w-3" aria-hidden="true" />
                      Saved in this browser
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatShortDate(horizonStartDate)} – {formatShortDate(horizonEnd)} (
                      {horizonDays}d)
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div
            aria-hidden="true"
            className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-1"
          >
            <span className={modePillClass(appMode === 'today')}>
              <Sun
                className={`h-3.5 w-3.5 ${
                  appMode === 'today' ? 'text-[var(--rs-accent-text)]' : ''
                }`}
              />
              <span>Today</span>
            </span>
            <span className={modePillClass(appMode === 'plan')}>
              <CalendarRange
                className={`h-3.5 w-3.5 ${
                  appMode === 'plan' ? 'text-[var(--rs-accent-text)]' : ''
                }`}
              />
              <span>Plan</span>
            </span>
          </div>
        ) : (
          <nav
            aria-label="App mode"
            className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-1"
          >
            <button
              type="button"
              aria-pressed={appMode === 'today'}
              onClick={() => onSwitchMode?.('today')}
              className={`${modePillClass(appMode === 'today')} cursor-pointer ${
                appMode !== 'today' ? 'hover:text-[var(--rs-ink)]' : ''
              }`}
            >
              <Sun
                className={`h-3.5 w-3.5 ${
                  appMode === 'today' ? 'text-[var(--rs-accent-text)]' : ''
                }`}
                aria-hidden="true"
              />
              <span>Today</span>
            </button>
            <button
              type="button"
              aria-pressed={appMode === 'plan'}
              onClick={() => onSwitchMode?.('plan')}
              className={`${modePillClass(appMode === 'plan')} cursor-pointer ${
                appMode !== 'plan' ? 'hover:text-[var(--rs-ink)]' : ''
              }`}
            >
              <CalendarRange
                className={`h-3.5 w-3.5 ${
                  appMode === 'plan' ? 'text-[var(--rs-accent-text)]' : ''
                }`}
                aria-hidden="true"
              />
              <span>Plan</span>
            </button>
          </nav>
        )}

        {loading ? (
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2" aria-hidden="true">
            <span className="rs-btn-secondary inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg p-2 opacity-50 sm:min-h-9 sm:min-w-9">
              <Settings className="h-4 w-4" />
            </span>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={undoCount === 0}
              onClick={onUndo}
              title={
                undoCount > 0 && latestUndoLabel
                  ? `Undo: ${latestUndoLabel}`
                  : 'Nothing to undo'
              }
              aria-label="Undo last change"
              className={`rs-btn-secondary min-h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:inline-flex sm:min-h-9 sm:min-w-0 sm:px-3 sm:py-2 ${
                undoCount > 0 ? 'inline-flex' : 'hidden'
              }`}
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Undo</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="rs-btn-secondary relative inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg p-2 sm:min-h-9 sm:min-w-9"
              title={
                changesSinceBackup >= 20
                  ? `Settings and backup (${changesSinceBackup} changes since last backup)`
                  : 'Settings and backup'
              }
              aria-label={
                changesSinceBackup >= 20
                  ? `Settings and backup — ${changesSinceBackup} changes since backup`
                  : 'Settings and backup'
              }
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              {changesSinceBackup >= 20 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[var(--rs-surface)] bg-[var(--rs-warning-solid)]"
                />
              )}
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
