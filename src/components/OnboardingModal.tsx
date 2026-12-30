import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bug,
  Calendar,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Layers,
  Lightbulb,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  GITHUB_BUG_REPORT_URL,
  GITHUB_FEATURE_REQUEST_URL,
} from '../constants/links';
import { STARTER_PACKS, type StarterPackId } from '../data/starterPacks';
import { useIsMobile } from '../hooks/useIsMobile';
import type { ScheduleSettings } from '../types/schedule';
import { NativeDialog } from './NativeDialog';

export interface OnboardingCompletionResult {
  weekStartsOn: 0 | 1;
  dailyCapacityPoints: number;
  weeklyCapacityPoints: number;
  workspaceMode: 'keep' | 'blank';
  starterPackId?: StarterPackId;
}

interface OnboardingModalProps {
  isOpen: boolean;
  settings: ScheduleSettings;
  hasExistingUserActivity: boolean;
  initialStep?: number;
  onSkip: () => void;
  onComplete: (result: OnboardingCompletionResult) => void;
  asPage?: boolean;
}

const TOTAL_STEPS = 4;

const STEP_LABELS = [
  'Welcome',
  'How It Works',
  'Personalize',
  'Storage & Feedback',
] as const;

const PACE_PRESETS = [
  {
    id: 'light',
    label: 'Light',
    daily: 2,
    weekly: 10,
    hint: 'Gentle daily pace',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    daily: 3,
    weekly: 15,
    hint: 'Recommended default',
  },
  {
    id: 'active',
    label: 'Active',
    daily: 5,
    weekly: 25,
    hint: 'Busier routines',
  },
] as const;

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  settings,
  hasExistingUserActivity,
  initialStep = 0,
  onSkip,
  onComplete,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();
  const [step, setStep] = React.useState(
    Math.min(TOTAL_STEPS - 1, Math.max(0, initialStep)),
  );
  const [weekStartsOn, setWeekStartsOn] = React.useState<0 | 1>(settings.weekStartsOn);
  const [dailyTarget, setDailyTarget] = React.useState(settings.dailyCapacityPoints);
  const [weeklyTarget, setWeeklyTarget] = React.useState(settings.weeklyCapacityPoints);
  const [starterPackId, setStarterPackId] = React.useState<StarterPackId>('home');

  React.useEffect(() => {
    if (isOpen) {
      setStep(Math.min(TOTAL_STEPS - 1, Math.max(0, initialStep)));
      setWeekStartsOn(settings.weekStartsOn);
      setDailyTarget(settings.dailyCapacityPoints);
      setWeeklyTarget(settings.weeklyCapacityPoints);
      setStarterPackId('home');
    }
  }, [isOpen, settings, initialStep]);

  React.useEffect(() => {
    if (isOpen && isPageMode && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [isOpen, isPageMode, step]);

  if (!isOpen) return null;

  const isLastStep = step === TOTAL_STEPS - 1;

  const handleFinish = () => {
    const effectivePack: StarterPackId = hasExistingUserActivity
      ? 'classic'
      : starterPackId;
    onComplete({
      weekStartsOn,
      dailyCapacityPoints: dailyTarget,
      weeklyCapacityPoints: weeklyTarget,
      workspaceMode: effectivePack === 'blank' ? 'blank' : 'keep',
      starterPackId: effectivePack,
    });
  };

  const stepTitles = [
    'Welcome to Recurring Schedule',
    'How tasks, categories & views work',
    'Set up your schedule',
    'Private browser storage & backups',
  ];

  const stepSubtitles = [
    'Plan a full 365-day calendar of repeating routines without piling up heavy days.',
    'Everything revolves around short task codes, effort points, and four focused views.',
    'Choose your week start, comfort pace, and starting workspace. You can adjust anytime.',
    'Your data stays right in this browser—no sign-up, subscription, or cloud tracking.',
  ];

  const headerContent = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--rs-accent)] text-[var(--rs-accent-ink)]">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="truncate text-[11px] font-semibold tracking-wider text-[var(--rs-accent-text)] uppercase">
            Step {step + 1} of {TOTAL_STEPS} · {STEP_LABELS[step]}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onSkip}
            className="rs-btn-ghost cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold"
          >
            Skip tour
          </button>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Close onboarding tour"
            className="rs-btn-ghost inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg p-1.5"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Clickable Step Progress Bar */}
      <nav aria-label="Onboarding steps" className="mt-3 grid grid-cols-4 gap-1.5">
        {STEP_LABELS.map((label, idx) => {
          const isCurrent = idx === step;
          const isCompleted = idx < step;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              aria-current={isCurrent ? 'step' : undefined}
              aria-label={`Step ${idx + 1}: ${label}`}
              className="group cursor-pointer py-1 text-left"
            >
              <span
                className={`block h-1.5 w-full rounded-full transition-colors ${
                  isCurrent
                    ? 'bg-[var(--rs-accent)]'
                    : isCompleted
                      ? 'bg-[var(--rs-accent-soft-border)]'
                      : 'bg-[var(--rs-border)] group-hover:bg-[var(--rs-border-strong)]'
                }`}
              />
            </button>
          );
        })}
      </nav>

      <h1
        id={titleId}
        className="mt-3 text-lg font-semibold tracking-tight text-[var(--rs-ink)]"
      >
        {stepTitles[step]}
      </h1>
      <p className="mt-1 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
        {stepSubtitles[step]}
      </p>
    </>
  );

  const stepBody = (
    <>
      {step === 0 && (
        <ul className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
          <li className="flex items-start gap-3 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
                Zero 4-week pileups
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                Monthly and every-4-week tasks are automatically placed on separate days
                with a minimum 28-day cooldown so big jobs never collide.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
                Effort-balanced days &amp; weeks
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                Assign each task <strong className="text-[var(--rs-ink)]">1–5 effort points</strong>{' '}
                and optional allowed weekdays. Meter bars and tints show at a glance when
                a day or week feels light, comfortable, or busy.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
                Dynamic rebalancing with 20-step Undo
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                Add a new routine, skip a busy day, or move an item—your history stays
                locked while future occurrences rebalance smoothly.
              </p>
            </div>
          </li>
        </ul>
      )}

      {step === 1 && (
        <div className="divide-y divide-[var(--rs-border)] rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)]">
          <div className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rs-ink)]">
              <Tag className="h-4 w-4 text-[var(--rs-accent-text)]" aria-hidden="true" />
              <span>Organize routines with color-coded Categories</span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2.5 py-1 font-medium text-[var(--rs-ink)]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--rs-accent)' }}
                  aria-hidden="true"
                />
                <span>Home Care</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2.5 py-1 font-medium text-[var(--rs-ink)]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--rs-info-ink)' }}
                  aria-hidden="true"
                />
                <span>Health &amp; Fitness</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2.5 py-1 font-medium text-[var(--rs-ink)]">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--rs-warning-solid)' }}
                  aria-hidden="true"
                />
                <span>Finance</span>
              </span>
            </div>
            <p className="mt-2 text-xs text-[var(--rs-ink-secondary)]">
              Create or edit custom categories anytime in{' '}
              <strong className="text-[var(--rs-ink)]">Categories</strong> or right inside{' '}
              <strong className="text-[var(--rs-ink)]">Add Task</strong>—each task shows
              its name first, marked by its category dot.
            </p>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rs-ink)]">
              <CheckCircle2
                className="h-4 w-4 text-[var(--rs-success-ink)]"
                aria-hidden="true"
              />
              <span>Everyday actions on any task card</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--rs-ink-secondary)]">
              <li>
                • <strong className="text-[var(--rs-ink)]">Done</strong> — Check off
                completed occurrences and track history.
              </li>
              <li>
                • <strong className="text-[var(--rs-ink)]">Drag or Move</strong> — Shift a
                task to another day with live conflict &amp; cooldown checks.
              </li>
              <li>
                • <strong className="text-[var(--rs-ink)]">Skip</strong> — Skip a cycle or
                reschedule to the soonest open slot.
              </li>
            </ul>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rs-ink)]">
              <Layers
                className="h-4 w-4 text-[var(--rs-ink-secondary)]"
                aria-hidden="true"
              />
              <span>Two modes: Today &amp; Plan</span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--rs-ink-secondary)]">
              <strong className="text-[var(--rs-ink)]">Today</strong> opens first for
              quick daily Done &amp; Skip check-ins. Switch to{' '}
              <strong className="text-[var(--rs-ink)]">Plan</strong> anytime for
              calendars, task setup, and insights:
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[var(--rs-border)] pt-2.5 text-xs sm:grid-cols-4">
              <div>
                <div className="font-semibold text-[var(--rs-ink)]">Week</div>
                <div className="text-[11px] text-[var(--rs-ink-muted)]">
                  7-day plan &amp; DnD
                </div>
              </div>
              <div>
                <div className="font-semibold text-[var(--rs-ink)]">Month</div>
                <div className="text-[11px] text-[var(--rs-ink-muted)]">
                  Week-by-week totals
                </div>
              </div>
              <div>
                <div className="font-semibold text-[var(--rs-ink)]">Tasks</div>
                <div className="text-[11px] text-[var(--rs-ink-muted)]">
                  Next &amp; last done
                </div>
              </div>
              <div>
                <div className="font-semibold text-[var(--rs-ink)]">Overview</div>
                <div className="text-[11px] text-[var(--rs-ink-muted)]">
                  365-day heatmap
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          {/* Week Start */}
          <fieldset className="space-y-2">
            <legend className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
              Week Starts On
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 1 as const, label: 'Monday', desc: 'Mon – Sun weeks' },
                  { value: 0 as const, label: 'Sunday', desc: 'Sun – Sat weeks' },
                ] as const
              ).map((opt) => {
                const active = weekStartsOn === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setWeekStartsOn(opt.value)}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[var(--rs-accent)] bg-[var(--rs-accent-soft)] ring-1 ring-[var(--rs-accent)]'
                        : 'border-[var(--rs-border)] bg-[var(--rs-surface)] hover:bg-[var(--rs-surface-subtle)]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[var(--rs-ink)]">
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-[var(--rs-ink-muted)]">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Comfort Pace */}
          <fieldset className="space-y-2">
            <legend className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
              Daily &amp; Weekly Comfort Target
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {PACE_PRESETS.map((preset) => {
                const active = dailyTarget === preset.daily;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setDailyTarget(preset.daily);
                      setWeeklyTarget(preset.weekly);
                    }}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-[var(--rs-accent)] bg-[var(--rs-accent-soft)] ring-1 ring-[var(--rs-accent)]'
                        : 'border-[var(--rs-border)] bg-[var(--rs-surface)] hover:bg-[var(--rs-surface-subtle)]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[var(--rs-ink)]">
                      {preset.label}
                    </div>
                    <div className="tabular-nums mt-0.5 font-mono text-[11px] font-semibold text-[var(--rs-accent-text)]">
                      {preset.daily} pts/day
                    </div>
                    <div className="text-[11px] text-[var(--rs-ink-muted)]">
                      {preset.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Starting Workspace / Starter Packs */}
          {!hasExistingUserActivity ? (
            <fieldset className="space-y-2">
              <legend className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
                Choose a starter pack
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {STARTER_PACKS.map((pack) => {
                  const checked = starterPackId === pack.id;
                  return (
                    <label
                      key={pack.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                        checked
                          ? 'border-[var(--rs-accent)] bg-[var(--rs-accent-soft)] ring-1 ring-[var(--rs-accent)]'
                          : 'border-[var(--rs-border)] bg-[var(--rs-surface)] hover:bg-[var(--rs-surface-subtle)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="onboarding-workspace"
                        value={pack.id}
                        checked={checked}
                        onChange={() => setStarterPackId(pack.id)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink)]">
                          {pack.name}
                          {pack.badge && (
                            <span className="rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--rs-accent-text)]">
                              {pack.badge}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[var(--rs-ink-secondary)]">
                          {pack.tagline}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <div className="rounded-xl border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] p-3 text-xs text-[var(--rs-success-ink)]">
              Your existing tasks and completion history will stay untouched—only the
              preferences above will update if changed.
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3.5">
          <div className="rounded-xl border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] p-4">
            <div className="flex items-start gap-3">
              <Database
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--rs-success-ink)]"
                aria-hidden="true"
              />
              <div className="space-y-1.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
                  Saved locally in your browser (IndexedDB)
                </h2>
                <p>
                  Everything saves automatically on this device—no login or cloud server
                  required.
                </p>
                <p>
                  <strong className="text-[var(--rs-ink)]">Important:</strong> Clearing{' '}
                  <strong className="text-[var(--rs-ink)]">browsing history alone</strong>{' '}
                  keeps your schedule safe, but clearing{' '}
                  <strong className="text-[var(--rs-ink)]">cookies &amp; site data</strong>{' '}
                  (or closing Private/Incognito windows) deletes it.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-3.5 text-xs text-[var(--rs-ink-secondary)]">
            <Download
              className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--rs-accent-text)]"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
                Easy JSON Backups
              </h2>
              <p className="mt-0.5 leading-relaxed">
                Open <strong className="text-[var(--rs-ink)]">Settings &amp; Backup</strong>{' '}
                (gear icon) anytime to export a portable JSON backup or restore your
                schedule on another device.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-3.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
              Help shape Recurring Schedule
            </h2>
            <p className="mt-1 text-xs text-[var(--rs-ink-secondary)]">
              Find these links anytime in <strong className="text-[var(--rs-ink)]">About Us</strong>{' '}
              at the bottom of the page:
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <a
                href={GITHUB_BUG_REPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-danger-ink)] hover:bg-[var(--rs-danger-hover)]"
              >
                <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                Report a Bug
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={GITHUB_FEATURE_REQUEST_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-accent-soft-ink)] hover:bg-[var(--rs-accent-soft-hover)]"
              >
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                Request a Feature
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );

  const footerControls = (
    <>
      {step > 0 ? (
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="rs-btn-secondary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold sm:min-h-10 sm:rounded-lg sm:px-3.5"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </button>
      ) : (
        <span className="text-xs text-[var(--rs-ink-muted)]">Takes under 30 seconds</span>
      )}

      {!isLastStep ? (
        <button
          type="button"
          data-autofocus="true"
          onClick={() => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1))}
          className="rs-btn-primary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold sm:min-h-10 sm:rounded-lg sm:px-4"
        >
          Next
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          data-autofocus="true"
          onClick={handleFinish}
          className="rs-btn-primary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold sm:min-h-10 sm:rounded-lg sm:px-4"
        >
          {!hasExistingUserActivity && starterPackId === 'blank' ? (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create My First Task
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Start Scheduling
            </>
          )}
        </button>
      )}
    </>
  );

  if (isPageMode) {
    return (
      <div className="mobile-page-enter flex min-h-dvh w-full flex-col bg-[var(--rs-canvas)] text-[var(--rs-ink)]">
        <header
          className="sticky top-0 z-30 border-b border-[var(--rs-border)] px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xs"
          style={{ backgroundColor: 'var(--rs-header-glass)' }}
        >
          {headerContent}
        </header>

        <main className="flex flex-1 flex-col">
          <div role="region" aria-labelledby={titleId} className="flex flex-1 flex-col">
            <div className="flex-1 px-4 py-4 pb-6">{stepBody}</div>

            <div
              className="sticky bottom-0 z-20 flex items-center justify-between gap-2 border-t border-[var(--rs-border)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs"
              style={{ backgroundColor: 'var(--rs-header-glass)' }}
            >
              {footerControls}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onSkip}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-xl"
    >
      {/* Sticky Top Progress Header */}
      <div
        className="sticky top-0 z-10 border-b border-[var(--rs-border)] px-4 py-3.5 backdrop-blur-xs sm:px-6 sm:py-4"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        {headerContent}
      </div>

      {/* Natural Block-Flow Step Body (scrolls on <dialog> itself) */}
      <div className="p-4 sm:p-6">{stepBody}</div>

      {/* Sticky Bottom Footer Controls */}
      <div
        className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-6"
        style={{ backgroundColor: 'var(--rs-surface-subtle)' }}
      >
        {footerControls}
      </div>
    </NativeDialog>
  );
};
