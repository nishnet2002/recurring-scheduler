import React from 'react';
import {
  Bug,
  Calendar,
  Compass,
  Database,
  ExternalLink,
  Github,
  Info,
  Lightbulb,
  MessageSquareText,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  GITHUB_BUG_REPORT_URL,
  GITHUB_COMMIT_URL,
  GITHUB_FEATURE_REQUEST_URL,
  GITHUB_ISSUES_URL,
  GITHUB_REPO_URL,
} from '../constants/links';
import {
  APP_VERSION,
  BUILD_SHA,
  CURRENT_SCHEMA_VERSION,
  HAS_COMMIT_SHA,
  formatBuildDate,
} from '../constants/version';
import { useIsMobile } from '../hooks/useIsMobile';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReplayTour: () => void;
  onOpenSettings: () => void;
  asPage?: boolean;
}

export const AboutModal: React.FC<AboutModalProps> = ({
  isOpen,
  onClose,
  onReplayTour,
  onOpenSettings,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  if (!isOpen) return null;

  const content = (
    <div className="space-y-5">
      {/* App Identity & Mission */}
      <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Recurring Schedule</h2>
              <span className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                Open Source · Local-First
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Built to take the mental overhead out of repeating routines. Recurring
              Schedule automatically spreads daily, weekly, biweekly, 4-week, and monthly
              tasks across a full 365-day calendar so heavy tasks never pile up on the
              same day.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-indigo-100/80 pt-2 text-[11px] text-slate-600">
              <span>
                Version <strong className="font-mono text-slate-800">v{APP_VERSION}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Build{' '}
                {HAS_COMMIT_SHA ? (
                  <a
                    href={GITHUB_COMMIT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-mono font-semibold text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
                  >
                    {BUILD_SHA}
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                ) : (
                  <strong className="font-mono text-slate-800">{BUILD_SHA}</strong>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Schema <strong className="text-slate-800">v{CURRENT_SCHEMA_VERSION}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Built {formatBuildDate()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* GitHub Bugs & Feature Requests */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Bugs & Feature Requests
        </h2>
        <p className="text-xs text-slate-600">
          Have feedback, spotted an issue, or want a new scheduling capability? Contribute
          directly on GitHub:
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href={GITHUB_BUG_REPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 transition-colors hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
              <Bug className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1 text-sm font-semibold text-slate-900">
                Report a Bug
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-rose-700"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-0.5 block text-xs text-slate-600">
                Flag scheduling quirks, display issues, or broken controls on GitHub.
              </span>
            </span>
          </a>

          <a
            href={GITHUB_FEATURE_REQUEST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 transition-colors hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <Lightbulb className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1 text-sm font-semibold text-slate-900">
                Request a Feature
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-indigo-700"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-0.5 block text-xs text-slate-600">
                Suggest new cadence rules, views, or workflow improvements on GitHub.
              </span>
            </span>
          </a>
        </div>

        <div className="flex flex-wrap gap-2 pt-0.5">
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Browse Open Issues
            <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
          </a>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <Github className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            View Source on GitHub
            <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
          </a>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Privacy & Browser Storage */}
      <section className="space-y-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Privacy & Local Browser Storage
          </h2>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-600">
          <p className="flex items-start gap-2">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              All tasks, categories, and completion history are stored privately in this
              browser&apos;s <strong>IndexedDB</strong>—no account or external server is
              used. Clearing <strong>browsing history alone</strong> keeps your data
              intact, but clearing <strong>cookies &amp; site data</strong> (or closing
              Private/Incognito windows) deletes it. Export a JSON backup anytime from
              Settings.
            </span>
          </p>
        </div>
      </section>

      {/* Quick Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            onClose();
            onReplayTour();
          }}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          Replay Quick Tour
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isPageMode) onClose();
            onOpenSettings();
          }}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" />
          Backup &amp; Settings
        </button>
      </div>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="About Us"
        subtitle="Open-source & GitHub feedback"
        ariaLabel="About Us"
        onBack={onClose}
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          {content}
        </div>
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <Info className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-bold text-slate-900">
            About Us
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          aria-label="Close About Us"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">
        {content}
      </div>
    </NativeDialog>
  );
};
