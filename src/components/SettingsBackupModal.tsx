import React from 'react';
import {
  Compass,
  Download,
  Info,
  RefreshCw,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  CURRENT_SCHEMA_VERSION,
  DISPLAY_VERSION,
  formatBuildDate,
} from '../constants/version';
import { useIsMobile } from '../hooks/useIsMobile';
import type { ScheduleSettings } from '../types/schedule';
import { checkForAppUpdate, type UpdateCheckResult } from '../utils/pwaUpdate';
import type { StorageDurabilityStatus } from '../utils/storagePersistence';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

interface SettingsBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ScheduleSettings;
  onUpdateSettings: (next: ScheduleSettings) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetSeed: () => void;
  onOpenAbout?: () => void;
  onReplayTour?: () => void;
  lastBackupAt?: string | null;
  storageDurability?: StorageDurabilityStatus;
  asPage?: boolean;
}

function formatBackupTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never exported';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Saved';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const SettingsBackupModal: React.FC<SettingsBackupModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onExportJson,
  onImportJson,
  onResetSeed,
  onOpenAbout,
  onReplayTour,
  lastBackupAt,
  storageDurability = 'unsupported',
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();

  const [draft, setDraft] = React.useState<ScheduleSettings>(settings);
  const [dailyInput, setDailyInput] = React.useState(String(settings.dailyCapacityPoints));
  const [weeklyInput, setWeeklyInput] = React.useState(String(settings.weeklyCapacityPoints));
  const [confirmReset, setConfirmReset] = React.useState(false);
  const [updateCheckState, setUpdateCheckState] = React.useState<
    'idle' | 'checking' | UpdateCheckResult
  >('idle');
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setDraft(settings);
    setDailyInput(String(settings.dailyCapacityPoints));
    setWeeklyInput(String(settings.weeklyCapacityPoints));
    setConfirmReset(false);
    setUpdateCheckState('idle');
  }, [settings, isOpen]);

  const handleCheckUpdate = async () => {
    setUpdateCheckState('checking');
    const result = await checkForAppUpdate();
    setUpdateCheckState(result);
  };

  if (!isOpen) return null;

  const saveAndClose = () => {
    onUpdateSettings({
      ...draft,
      dailyCapacityPoints: Math.min(20, Math.max(1, Number(dailyInput) || 3)),
      weeklyCapacityPoints: Math.min(80, Math.max(3, Number(weeklyInput) || 12)),
    });
    onClose();
  };

  const durabilityLabel =
    storageDurability === 'persistent'
      ? 'Protected (Persistent)'
      : storageDurability === 'best-effort'
        ? 'Standard (Best-effort)'
        : 'Browser-managed';

  const body = (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Week Starts On
          </label>
          <select
            value={draft.weekStartsOn}
            onChange={(e) =>
              setDraft({
                ...draft,
                weekStartsOn: Number(e.target.value) as 0 | 1,
              })
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:text-sm"
          >
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Daily Load Target (pts)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={20}
            value={dailyInput}
            onChange={(e) => setDailyInput(e.target.value)}
            onBlur={() => {
              const val = Math.min(20, Math.max(1, Number(dailyInput) || 3));
              setDailyInput(String(val));
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Weekly Load Target (pts)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={3}
            max={80}
            value={weeklyInput}
            onChange={(e) => setWeeklyInput(e.target.value)}
            onBlur={() => {
              const val = Math.min(80, Math.max(3, Number(weeklyInput) || 12));
              setWeeklyInput(String(val));
            }}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:text-sm"
          />
        </div>
      </div>

      {!isPageMode && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={saveAndClose}
            className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Save Settings
          </button>
        </div>
      )}

      <hr className="border-slate-200" />

      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Saved in this browser
        </h3>
        <p className="text-xs leading-relaxed text-slate-600">
          Your tasks and schedule are stored automatically in this browser&apos;s{' '}
          <strong>IndexedDB</strong>. Clearing <strong>browsing history alone</strong>{' '}
          keeps your data intact, but clearing <strong>cookies &amp; site data</strong>{' '}
          (or closing Private/Incognito windows) erases it. Export a JSON backup at any
          time.
        </p>

        <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`h-4 w-4 shrink-0 ${
                storageDurability === 'persistent' ? 'text-emerald-600' : 'text-slate-500'
              }`}
              aria-hidden="true"
            />
            <div>
              <div className="text-[11px] font-medium text-slate-500">Storage durability</div>
              <div className="font-semibold text-slate-800">{durabilityLabel}</div>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Last JSON backup</div>
            <div className="font-semibold text-slate-800">
              {formatBackupTimestamp(lastBackupAt)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Import JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportJson(file);
                onClose();
              }
            }}
          />

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
            >
              <RefreshCw className="h-4 w-4" />
              Reset to Default Seed
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onResetSeed();
                onClose();
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Confirm Reset All Data
            </button>
          )}
        </div>
      </div>

      <hr className="border-slate-200" />
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            App Version &amp; Updates
          </h3>
          <span
            title={`Built ${formatBuildDate()}`}
            className="tabular-nums rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700"
          >
            {DISPLAY_VERSION} · Schema v{CURRENT_SCHEMA_VERSION}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={updateCheckState === 'checking'}
            onClick={() => {
              void handleCheckUpdate();
            }}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 text-indigo-600 ${
                updateCheckState === 'checking' ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            {updateCheckState === 'checking' ? 'Checking...' : 'Check for updates'}
          </button>
          {onOpenAbout && (
            <button
              type="button"
              onClick={() => {
                if (!isPageMode) onClose();
                onOpenAbout();
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Info className="h-4 w-4 text-indigo-600" />
              About Us &amp; GitHub Feedback
            </button>
          )}
          {onReplayTour && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayTour();
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Compass className="h-4 w-4" />
              Replay Quick Tour
            </button>
          )}
        </div>
        {updateCheckState !== 'idle' && updateCheckState !== 'checking' && (
          <p role="status" className="text-xs text-slate-600">
            {updateCheckState === 'update-found'
              ? 'Update found — click Update in the notification banner to reload.'
              : updateCheckState === 'up-to-date'
                ? `You're running the latest build (${DISPLAY_VERSION}).`
                : 'Live service-worker update checks are active in installed/production builds.'}
          </p>
        )}
      </div>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="Settings & Backup"
        subtitle="Targets and browser storage"
        ariaLabel="Settings and Local Datastore Backup"
        onBack={onClose}
        footer={
          <button
            type="button"
            onClick={saveAndClose}
            className="w-full cursor-pointer rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-xs active:bg-indigo-700"
          >
            Save Settings
          </button>
        }
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          {body}
        </div>
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-lg"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-slate-700" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-bold text-slate-900">
            Settings &amp; Browser Backup
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close settings"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">{body}</div>
    </NativeDialog>
  );
};
