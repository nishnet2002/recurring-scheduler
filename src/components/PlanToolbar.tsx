import React from 'react';
import {
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { formatCategoryShortName } from '../data/seedData';
import type {
  CadenceType,
  ClassMetadata,
  OccurrenceStatus,
} from '../types/schedule';
import type { LoadVisual } from '../utils/loadGradient';
import type { PlanTabId } from '../utils/mobileRoute';
import { CategoryCircle } from './CategoryBadge';
import { EffortGauge } from './EffortGauge';
import { PeriodNavBar } from './PeriodNavBar';

export const PLAN_TABS: ReadonlyArray<{ id: PlanTabId; label: string }> = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'overview', label: 'Overview' },
];

export interface ScheduleFilterBarProps {
  classes: ClassMetadata[];
  distinctClasses: string[];
  classFilter: string;
  cadenceFilter: 'ALL' | CadenceType;
  statusFilter: 'ALL' | OccurrenceStatus;
  searchQuery: string;
  planTab: PlanTabId;
  activeFilterCount: number;
  expanded: boolean;
  isMobile: boolean;
  toggleLabel?: string;
  hideToggle?: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onToggleExpanded: () => void;
  onClassFilterChange: (code: string) => void;
  onCadenceFilterChange: (cadence: 'ALL' | CadenceType) => void;
  onStatusFilterChange: (status: 'ALL' | OccurrenceStatus) => void;
  onSearchQueryChange: (query: string) => void;
  onClearFilters: () => void;
}

/**
 * Reusable filter toggle + chip/search/select controls shared between the Plan
 * toolbar (Week/Month/Tasks) and the Overview YearHeatmap section.
 */
export const ScheduleFilterBar: React.FC<ScheduleFilterBarProps> = ({
  classes,
  distinctClasses,
  classFilter,
  cadenceFilter,
  statusFilter,
  searchQuery,
  planTab,
  activeFilterCount,
  expanded,
  isMobile,
  toggleLabel = 'Filters',
  hideToggle = false,
  searchInputRef,
  onToggleExpanded,
  onClassFilterChange,
  onCadenceFilterChange,
  onStatusFilterChange,
  onSearchQueryChange,
  onClearFilters,
}) => (
  <div className="space-y-2.5">
    {!hideToggle && (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
        >
        <SlidersHorizontal
          className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]"
          aria-hidden="true"
        />
        <span>{toggleLabel}</span>
        {activeFilterCount > 0 && (
          <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-accent-ink)]">
            {activeFilterCount}
          </span>
        )}
      </button>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={onClearFilters}
          className="rs-btn-ghost inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1 text-xs font-semibold"
        >
          Clear
        </button>
      )}
      </div>
    )}

    {expanded && (
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--rs-border)] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onClassFilterChange('ALL')}
            className={`min-h-8 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
              classFilter === 'ALL'
                ? 'border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]'
                : 'border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-hover)]'
            }`}
          >
            All categories
          </button>
          {distinctClasses.map((code) => {
            const cls = classes.find((c) => c.classCode === code);
            const active = classFilter === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => onClassFilterChange(code)}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  active
                    ? 'border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]'
                    : 'border-[var(--rs-border)] bg-[var(--rs-surface)] text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)]'
                }`}
              >
                <CategoryCircle classMeta={cls} classCode={code} size="xs" />
                {formatCategoryShortName(cls, code)}
              </button>
            );
          })}
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <div className="relative col-span-2 sm:col-span-1">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--rs-ink-muted)] sm:top-2"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={isMobile ? 'Search tasks' : 'Search tasks (press /)'}
              aria-label="Search tasks"
              className="rs-input w-full rounded-lg py-2 pr-2.5 pl-8 text-base sm:w-48 sm:py-1.5 sm:text-xs"
            />
          </div>

          <select
            aria-label="Filter by frequency"
            value={cadenceFilter}
            onChange={(e) =>
              onCadenceFilterChange(e.target.value as 'ALL' | CadenceType)
            }
            className={`rs-input ${
              planTab === 'tasks' ? 'col-span-2 sm:col-span-1' : ''
            } w-full rounded-lg px-2.5 py-2 text-base font-medium sm:w-auto sm:py-1.5 sm:text-xs`}
          >
            <option value="ALL">All frequencies</option>
            <option value="every_4_weeks">Every 4 Weeks</option>
            <option value="weekly">Weekly</option>
            <option value="biweekly">Biweekly</option>
            <option value="every_n_days">Every N Days</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="semi_annual">Semi-Annual</option>
            <option value="annual">Annual</option>
          </select>

          {planTab !== 'tasks' && (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                onStatusFilterChange(e.target.value as 'ALL' | OccurrenceStatus)
              }
              className="rs-input w-full rounded-lg px-2.5 py-2 text-base font-medium sm:w-auto sm:py-1.5 sm:text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="pending">To do</option>
              <option value="completed">Done</option>
              <option value="skipped">Skipped</option>
            </select>
          )}
        </div>
      </div>
    )}
  </div>
);

interface PlanToolbarProps {
  planTab: PlanTabId;
  tabRefs: React.MutableRefObject<Array<HTMLButtonElement | null>>;
  showPlanPeriodNav: boolean;
  periodLabel: string;
  periodSubtitle: string;
  disablePrevPeriod: boolean;
  disableNextPeriod: boolean;
  activeWorkload: {
    title: string;
    count: number;
    points: number;
    targetPoints: number;
    fourWeekCount: number;
  };
  weekVisual: LoadVisual;
  undoCount: number;
  latestUndoLabel?: string;
  hasToast: boolean;
  filterProps: ScheduleFilterBarProps;
  snapshotStrip?: React.ReactNode;
  onSelectTab: (tab: PlanTabId) => void;
  onTablistKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onAddTask: () => void;
  onOpenCatalog: () => void;
  onRebalance: () => void;
  onPrevPeriod: () => void;
  onToday: () => void;
  onNextPeriod: () => void;
  onUndo: () => void;
}

/**
 * Plan workspace header card: tabs + actions row, period nav + EffortGauge,
 * and (for Week/Month/Tasks) scoped filter controls + PeriodSnapshotStrip.
 * On Overview, filter controls are rendered inside YearHeatmap instead.
 */
export const PlanToolbar: React.FC<PlanToolbarProps> = ({
  planTab,
  tabRefs,
  showPlanPeriodNav,
  periodLabel,
  periodSubtitle,
  disablePrevPeriod,
  disableNextPeriod,
  activeWorkload,
  weekVisual,
  undoCount,
  latestUndoLabel,
  hasToast,
  filterProps,
  snapshotStrip,
  onSelectTab,
  onTablistKeyDown,
  onAddTask,
  onOpenCatalog,
  onRebalance,
  onPrevPeriod,
  onToday,
  onNextPeriod,
  onUndo,
}) => (
  <>
    {/* Row 1: Plan tabs + Planning Actions toolbar */}
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div
        role="tablist"
        aria-label="Schedule view"
        onKeyDown={onTablistKeyDown}
        className="flex w-full flex-nowrap overflow-x-auto rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-1 sm:inline-flex sm:w-auto sm:shrink-0"
      >
        {PLAN_TABS.map((tab, idx) => {
          const selected = planTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelectTab(tab.id)}
              className={`min-h-11 flex-1 shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap sm:min-h-10 sm:flex-none sm:px-4 ${
                selected
                  ? 'bg-[var(--rs-surface)] text-[var(--rs-accent-text)] shadow-[var(--rs-shadow-xs)]'
                  : 'text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onAddTask}
          aria-label="Add task"
          className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold sm:px-3.5"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sm:hidden">Add</span>
          <span className="hidden sm:inline">Add Task</span>
        </button>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold sm:px-3"
        >
          <Layers className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]" aria-hidden="true" />
          <span>Categories</span>
        </button>

        <button
          type="button"
          onClick={onRebalance}
          aria-label="Rebalance upcoming tasks"
          title="Rebalance upcoming tasks"
          className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold sm:px-3"
        >
          <Sparkles className="h-3.5 w-3.5 text-[var(--rs-accent-text)]" aria-hidden="true" />
          <span>Rebalance</span>
        </button>

        {planTab !== 'overview' && (
          <>
            <button
              type="button"
              onClick={filterProps.onToggleExpanded}
              aria-expanded={filterProps.expanded}
              className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold sm:hidden"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]"
                aria-hidden="true"
              />
              <span>Filters</span>
              {filterProps.activeFilterCount > 0 && (
                <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-accent-ink)]">
                  {filterProps.activeFilterCount}
                </span>
              )}
            </button>
            {filterProps.activeFilterCount > 0 && (
              <button
                type="button"
                onClick={filterProps.onClearFilters}
                className="rs-btn-ghost inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2 py-1 text-xs font-semibold sm:hidden"
              >
                Clear
              </button>
            )}
          </>
        )}

        {undoCount > 0 && !hasToast && (
          <button
            type="button"
            onClick={onUndo}
            aria-label={`Undo: ${latestUndoLabel ?? 'last change'}`}
            title={`Undo: ${latestUndoLabel ?? 'last change'}`}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-accent-soft-ink)] hover:bg-[var(--rs-accent-soft-hover)] sm:hidden"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Undo</span>
          </button>
        )}
      </div>
    </div>

    {/* Row 2: Period navigation & inline EffortGauge (Week / Month only) */}
    {showPlanPeriodNav && (
      <div className="flex flex-col gap-2.5 border-t border-[var(--rs-border)] pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:pt-3.5">
        <div className="min-w-0 flex-1">
          <PeriodNavBar
            mode={planTab === 'week' ? 'week' : 'month'}
            label={periodLabel}
            subtitle={periodSubtitle}
            disablePrev={disablePrevPeriod}
            disableNext={disableNextPeriod}
            onPrev={onPrevPeriod}
            onToday={onToday}
            onNext={onNextPeriod}
            hideControlsOnMobile
          />
          {/* Compact mobile inline EffortGauge */}
          <div className="mt-2 flex items-center gap-2.5 sm:hidden">
            <div className="min-w-0 flex-1">
              <EffortGauge
                points={activeWorkload.points}
                capacity={activeWorkload.targetPoints}
                label={activeWorkload.title}
                size="sm"
                maxSegments={10}
              />
            </div>
            <span className="tabular-nums shrink-0 text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
              {activeWorkload.points}/{activeWorkload.targetPoints} pts
            </span>
            <span
              className={`shrink-0 rounded border px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
            >
              {weekVisual.label}
            </span>
          </div>
        </div>

        <div className="hidden w-[272px] shrink-0 flex-col gap-1.5 sm:flex sm:border-l sm:border-[var(--rs-border)] sm:pl-5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--rs-ink-secondary)]">
              {activeWorkload.title}
            </span>
            <span
              className={`rounded border px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none ${weekVisual.badgeBg} ${weekVisual.badgeText} ${weekVisual.badgeBorder}`}
            >
              {weekVisual.label}
            </span>
          </div>
          <EffortGauge
            points={activeWorkload.points}
            capacity={activeWorkload.targetPoints}
            label={activeWorkload.title}
            size="md"
            maxSegments={12}
          />
          <div className="tabular-nums flex justify-between text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
            <span>
              {activeWorkload.count} tasks · {activeWorkload.points}/
              {activeWorkload.targetPoints} pts
            </span>
            <span>{activeWorkload.fourWeekCount} 4-week</span>
          </div>
        </div>
      </div>
    )}

    {/* Filters for Week / Month / Tasks (on Overview, Filters live inside YearHeatmap) */}
    {planTab !== 'overview' && (
      <>
        <div className="hidden border-t border-[var(--rs-border)] pt-3 sm:block">
          <ScheduleFilterBar {...filterProps} />
        </div>
        {filterProps.expanded && (
          <div className="sm:hidden">
            <ScheduleFilterBar {...filterProps} hideToggle />
          </div>
        )}
      </>
    )}

    {snapshotStrip}
  </>
);
