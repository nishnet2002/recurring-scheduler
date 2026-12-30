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
}

interface YearHeatmapProps {
  occurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  settings: ScheduleSettings;
  selectedWeekStart: string;
  onSelectWeek: (weekStart: string) => void;
}

export const YearHeatmap: React.FC<YearHeatmapProps> = ({
  occurrences,
  tasks,
  settings,
  selectedWeekStart,
  onSelectWeek,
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

      result.push({
        weekIndex: idx++,
        weekStart: ws,
        weekEnd,
        totalTasks,
        totalPoints,
        fourWeekCount,
        completedCount,
        dailyPoints,
      });
    }
    return result;
  }, [occurrences, taskMap, settings]);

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
            Choose a week to jump to it. Color reflects effort against the{' '}
            {settings.weeklyCapacityPoints}-point weekly target.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--rs-ink-secondary)]">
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
                className="inline-block h-2.5 w-2.5 rounded-[2px] border border-black/10"
                style={{ backgroundColor: item.token }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className="snap-x snap-proximity overflow-x-auto overscroll-x-contain pb-1">
        <div className="inline-flex gap-1" role="group" aria-label="Year activity tiles">
          {weeks.map((w) => {
            const isSelected = w.weekStart === selectedWeekStart;

            return (
              <div
                key={w.weekStart}
                className={`flex flex-col gap-1 rounded-[5px] p-0.5 transition-colors ${
                  w.weekIndex % 4 === 1 ? 'snap-start' : ''
                } ${
                  isSelected
                    ? 'bg-[var(--rs-accent-soft)] ring-2 ring-[var(--rs-accent)]'
                    : ''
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
                    <button
                      key={dayIso}
                      type="button"
                      onClick={() => onSelectWeek(w.weekStart)}
                      title={`${formatShortDate(dayIso)} (Week ${w.weekIndex}): ${dp} pts (${visual.label})`}
                      aria-label={`Week ${w.weekIndex}, ${formatShortDate(dayIso)}, ${dp} points, ${visual.label}`}
                      aria-pressed={isSelected}
                      className="h-3 w-3 cursor-pointer rounded-[3px] border border-black/8 transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--rs-focus-ring)]"
                      style={{ backgroundColor: tileColor }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
