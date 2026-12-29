import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lightbulb,
  Share2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { analyzeScheduleBottlenecks } from '../utils/bottleneckAdvisor';
import { computeOverviewTrends } from '../utils/scheduleInsights';
import {
  buildSanitizedRoutinePack,
  decodeSharePackFromString,
  encodeSharePackToUrl,
  type SanitizedRoutinePack,
} from '../utils/sharePack';

interface OverviewInsightsPanelProps {
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings;
  todayIso: string;
  onApplyAdvisorPatch: (patch: {
    taskId: string;
    allowedWeekdays?: number[];
    effortWeight?: number;
  }) => void;
  onSelectTask: (taskId: string) => void;
  onOpenPackPreview: (pack: SanitizedRoutinePack) => void;
}

export const OverviewInsightsPanel: React.FC<OverviewInsightsPanelProps> = ({
  tasks,
  classes,
  occurrences,
  settings,
  todayIso,
  onApplyAdvisorPatch,
  onSelectTask,
  onOpenPackPreview,
}) => {
  const [packName, setPackName] = React.useState('My Recurring Routine');
  const [packDescription, setPackDescription] = React.useState(
    'A balanced recurring schedule shared without personal completion history.',
  );
  const [copyFeedback, setCopyFeedback] = React.useState('');
  const [copyOk, setCopyOk] = React.useState<boolean | null>(null);
  const [pasteInput, setPasteInput] = React.useState('');
  const [shareError, setShareError] = React.useState('');
  const lastCopyRef = React.useRef('');
  const copyTimerRef = React.useRef<number | null>(null);
  const packFileInputRef = React.useRef<HTMLInputElement>(null);

  const packNameId = React.useId();
  const packDescId = React.useId();
  const pasteInputId = React.useId();

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const suggestions = React.useMemo(
    () => analyzeScheduleBottlenecks({ tasks, occurrences, settings, todayIso }),
    [tasks, occurrences, settings, todayIso],
  );

  const trends = React.useMemo(
    () => computeOverviewTrends({ tasks, occurrences, settings, todayIso }),
    [tasks, occurrences, settings, todayIso],
  );

  const maxWeekdayPts = Math.max(
    settings.dailyCapacityPoints,
    ...trends.weekdays.map((w) => w.avgPoints),
    1,
  );

  const announceCopy = (ok: boolean) => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    let msg = ok ? 'Copied link' : 'Copy failed';
    if (msg === lastCopyRef.current) msg += '\u00A0';
    lastCopyRef.current = msg;
    setCopyOk(ok);
    setCopyFeedback(msg);
    copyTimerRef.current = window.setTimeout(() => {
      setCopyOk(null);
      setCopyFeedback('');
    }, 2400);
  };

  const buildCurrentPack = () =>
    buildSanitizedRoutinePack({
      name: packName,
      description: packDescription,
      classes,
      tasks,
      settings,
    });

  const handleCopyShareLink = async () => {
    setShareError('');
    try {
      const url = encodeSharePackToUrl(buildCurrentPack());
      await navigator.clipboard.writeText(url);
      announceCopy(true);
    } catch {
      announceCopy(false);
    }
  };

  const handleDownloadPack = () => {
    setShareError('');
    const pack = buildCurrentPack();
    const slug = pack.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'routine-pack';
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.rspack.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenPastedPack = () => {
    setShareError('');
    try {
      const pack = decodeSharePackFromString(pasteInput);
      setPasteInput('');
      onOpenPackPreview(pack);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : 'Could not parse routine pack link.',
      );
    }
  };

  const handleImportPackFile = async (file: File) => {
    setShareError('');
    try {
      const text = await file.text();
      const pack = decodeSharePackFromString(text);
      onOpenPackPreview(pack);
    } catch (err) {
      setShareError(
        err instanceof Error ? err.message : 'Could not import routine pack file.',
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Smart Bottleneck Advisor */}
      <section
        aria-label="Smart Bottleneck Advisor"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">Smart Bottleneck Advisor</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
            {trends.currentStreakWeeks > 0
              ? `${trends.currentStreakWeeks}-week streak`
              : `${trends.overallCompletionPct}% overall`}
          </span>
        </div>

        {suggestions.length === 0 ? (
          <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              No recurring bottlenecks detected right now. Keep completing tasks and
              suggestions will appear automatically if friction builds up.
            </span>
          </div>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {suggestions.map((s) => (
              <li
                key={s.id}
                className={`flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between ${
                  s.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-indigo-200 bg-indigo-50/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    {s.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                    )}
                    {s.taskId ? (
                      <button
                        type="button"
                        onClick={() => onSelectTask(s.taskId!)}
                        className="cursor-pointer text-left hover:text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                      >
                        {s.title}
                      </button>
                    ) : (
                      <span>{s.title}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-700">{s.detail}</p>
                </div>
                {s.applyPatch && s.actionLabel && (
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onApplyAdvisorPatch(s.applyPatch!)}
                      className="inline-flex min-h-8 cursor-pointer items-center rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      {s.actionLabel}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Trend Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Monthly Completion Consistency */}
        <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <figcaption className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Monthly Completion Consistency
            </span>
            <span className="text-[11px] text-slate-600">Last 6 months</span>
          </figcaption>

          <div
            className="mt-4 grid h-36 grid-cols-6 items-end gap-2"
            aria-hidden="true"
          >
            {trends.months.map((m) => (
              <div key={m.monthKey} className="flex h-full flex-col items-center justify-end gap-1">
                <span className="tabular-nums text-[10px] font-semibold text-slate-700">
                  {m.totalDue > 0 ? `${m.ratePct}%` : '—'}
                </span>
                <div className="flex h-24 w-full items-end rounded-md bg-slate-100 p-0.5">
                  <div
                    className={`w-full rounded-sm transition-all ${
                      m.totalDue === 0
                        ? 'bg-slate-300'
                        : m.ratePct >= 80
                          ? 'bg-emerald-600'
                          : m.ratePct >= 50
                            ? 'bg-indigo-600'
                            : 'bg-amber-600'
                    }`}
                    style={{
                      height: `${m.totalDue > 0 ? Math.max(8, m.ratePct) : 4}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-medium text-slate-600">{m.label}</span>
              </div>
            ))}
          </div>

          <details className="mt-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-600 hover:text-slate-900">
              View monthly data table
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-1 pr-2 font-semibold">Month</th>
                    <th className="py-1 pr-2 font-semibold">Done</th>
                    <th className="py-1 pr-2 font-semibold">Skipped</th>
                    <th className="py-1 pr-2 font-semibold">Overdue</th>
                    <th className="py-1 font-semibold">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {trends.months.map((m) => (
                    <tr key={m.monthKey}>
                      <td className="py-1 pr-2 font-medium text-slate-800">{m.label}</td>
                      <td className="py-1 pr-2 text-slate-700">{m.completed}</td>
                      <td className="py-1 pr-2 text-slate-700">{m.skipped}</td>
                      <td className="py-1 pr-2 text-slate-700">{m.overdue}</td>
                      <td className="py-1 font-semibold text-slate-900">
                        {m.totalDue > 0 ? `${m.ratePct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </figure>

        {/* Day-of-Week Workload */}
        <figure className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <figcaption className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Day-of-Week Workload
            </span>
            <span className="text-[11px] text-slate-600">
              Target: {settings.dailyCapacityPoints} pts/day
            </span>
          </figcaption>

          <div
            className="mt-4 grid h-36 grid-cols-7 items-end gap-1.5"
            aria-hidden="true"
          >
            {trends.weekdays.map((w) => {
              const pct = Math.min(100, Math.round((w.avgPoints / maxWeekdayPts) * 100));
              const isOver = w.avgPoints > settings.dailyCapacityPoints;
              return (
                <div
                  key={w.weekday}
                  className="flex h-full flex-col items-center justify-end gap-1"
                >
                  <span className="tabular-nums text-[10px] font-semibold text-slate-700">
                    {w.avgPoints.toFixed(1)}
                  </span>
                  <div className="flex h-24 w-full items-end rounded-md bg-slate-100 p-0.5">
                    <div
                      className={`w-full rounded-sm transition-all ${
                        isOver ? 'bg-amber-600' : 'bg-indigo-600'
                      }`}
                      style={{ height: `${w.avgPoints > 0 ? Math.max(8, pct) : 4}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-medium text-slate-600">{w.label}</span>
                </div>
              );
            })}
          </div>

          <details className="mt-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-600 hover:text-slate-900">
              View weekday workload table
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-1 pr-2 font-semibold">Day</th>
                    <th className="py-1 pr-2 font-semibold">Avg pts</th>
                    <th className="py-1 pr-2 font-semibold">Avg tasks</th>
                    <th className="py-1 font-semibold">Total pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {trends.weekdays.map((w) => (
                    <tr key={w.weekday}>
                      <td className="py-1 pr-2 font-medium text-slate-800">{w.label}</td>
                      <td className="py-1 pr-2 text-slate-700">{w.avgPoints.toFixed(1)}</td>
                      <td className="py-1 pr-2 text-slate-700">{w.avgTasks.toFixed(1)}</td>
                      <td className="py-1 font-semibold text-slate-900">{w.totalPoints}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </figure>
      </div>

      {/* Shareable Routine Packs */}
      <section
        aria-label="Shareable Routine Packs"
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h2 className="text-sm font-bold text-slate-900">Shareable Routine Packs</h2>
        </div>
        <p className="text-xs text-slate-600">
          Share your task definitions, rules, and checklists as a clean preset link or
          JSON file. Personal completion history, notes, and vacation dates are{' '}
          <strong>always stripped</strong>.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={packNameId}
              className="block text-[11px] font-semibold text-slate-700"
            >
              Pack name
            </label>
            <input
              id={packNameId}
              type="text"
              value={packName}
              onChange={(e) => setPackName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div>
            <label
              htmlFor={packDescId}
              className="block text-[11px] font-semibold text-slate-700"
            >
              Short description
            </label>
            <input
              id={packDescId}
              type="text"
              value={packDescription}
              onChange={(e) => setPackDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={tasks.filter((t) => t.isActive).length === 0}
            onClick={() => void handleCopyShareLink()}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copyOk ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Copy Share Link
          </button>
          <span
            role="status"
            className={`text-xs font-semibold transition-opacity ${
              copyFeedback ? 'opacity-100 text-slate-700' : 'opacity-0'
            }`}
          >
            {copyFeedback}
          </span>
          <button
            type="button"
            disabled={tasks.filter((t) => t.isActive).length === 0}
            onClick={handleDownloadPack}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Preset (.json)
          </button>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-3">
          <label
            htmlFor={pasteInputId}
            className="block text-[11px] font-semibold text-slate-700"
          >
            Import someone else&apos;s pack (paste share link or preset JSON)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={pasteInputId}
              type="text"
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="https://.../#/import-pack?pack=..."
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!pasteInput.trim()}
                onClick={handleOpenPastedPack}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Preview Link
              </button>
              <button
                type="button"
                onClick={() => packFileInputRef.current?.click()}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Preset JSON
              </button>
              <input
                ref={packFileInputRef}
                type="file"
                accept="application/json,.rspack.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportPackFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
          {shareError && (
            <p role="status" className="text-xs font-medium text-rose-700">
              {shareError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
