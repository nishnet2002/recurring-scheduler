import React from 'react';
import { AlertTriangle, Bug, Download, RefreshCw } from 'lucide-react';
import { GITHUB_BUG_REPORT_URL } from '../constants/links';
import { exportCurrentDatabaseBundle } from '../db/database';
import { getTodayISO } from '../utils/dates';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  exportStatus: 'idle' | 'exporting' | 'done' | 'error';
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      exportStatus: 'idle',
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<AppErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Unexpected application error.',
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('AppErrorBoundary caught an error:', error, info.componentStack);
  }

  handleEmergencyExport = async (): Promise<void> => {
    this.setState({ exportStatus: 'exporting' });
    try {
      const bundle = await exportCurrentDatabaseBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `recurring-schedule-recovery-${getTodayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.setState({ exportStatus: 'done' });
    } catch (err) {
      console.error('Emergency backup export failed:', err);
      this.setState({ exportStatus: 'error' });
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--rs-canvas)] p-4 text-[var(--rs-ink)]">
        <div
          role="alert"
          className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--rs-danger-border)] bg-[var(--rs-surface)] p-6"
          style={{ boxShadow: 'var(--rs-shadow-lg)' }}
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-[var(--rs-ink)]">
                Something went wrong
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
                Your tasks and history are still stored safely in IndexedDB. You can
                reload the app or download an emergency JSON backup right now.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <pre className="max-h-24 overflow-auto rounded-lg border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] p-2.5 font-mono text-[0.6875rem] text-[var(--rs-ink-secondary)]">
              {this.state.errorMessage}
            </pre>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rs-btn-primary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload App
            </button>

            <button
              type="button"
              disabled={this.state.exportStatus === 'exporting'}
              onClick={this.handleEmergencyExport}
              className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {this.state.exportStatus === 'done'
                ? 'Backup Downloaded'
                : this.state.exportStatus === 'exporting'
                  ? 'Exporting...'
                  : 'Emergency JSON Backup'}
            </button>

            <a
              href={GITHUB_BUG_REPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--rs-danger-ink)] hover:bg-[var(--rs-danger-hover)]"
            >
              <Bug className="h-4 w-4" aria-hidden="true" />
              Report Bug
            </a>
          </div>

          {this.state.exportStatus === 'error' && (
            <p className="text-xs font-medium text-[var(--rs-danger-ink)]">
              Could not read IndexedDB directly. Try reloading first.
            </p>
          )}
        </div>
      </div>
    );
  }
}
