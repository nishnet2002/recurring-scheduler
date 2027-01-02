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
import { ResponsiveOverlay } from './ResponsiveOverlay';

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

  if (!isOpen) return null;

  return (
    <ResponsiveOverlay
      isOpen={isOpen}
      onClose={onClose}
      title="About Us"
      mobileSubtitle="Open-source & GitHub feedback"
      ariaLabel="About Us"
      closeButtonLabel="Close About Us"
      headerIcon={
        <Info className="h-5 w-5 text-[var(--rs-accent-text)]" aria-hidden="true" />
      }
      maxWidthClass="max-w-xl"
      asPage={asPage}
    >
      <div className="space-y-5">
        {/* App Identity & Mission */}
        <div className="rs-panel-subtle rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--rs-accent)] text-[var(--rs-accent-ink)]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--rs-ink)]">
                  Recurring Schedule
                </h2>
                <span className="rounded-full border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--rs-accent-soft-ink)]">
                  Open Source · Local-First
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                Built to take the mental overhead out of repeating routines. Recurring
                Schedule automatically spreads daily, weekly, biweekly, 4-week, and monthly
                tasks across a full 365-day calendar so heavy tasks never pile up on the
                same day.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--rs-border)] pt-2.5 text-[0.6875rem] text-[var(--rs-ink-muted)]">
                <span>
                  Version{' '}
                  <strong className="font-mono font-semibold text-[var(--rs-ink)]">
                    v{APP_VERSION}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Build{' '}
                  {HAS_COMMIT_SHA ? (
                    <a
                      href={GITHUB_COMMIT_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-mono font-semibold text-[var(--rs-accent-text)] underline underline-offset-2 hover:opacity-80"
                    >
                      {BUILD_SHA}
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <strong className="font-mono font-semibold text-[var(--rs-ink)]">
                      {BUILD_SHA}
                    </strong>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Schema{' '}
                  <strong className="font-mono font-semibold text-[var(--rs-ink)]">
                    v{CURRENT_SCHEMA_VERSION}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>Built {formatBuildDate()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* GitHub Bugs & Feature Requests */}
        <section className="space-y-2.5">
          <h2 className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
            Bugs &amp; Feature Requests
          </h2>
          <p className="text-xs text-[var(--rs-ink-secondary)]">
            Have feedback, spotted an issue, or want a new scheduling capability? Contribute
            directly on GitHub:
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={GITHUB_BUG_REPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start gap-3 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-3.5 transition-colors hover:border-[var(--rs-danger-border)] hover:bg-[var(--rs-danger-bg)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)]">
                <Bug className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-1 text-sm font-semibold text-[var(--rs-ink)]">
                  Report a Bug
                  <ExternalLink
                    className="h-3.5 w-3.5 shrink-0 text-[var(--rs-ink-muted)] transition-colors group-hover:text-[var(--rs-danger-ink)]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-0.5 block text-xs text-[var(--rs-ink-secondary)]">
                  Flag scheduling quirks, display issues, or broken controls on GitHub.
                </span>
              </span>
            </a>

            <a
              href={GITHUB_FEATURE_REQUEST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start gap-3 rounded-xl border border-[var(--rs-border)] bg-[var(--rs-surface)] p-3.5 transition-colors hover:border-[var(--rs-accent-soft-border)] hover:bg-[var(--rs-accent-soft)]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] text-[var(--rs-accent-soft-ink)]">
                <Lightbulb className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-1 text-sm font-semibold text-[var(--rs-ink)]">
                  Request a Feature
                  <ExternalLink
                    className="h-3.5 w-3.5 shrink-0 text-[var(--rs-ink-muted)] transition-colors group-hover:text-[var(--rs-accent-text)]"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-0.5 block text-xs text-[var(--rs-ink-secondary)]">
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
              className="rs-btn-secondary inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              <MessageSquareText
                className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]"
                aria-hidden="true"
              />
              Browse Open Issues
              <ExternalLink className="h-3 w-3 text-[var(--rs-ink-muted)]" aria-hidden="true" />
            </a>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rs-btn-secondary inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              <Github className="h-3.5 w-3.5 text-[var(--rs-ink-muted)]" aria-hidden="true" />
              View Source on GitHub
              <ExternalLink className="h-3 w-3 text-[var(--rs-ink-muted)]" aria-hidden="true" />
            </a>
          </div>
        </section>

        <hr className="border-[var(--rs-border)]" />

        {/* Privacy & Browser Storage */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[var(--rs-success-ink)]" aria-hidden="true" />
            <h2 className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
              Privacy &amp; Local Browser Storage
            </h2>
          </div>
          <div className="rs-panel-subtle rounded-xl p-3.5 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
            <p className="flex items-start gap-2">
              <Database
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rs-success-ink)]"
                aria-hidden="true"
              />
              <span>
                All tasks, categories, and completion history are stored privately in this
                browser&apos;s <strong className="text-[var(--rs-ink)]">IndexedDB</strong>
                —no account or external server is used. Clearing{' '}
                <strong className="text-[var(--rs-ink)]">browsing history alone</strong>{' '}
                keeps your data intact, but clearing{' '}
                <strong className="text-[var(--rs-ink)]">cookies &amp; site data</strong>{' '}
                (or closing Private/Incognito windows) deletes it. Export a JSON backup
                anytime from Settings.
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
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-accent-soft-border)] bg-[var(--rs-accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--rs-accent-soft-ink)] hover:bg-[var(--rs-accent-soft-hover)]"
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
            className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            <Settings className="h-4 w-4 text-[var(--rs-ink-muted)]" aria-hidden="true" />
            Backup &amp; Settings
          </button>
        </div>
      </div>
    </ResponsiveOverlay>
  );
};
