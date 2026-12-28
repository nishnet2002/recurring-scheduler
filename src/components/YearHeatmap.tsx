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
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Year at a glance ({weeks.length} weeks)
          </h2>
          <p className="text-xs text-slate-600">
            Choose a week to jump to it. Color shows the planned effort compared with the{' '}
            {settings.weeklyCapacityPoints}-point weekly target.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="font-medium text-slate-700">Load scale:</span>
          {[
            { label: 'Light', color: '#34D399' },
            { label: 'Balanced', color: '#38BDF8' },
            { label: 'Elevated', color: '#FBBF24' },
            { label: 'Heavy', color: '#F43F5E' },
          ].map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs border border-black/10"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1" role="group" aria-label="Year activity tiles">
          {weeks.map((w) => {
            const isSelected = w.weekStart === selectedWeekStart;

            return (
              <div
                key={w.weekStart}
                className={`flex flex-col gap-1 rounded p-0.5 transition-colors ${
                  isSelected ? 'bg-indigo-50 ring-2 ring-indigo-600' : ''
                }`}
              >
                {w.dailyPoints.map((dp, di) => {
                  const dayIso = addDays(w.weekStart, di);
                  const visual = getLoadVisual(dp, settings.dailyCapacityPoints);
                  const tileColor =
                    dp === 0
                      ? 'var(--rs-heat-empty, #F1F5F9)'
                      : dp <= settings.dailyCapacityPoints * 0.5
                        ? '#6EE7B7'
                        : dp <= settings.dailyCapacityPoints
                          ? '#38BDF8'
                          : dp <= settings.dailyCapacityPoints * 1.35
                            ? '#FBBF24'
                            : '#F43F5E';

                  return (
                    <button
                      key={dayIso}
                      type="button"
                      onClick={() => onSelectWeek(w.weekStart)}
                      title={`${formatShortDate(dayIso)} (Week ${w.weekIndex}): ${dp} pts (${visual.label})`}
                      aria-label={`Week ${w.weekIndex}, ${formatShortDate(dayIso)}, ${dp} points, ${visual.label}`}
                      aria-pressed={isSelected}
                      className="h-3 w-3 cursor-pointer rounded-[2px] border border-black/5 transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600"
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
