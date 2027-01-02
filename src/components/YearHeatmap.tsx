import React from 'react';
import type { ScheduleSettings, TaskDefinition, TaskOccurrence } from '../types/schedule';
import { addDays, formatShortDate, getWeekStart } from '../utils/dates';
import { getLoadVisual } from '../utils/loadGradient';
import { isFourWeekOrMonthly } from '../engine/scheduler';

export interface WeekSummary {
  weekIndex: number;
  weekStart: string;
  weekEnd: string;
  totalTasks: number;
  totalPoints: number;
  fourWeekCount: number;
  completedCount: number;
  dailyPoints: number[];
  monthLabel: string;
}

interface YearHeatmapProps {
  occurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  settings: ScheduleSettings;
  selectedWeekStart: string;
  onSelectWeek: (weekStart: string) => void;
  filterControls?: React.ReactNode;
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const YearHeatmap: React.FC<YearHeatmapProps> = ({
  occurrences,
  tasks,
  settings,
  selectedWeekStart,
  onSelectWeek,
  filterControls,
}) => {
  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const weeks = React.useMemo<WeekSummary[]>(() => {
    const horizonStart = settings.horizonStartDate;
    const horizonEnd = addDays(horizonStart, settings.horizonDays - 1);
    const firstWeek = getWeekStart(horizonStart, settings.weekStartsOn);

    const occsByDate = new Map<string, TaskOccurrence[]>();
    for (const occ of occurrences) {
      const list = occsByDate.get(occ.scheduledDate);
      if (list) list.push(occ);
      else occsByDate.set(occ.scheduledDate, [occ]);
    }

    const result: WeekSummary[] = [];
    let idx = 1;
    let lastLabeledMonth = -1;
    for (let ws = firstWeek; ws <= horizonEnd; ws = addDays(ws, 7)) {
      const weekEnd = addDays(ws, 6);
      let totalTasks = 0;
      let totalPoints = 0;
      let fourWeekCount = 0;
      let completedCount = 0;
      const dailyPoints: number[] = [];

      for (let d = 0; d < 7; d++) {
        const dayIso = addDays(ws, d);
        const dayOccs = occsByDate.get(dayIso) ?? [];
        let dayPts = 0;
        for (const o of dayOccs) {
          if (o.status === 'skipped') continue;
          const t = taskMap.get(o.taskId);
          const w = t ? t.effortWeight : 1;
          totalTasks++;
          totalPoints += w;
          dayPts += w;
          if (t && isFourWeekOrMonthly(t)) fourWeekCount++;
          if (o.status === 'completed') completedCount++;
        }
        dailyPoints.push(dayPts);
      }

      const monthIdx = Number(ws.slice(5, 7)) - 1;
      const monthLabel = monthIdx !== lastLabeledMonth ? MONTH_ABBR[monthIdx] : '';
      lastLabeledMonth = monthIdx;

      result.push({
        weekIndex: idx++,
        weekStart: ws,
        weekEnd,
        totalTasks,
        totalPoints,
        fourWeekCount,
        completedCount,
        dailyPoints,
        monthLabel,
      });
    }
    return result;
  }, [occurrences, taskMap, settings]);

  const weekdayAxis =
    settings.weekStartsOn === 0
      ? ['Sun', '', 'Tue', '', 'Thu', '', 'Sat']
      : ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

  return (
    <section
      aria-label="Year-at-a-glance schedule overview"
      className="rs-panel rs-surface-card rounded-2xl p-4 sm:p-5"
    >
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
            Year at a glance ({weeks.length} weeks)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--rs-ink-muted)]">
            Choose a week column to jump to it. Each tile reflects daily effort against
            your {settings.dailyCapacityPoints}-point daily target.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[0.6875rem] text-[var(--rs-ink-secondary)]">
          <span className="font-semibold text-[var(--rs-ink)]">Load scale:</span>
          {[
            { label: 'Free', token: 'var(--rs-heat-0)' },
            { label: 'Light', token: 'var(--rs-heat-1)' },
            { label: 'Balanced', token: 'var(--rs-heat-2)' },
            { label: 'Elevated', token: 'var(--rs-heat-3)' },
            { label: 'Heavy', token: 'var(--rs-heat-4)' },
          ].map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px] border border-[var(--rs-border)]"
                style={{ backgroundColor: item.token }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {filterControls && (
        <div className="mb-3.5 border-t border-[var(--rs-border)] pt-3">
          {filterControls}
        </div>
      )}

      <div className="snap-x snap-proximity overflow-x-auto overscroll-x-contain pb-1">
        <div className="inline-flex items-start gap-2">
          {/* Weekday axis */}
          <div
            aria-hidden="true"
            className="mt-[22px] flex shrink-0 flex-col gap-1 pt-1 text-[0.6875rem] font-medium leading-3 text-[var(--rs-ink-muted)]"
          >
            {weekdayAxis.map((label, idx) => (
              <span key={idx} className="flex h-3 items-center justify-end pr-0.5">
                {label}
              </span>
            ))}
          </div>

          <div
            className="inline-flex gap-0.5"
            role="group"
            aria-label="Year activity tiles"
          >
            {weeks.map((w) => {
              const isSelected = w.weekStart === selectedWeekStart;
              const peakDayPoints = Math.max(0, ...w.dailyPoints);
              const weekVisual = getLoadVisual(
                w.totalPoints,
                settings.weeklyCapacityPoints,
              );

              return (
                <div
                  key={w.weekStart}
                  className={`flex flex-col items-center ${
                    w.weekIndex % 4 === 1 ? 'snap-start' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="mb-1 h-4 text-[0.6875rem] font-semibold leading-4 text-[var(--rs-ink-muted)]"
                  >
                    {w.monthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectWeek(w.weekStart)}
                    aria-pressed={isSelected}
                    aria-label={`Week ${w.weekIndex}, ${formatShortDate(w.weekStart)} to ${formatShortDate(w.weekEnd)}, ${w.totalPoints} points (${weekVisual.label}, peak day ${peakDayPoints} points)`}
                    title={`Week ${w.weekIndex} (${formatShortDate(w.weekStart)} – ${formatShortDate(w.weekEnd)}): ${w.totalPoints} pts total`}
                    className={`flex min-w-6 cursor-pointer flex-col items-center gap-1 rounded-[6px] py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--rs-focus-ring)] ${
                      isSelected
                        ? 'bg-[var(--rs-accent-soft)] ring-2 ring-[var(--rs-accent)]'
                        : 'hover:bg-[var(--rs-surface-subtle)]'
                    }`}
                  >
                    {w.dailyPoints.map((dp, di) => {
                      const dayIso = addDays(w.weekStart, di);
                      const visual = getLoadVisual(dp, settings.dailyCapacityPoints);
                      const tileColor =
                        dp === 0
                          ? 'var(--rs-heat-0)'
                          : dp <= settings.dailyCapacityPoints * 0.5
                            ? 'var(--rs-heat-1)'
                            : dp <= settings.dailyCapacityPoints
                              ? 'var(--rs-heat-2)'
                              : dp <= settings.dailyCapacityPoints * 1.35
                                ? 'var(--rs-heat-3)'
                                : 'var(--rs-heat-4)';

                      return (
                        <span
                          key={dayIso}
                          title={`${formatShortDate(dayIso)} (Week ${w.weekIndex}): ${dp} pts (${visual.label})`}
                          className="block h-3 w-3 rounded-[3px] border border-[var(--rs-border)]"
                          style={{ backgroundColor: tileColor }}
                          aria-hidden="true"
                        />
                      );
                    })}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <p className="mt-1.5 text-[0.6875rem] text-[var(--rs-ink-muted)] sm:hidden">
        Swipe horizontally to browse all {weeks.length} weeks.
      </p>
    </section>
  );
};
