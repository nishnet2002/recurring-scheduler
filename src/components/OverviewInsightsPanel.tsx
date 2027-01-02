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
  const targetLinePct = Math.min(
    100,
    Math.round((settings.dailyCapacityPoints / maxWeekdayPts) * 100),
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
    const slug =
      pack.name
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
        className="rs-panel rs-surface-card rounded-2xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-[var(--rs-warning-ink)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
              Smart Bottleneck Advisor
            </h2>
          </div>
          <span className="tabular-nums rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2.5 py-0.5 text-[0.6875rem] font-medium text-[var(--rs-ink-secondary)]">
            {trends.currentStreakWeeks > 0
              ? `${trends.currentStreakWeeks}-week streak`
              : `${trends.overallCompletionPct}% overall`}
          </span>
        </div>

        {suggestions.length === 0 ? (
          <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-3.5 py-3 text-xs text-[var(--rs-success-ink)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              No recurring bottlenecks detected right now. Keep completing tasks and
              suggestions will appear automatically if friction builds up.
            </span>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--rs-border)] overflow-hidden rounded-xl border border-[var(--rs-border)]">
            {suggestions.map((s) => (
              <li
                key={s.id}
                className={`flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                  s.severity === 'warning'
                    ? 'bg-[var(--rs-warning-bg)]'
                    : 'bg-[var(--rs-accent-soft)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink)]">
                    {s.severity === 'warning' ? (
                      <AlertTriangle
                        className="h-3.5 w-3.5 shrink-0 text-[var(--rs-warning-ink)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Sparkles
                        className="h-3.5 w-3.5 shrink-0 text-[var(--rs-accent-text)]"
                        aria-hidden="true"
                      />
                    )}
                    {s.taskId ? (
                      <button
                        type="button"
                        onClick={() => onSelectTask(s.taskId!)}
                        className="cursor-pointer text-left hover:text-[var(--rs-accent-text)] hover:underline"
                      >
                        {s.title}
                      </button>
                    ) : (
                      <span>{s.title}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--rs-ink-secondary)]">{s.detail}</p>
                </div>
                {s.applyPatch && s.actionLabel && (
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onApplyAdvisorPatch(s.applyPatch!)}
                      className="rs-btn-primary inline-flex min-h-8 cursor-pointer items-center rounded-lg px-3 py-1 text-xs font-semibold"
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
        <figure className="rs-panel rs-surface-card rounded-2xl p-4 sm:p-5">
          <figcaption className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--rs-ink)]">
              <BarChart3 className="h-4 w-4 text-[var(--rs-accent-text)]" aria-hidden="true" />
              Monthly Completion Consistency
            </span>
            <span className="text-[0.6875rem] text-[var(--rs-ink-muted)]">Last 6 months</span>
          </figcaption>

          {(() => {
            const hasMonthlyHistory = trends.months.some((m) => m.totalDue > 0);
            const activeMonths = trends.months.filter((m) => m.totalDue > 0);
            const latestMonth = activeMonths.at(-1);
            const summaryText = hasMonthlyHistory && latestMonth
              ? `Monthly completion consistency across ${activeMonths.length} active months. Latest month (${latestMonth.label}): ${latestMonth.ratePct}% (${latestMonth.completed} completed, ${latestMonth.skipped} skipped, ${latestMonth.overdue} overdue).`
              : 'No completion history recorded yet. Complete or skip scheduled tasks to populate monthly consistency.';
            return (
              <>
                <p className="sr-only">{summaryText}</p>
                {!hasMonthlyHistory ? (
                  <div className="mt-4 flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] px-4 text-center">
                    <BarChart3 className="h-5 w-5 text-[var(--rs-ink-muted)]" aria-hidden="true" />
                    <p className="mt-2 text-xs font-semibold text-[var(--rs-ink)]">
                      No completion history yet
                    </p>
                    <p className="mt-0.5 max-w-xs text-[0.6875rem] text-[var(--rs-ink-muted)]">
                      Check off tasks in Today or Plan and your monthly consistency bars will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div
                    className="mt-4 grid h-40 grid-cols-6 items-end gap-2.5"
                    aria-hidden="true"
                  >
                    {trends.months.map((m) => (
                      <div key={m.monthKey} className="flex h-full flex-col items-center justify-end gap-1.5">
                        <span className="tabular-nums text-[0.6875rem] font-medium text-[var(--rs-ink-secondary)]">
                          {m.totalDue > 0 ? `${m.ratePct}%` : '—'}
                        </span>
                        <div className="flex h-24 w-full items-end rounded-md bg-[var(--rs-surface-subtle)] p-0.5">
                          <div
                            className="w-full rounded-[4px] transition-all"
                            style={{
                              height: `${m.totalDue > 0 ? Math.max(8, m.ratePct) : 4}%`,
                              backgroundColor:
                                m.totalDue === 0
                                  ? 'var(--rs-border-strong)'
                                  : m.ratePct >= 80
                                    ? 'var(--rs-load-light-fill)'
                                    : m.ratePct >= 50
                                      ? 'var(--rs-load-balanced-fill)'
                                      : 'var(--rs-load-elevated-fill)',
                            }}
                          />
                        </div>
                        <span className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">{m.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}

          <details className="mt-3.5 border-t border-[var(--rs-border)] pt-2.5 text-xs">
            <summary className="cursor-pointer font-semibold text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]">
              View monthly data table
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--rs-border)] text-[var(--rs-ink-muted)]">
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Month</th>
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Done</th>
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Skipped</th>
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Overdue</th>
                    <th scope="col" className="py-1.5 font-semibold">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rs-border)] tabular-nums">
                  {trends.months.map((m) => (
                    <tr key={m.monthKey}>
                      <td className="py-1.5 pr-2 font-medium text-[var(--rs-ink)]">{m.label}</td>
                      <td className="py-1.5 pr-2 text-[var(--rs-ink-secondary)]">{m.completed}</td>
                      <td className="py-1.5 pr-2 text-[var(--rs-ink-secondary)]">{m.skipped}</td>
                      <td className="py-1.5 pr-2 text-[var(--rs-ink-secondary)]">{m.overdue}</td>
                      <td className="py-1.5 font-semibold text-[var(--rs-ink)]">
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
        <figure className="rs-panel rs-surface-card rounded-2xl p-4 sm:p-5">
          <figcaption className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--rs-ink)]">
              <BarChart3 className="h-4 w-4 text-[var(--rs-accent-text)]" aria-hidden="true" />
              Day-of-Week Workload
            </span>
            <span className="tabular-nums text-[0.6875rem] text-[var(--rs-ink-muted)]">
              Target: {settings.dailyCapacityPoints} pts/day
            </span>
          </figcaption>

          {(() => {
            const busiestDay = trends.weekdays.reduce(
              (best, cur) => (cur.avgPoints > best.avgPoints ? cur : best),
              trends.weekdays[0],
            );
            const hasWeekdayLoad = trends.weekdays.some((w) => w.totalPoints > 0);
            const summaryText = hasWeekdayLoad && busiestDay
              ? `Average daily effort across weekdays compared with the ${settings.dailyCapacityPoints} point daily target. Busiest day: ${busiestDay.label} at ${busiestDay.avgPoints.toFixed(1)} average points.`
              : 'No scheduled tasks across weekdays yet.';
            return (
              <>
                <p className="sr-only">{summaryText}</p>
                {!hasWeekdayLoad ? (
                  <div className="mt-4 flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] px-4 text-center">
                    <BarChart3 className="h-5 w-5 text-[var(--rs-ink-muted)]" aria-hidden="true" />
                    <p className="mt-2 text-xs font-semibold text-[var(--rs-ink)]">
                      No weekday load yet
                    </p>
                    <p className="mt-0.5 max-w-xs text-[0.6875rem] text-[var(--rs-ink-muted)]">
                      Add recurring tasks to see how effort distributes across the week.
                    </p>
                  </div>
                ) : (
                  <div
                    className="mt-4 grid h-40 grid-cols-7 items-end gap-2"
                    aria-hidden="true"
                  >
                    {trends.weekdays.map((w) => {
                      const pct = Math.min(100, Math.round((w.avgPoints / maxWeekdayPts) * 100));
                      const isOver = w.avgPoints > settings.dailyCapacityPoints;
                      return (
                        <div
                          key={w.weekday}
                          className="flex h-full flex-col items-center justify-end gap-1.5"
                        >
                          <span className="tabular-nums text-[0.6875rem] font-medium text-[var(--rs-ink-secondary)]">
                            {w.avgPoints.toFixed(1)}
                          </span>
                          <div className="relative flex h-24 w-full items-end rounded-md bg-[var(--rs-surface-subtle)] p-0.5">
                            <span
                              className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--rs-ink-muted)]/55"
                              style={{ bottom: `${targetLinePct}%` }}
                            />
                            <div
                              className="relative z-10 w-full rounded-[4px] transition-all"
                              style={{
                                height: `${w.avgPoints > 0 ? Math.max(8, pct) : 4}%`,
                                backgroundColor: isOver
                                  ? 'var(--rs-load-elevated-fill)'
                                  : 'var(--rs-accent)',
                              }}
                            />
                          </div>
                          <span className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">{w.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}

          <details className="mt-3.5 border-t border-[var(--rs-border)] pt-2.5 text-xs">
            <summary className="cursor-pointer font-semibold text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]">
              View weekday workload table
            </summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--rs-border)] text-[var(--rs-ink-muted)]">
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Day</th>
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Avg pts</th>
                    <th scope="col" className="py-1.5 pr-2 font-semibold">Avg tasks</th>
                    <th scope="col" className="py-1.5 font-semibold">Total pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rs-border)] tabular-nums">
                  {trends.weekdays.map((w) => (
                    <tr key={w.weekday}>
                      <td className="py-1.5 pr-2 font-medium text-[var(--rs-ink)]">{w.label}</td>
                      <td className="py-1.5 pr-2 text-[var(--rs-ink-secondary)]">
                        {w.avgPoints.toFixed(1)}
                      </td>
                      <td className="py-1.5 pr-2 text-[var(--rs-ink-secondary)]">
                        {w.avgTasks.toFixed(1)}
                      </td>
                      <td className="py-1.5 font-semibold text-[var(--rs-ink)]">{w.totalPoints}</td>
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
        className="rs-panel rs-surface-card space-y-3.5 rounded-2xl p-4 sm:p-5"
      >
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-[var(--rs-accent-text)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--rs-ink)]">Shareable Routine Packs</h2>
        </div>
        <p className="max-w-2xl text-xs text-[var(--rs-ink-secondary)]">
          Share your task definitions, rules, and checklists as a clean preset link or
          JSON file. Personal completion history, notes, and vacation dates are{' '}
          <strong className="text-[var(--rs-ink)]">always stripped</strong>.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={packNameId}
              className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
            >
              Pack name
            </label>
            <input
              id={packNameId}
              type="text"
              value={packName}
              onChange={(e) => setPackName(e.target.value)}
              className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:py-1.5 sm:text-xs"
            />
          </div>
          <div>
            <label
              htmlFor={packDescId}
              className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
            >
              Short description
            </label>
            <textarea
              id={packDescId}
              rows={2}
              value={packDescription}
              onChange={(e) => setPackDescription(e.target.value)}
              className="rs-input mt-1 w-full rounded-lg px-3 py-2 text-base sm:py-1.5 sm:text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={tasks.filter((t) => t.isActive).length === 0}
            onClick={() => void handleCopyShareLink()}
            className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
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
              copyFeedback ? 'text-[var(--rs-ink-secondary)] opacity-100' : 'opacity-0'
            }`}
          >
            {copyFeedback}
          </span>
          <button
            type="button"
            disabled={tasks.filter((t) => t.isActive).length === 0}
            onClick={handleDownloadPack}
            className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Download Preset (.json)
          </button>
        </div>

        <div className="space-y-2 border-t border-[var(--rs-border)] pt-3.5">
          <label
            htmlFor={pasteInputId}
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Import someone else&apos;s pack (paste share link or preset JSON)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={pasteInputId}
              type="text"
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="Paste share link or JSON"
              className="rs-input min-w-0 flex-1 rounded-lg px-3 py-2 text-base sm:py-1.5 sm:text-xs"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!pasteInput.trim()}
                onClick={handleOpenPastedPack}
                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              >
                Preview Link
              </button>
              <button
                type="button"
                onClick={() => packFileInputRef.current?.click()}
                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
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
            <p role="status" className="text-xs font-medium text-[var(--rs-danger-ink)]">
              {shareError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
