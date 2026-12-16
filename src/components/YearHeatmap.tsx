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

      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-13 lg:grid-cols-18 xl:grid-cols-26">
        {weeks.map((w) => {
          const visual = getLoadVisual(w.totalPoints, settings.weeklyCapacityPoints);
          const isSelected = w.weekStart === selectedWeekStart;

          return (
            <button
              key={w.weekStart}
              type="button"
              onClick={() => onSelectWeek(w.weekStart)}
              title={`Week ${w.weekIndex} (${formatShortDate(w.weekStart)} – ${formatShortDate(w.weekEnd)}): ${w.totalTasks} tasks • ${w.totalPoints} pts • ${w.fourWeekCount} 4-wk (${visual.label})`}
              aria-label={`Week ${w.weekIndex} starting ${formatShortDate(w.weekStart)}, ${w.totalTasks} tasks, ${w.totalPoints} effort points, load ${visual.label}`}
              aria-pressed={isSelected}
              className={`group relative flex cursor-pointer flex-col justify-between rounded-md border p-1.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                isSelected
                  ? 'border-slate-900 ring-2 ring-indigo-600 ring-offset-1'
                  : 'border-slate-200 hover:border-slate-400'
              }`}
              style={{ backgroundColor: visual.heatCellBg, color: visual.heatCellText }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="tabular-nums text-[10px] font-bold leading-none">
                  W{w.weekIndex}
                </span>
                <span className="tabular-nums text-[10px] font-semibold leading-none opacity-85">
                  {w.totalPoints}p
                </span>
              </div>

              <div className="mt-1.5 flex h-1.5 items-end gap-px">
                {w.dailyPoints.map((dp, di) => {
                  const pct = Math.min(
                    100,
                    Math.round((dp / Math.max(1, settings.dailyCapacityPoints)) * 100),
                  );
                  return (
                    <span
                      key={di}
                      className="flex-1 rounded-t-[1px] bg-slate-900/25"
                      style={{ height: `${Math.max(18, pct)}%` }}
                    />
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
