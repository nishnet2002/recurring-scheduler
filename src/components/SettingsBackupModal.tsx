import React from 'react';
import {
  Bell,
  CalendarPlus,
  Compass,
  Download,
  Info,
  Layers,
  Monitor,
  Moon,
  Palmtree,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CURRENT_SCHEMA_VERSION,
  DISPLAY_VERSION,
  formatBuildDate,
} from '../constants/version';
import { STARTER_PACKS, type StarterPackId } from '../data/starterPacks';
import type { LoadedAppState } from '../db/database';
import { useIsMobile } from '../hooks/useIsMobile';
import type { AutoBackupStatus } from '../hooks/useScheduleStore';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { getTodayISO } from '../utils/dates';
import { downloadIcsFile, generateIcsCalendar } from '../utils/icsExport';
import { checkForAppUpdate, type UpdateCheckResult } from '../utils/pwaUpdate';
import {
  buildDailyDigestSummary,
  getNotificationPermission,
  requestNotificationPermission,
  showLocalNotification,
} from '../utils/reminders';
import type { StorageDurabilityStatus } from '../utils/storagePersistence';
import { type ThemePreference, useThemePreference } from '../utils/theme';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';
import { SyncTransferSection } from './SyncTransferSection';

interface SettingsBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ScheduleSettings;
  onUpdateSettings: (next: ScheduleSettings) => void;
  onApplyStarterPack?: (packId: StarterPackId, mode: 'replace' | 'merge') => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetSeed: () => void;
  onOpenAbout?: () => void;
  onReplayTour?: () => void;
  lastBackupAt?: string | null;
  storageDurability?: StorageDurabilityStatus;
  classes?: ClassMetadata[];
  tasks?: TaskDefinition[];
  occurrences?: TaskOccurrence[];
  todayIso?: string;
  overdueCount?: number;
  changesSinceBackup?: number;
  autoBackupFileName?: string | null;
  autoBackupStatus?: AutoBackupStatus;
  onImportState?: (
    incoming: LoadedAppState,
    mode: 'replace' | 'merge',
    sourceLabel: string,
  ) => void;
  onMarkBackupCompleted?: (iso?: string) => void;
  onLinkAutoBackupFile?: () => void;
  onReconnectAutoBackupFile?: () => void;
  onUnlinkAutoBackupFile?: () => void;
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
  onApplyStarterPack,
  onExportJson,
  onImportJson,
  onResetSeed,
  onOpenAbout,
  onReplayTour,
  lastBackupAt,
  storageDurability = 'unsupported',
  classes = [],
  tasks = [],
  occurrences = [],
  todayIso = getTodayISO(),
  overdueCount = 0,
  changesSinceBackup = 0,
  autoBackupFileName = null,
  autoBackupStatus = 'unsupported',
  onImportState,
  onMarkBackupCompleted,
  onLinkAutoBackupFile,
  onReconnectAutoBackupFile,
  onUnlinkAutoBackupFile,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();
  const { preference: themePref, systemScheme, setPreference: setThemePref } =
    useThemePreference();

  const [draft, setDraft] = React.useState<ScheduleSettings>(settings);
  const [dailyInput, setDailyInput] = React.useState(String(settings.dailyCapacityPoints));
  const [weeklyInput, setWeeklyInput] = React.useState(String(settings.weeklyCapacityPoints));
  const [selectedPackId, setSelectedPackId] = React.useState<StarterPackId>('home');
  const [confirmReset, setConfirmReset] = React.useState(false);
  const [updateCheckState, setUpdateCheckState] = React.useState<
    'idle' | 'checking' | UpdateCheckResult
  >('idle');
  const [blackoutStart, setBlackoutStart] = React.useState(todayIso);
  const [blackoutEnd, setBlackoutEnd] = React.useState(todayIso);
  const [blackoutLabel, setBlackoutLabel] = React.useState('');
  const [icsRange, setIcsRange] = React.useState<30 | 90 | 365>(90);
  const [icsIncludeAlarm, setIcsIncludeAlarm] = React.useState(true);
  const [icsStatusMsg, setIcsStatusMsg] = React.useState('');
  const [reminderStatusMsg, setReminderStatusMsg] = React.useState('');
  const [notifPerm, setNotifPerm] = React.useState<NotificationPermission | 'unsupported'>(
    () => getNotificationPermission(),
  );
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const blackoutStartId = React.useId();
  const blackoutEndId = React.useId();
  const blackoutLabelId = React.useId();
  const icsRangeId = React.useId();
  const reminderTimeId = React.useId();

  React.useEffect(() => {
    setDraft(settings);
    setDailyInput(String(settings.dailyCapacityPoints));
    setWeeklyInput(String(settings.weeklyCapacityPoints));
    setConfirmReset(false);
    setUpdateCheckState('idle');
    setIcsStatusMsg('');
    setReminderStatusMsg('');
    setNotifPerm(getNotificationPermission());
  }, [settings, isOpen]);

  const handleCheckUpdate = async () => {
    setUpdateCheckState('checking');
    const result = await checkForAppUpdate();
    setUpdateCheckState(result);
  };

  const handleAddBlackout = () => {
    if (!blackoutStart || !blackoutEnd || blackoutStart > blackoutEnd) return;
    const next = [
      ...(draft.blackoutWindows ?? []),
      {
        id: `bw-${Date.now().toString(36)}`,
        startDate: blackoutStart,
        endDate: blackoutEnd,
        label: blackoutLabel.trim() || 'Away',
      },
    ];
    setDraft({ ...draft, blackoutWindows: next });
    setBlackoutLabel('');
  };

  const handleExportIcs = () => {
    const content = generateIcsCalendar({
      occurrences,
      tasks,
      classes,
      fromDate: todayIso,
      rangeDays: icsRange,
      includeAlarm: icsIncludeAlarm,
      alarmTime: draft.reminders?.time ?? '08:30',
    });
    downloadIcsFile(content, `recurring-schedule-${icsRange}d-${todayIso}.ics`);
    setIcsStatusMsg(`Exported next ${icsRange} days as .ics calendar file.`);
  };

  const handleToggleReminders = async (enabled: boolean) => {
    setReminderStatusMsg('');
    if (enabled) {
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
      if (perm === 'unsupported') {
        setReminderStatusMsg('Browser notifications are not supported in this browser.');
        return;
      }
      if (perm !== 'granted') {
        setReminderStatusMsg('Notification permission was denied in browser settings.');
        return;
      }
    }
    setDraft({
      ...draft,
      reminders: {
        enabled,
        time: draft.reminders?.time ?? '08:30',
      },
    });
  };

  const handleTestNotification = async () => {
    setReminderStatusMsg('');
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
    if (perm !== 'granted') {
      setReminderStatusMsg(
        perm === 'unsupported'
          ? 'Browser notifications are not supported here.'
          : 'Grant notification permission to send a test digest.',
      );
      return;
    }
    const summary = buildDailyDigestSummary(todayIso, tasks, occurrences, overdueCount);
    const shown = await showLocalNotification(summary.title, summary.body);
    setReminderStatusMsg(
      shown
        ? `Sent test notification: "${summary.body}".`
        : 'Could not display notification in this environment.',
    );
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

      {/* Appearance (Light / Dark / System) */}
      <fieldset className="space-y-2">
        <legend className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Appearance
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                id: 'system' as ThemePreference,
                label: 'System',
                hint: `Currently ${systemScheme}`,
                Icon: Monitor,
              },
              {
                id: 'light' as ThemePreference,
                label: 'Light',
                hint: 'Always light',
                Icon: Sun,
              },
              {
                id: 'dark' as ThemePreference,
                label: 'Dark',
                hint: 'Always dark',
                Icon: Moon,
              },
            ] as const
          ).map(({ id, label, hint, Icon }) => {
            const active = themePref === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setThemePref(id)}
                className={`flex min-h-11 cursor-pointer flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Icon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  {label}
                </span>
                <span className="text-[10px] text-slate-500">{hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <hr className="border-slate-200" />

      {/* Vacation & Blackout Windows */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Palmtree className="h-4 w-4 text-amber-700" aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Vacation &amp; Blackout Windows
          </h3>
        </div>
        <p className="text-xs text-slate-600">
          Tasks scheduled during these dates are redistributed to adjacent days and
          never count as missed streaks. Click <strong>Save Settings</strong> to
          rebalance.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <label
              htmlFor={blackoutStartId}
              className="block text-[11px] font-semibold text-slate-700"
            >
              Start date
            </label>
            <input
              id={blackoutStartId}
              type="date"
              value={blackoutStart}
              onChange={(e) => {
                const nextStart = e.target.value;
                setBlackoutStart(nextStart);
                if (nextStart && blackoutEnd < nextStart) setBlackoutEnd(nextStart);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor={blackoutEndId}
              className="block text-[11px] font-semibold text-slate-700"
            >
              End date
            </label>
            <input
              id={blackoutEndId}
              type="date"
              value={blackoutEnd}
              min={blackoutStart || undefined}
              onChange={(e) => setBlackoutEnd(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor={blackoutLabelId}
              className="block text-[11px] font-semibold text-slate-700"
            >
              Label (optional)
            </label>
            <div className="mt-1 flex items-center gap-1.5">
              <input
                id={blackoutLabelId}
                type="text"
                value={blackoutLabel}
                onChange={(e) => setBlackoutLabel(e.target.value)}
                placeholder="e.g. Trip"
                maxLength={40}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
              />
              <button
                type="button"
                onClick={handleAddBlackout}
                disabled={!blackoutStart || !blackoutEnd || blackoutStart > blackoutEnd}
                aria-label="Add blackout window"
                className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-amber-700 px-2.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-8"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {(draft.blackoutWindows ?? []).length > 0 ? (
          <ul className="space-y-1.5">
            {(draft.blackoutWindows ?? []).map((bw) => (
              <li
                key={bw.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950"
              >
                <div className="min-w-0">
                  <span className="font-semibold">{bw.label || 'Away'}</span>{' '}
                  <span className="tabular-nums text-[11px] text-amber-900">
                    ({bw.startDate} – {bw.endDate})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      blackoutWindows: (draft.blackoutWindows ?? []).filter(
                        (item) => item.id !== bw.id,
                      ),
                    })
                  }
                  aria-label={`Remove ${bw.label || 'blackout window'}`}
                  className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-md text-amber-900 hover:bg-amber-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-slate-500">No vacation windows configured.</p>
        )}
      </div>

      {onApplyStarterPack && (
        <>
          <hr className="border-slate-200" />
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Starter Template Packs
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Add a curated routine pack into your existing schedule without wiping
              current tasks, or load it fresh.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                aria-label="Choose a starter pack"
                value={selectedPackId}
                onChange={(e) => setSelectedPackId(e.target.value as StarterPackId)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
              >
                {STARTER_PACKS.filter((p) => p.id !== 'blank').map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.name}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyStarterPack(selectedPackId, 'merge');
                    onClose();
                  }}
                  className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:flex-none"
                >
                  Merge Pack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyStarterPack(selectedPackId, 'replace');
                    onClose();
                  }}
                  className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
                >
                  Replace
                </button>
              </div>
            </div>
          </div>
        </>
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
            {changesSinceBackup >= 20 && (
              <div className="mt-1 inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                {changesSinceBackup} changes since backup
              </div>
            )}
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
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Confirm Reset All Data
            </button>
          )}
        </div>
      </div>

      {onImportState &&
        onMarkBackupCompleted &&
        onLinkAutoBackupFile &&
        onReconnectAutoBackupFile &&
        onUnlinkAutoBackupFile && (
          <>
            <hr className="border-slate-200" />
            <SyncTransferSection
              currentState={{ classes, tasks, occurrences, settings }}
              changesSinceBackup={changesSinceBackup}
              autoBackupFileName={autoBackupFileName}
              autoBackupStatus={autoBackupStatus}
              onImportState={onImportState}
              onMarkBackupCompleted={onMarkBackupCompleted}
              onLinkAutoBackupFile={onLinkAutoBackupFile}
              onReconnectAutoBackupFile={onReconnectAutoBackupFile}
              onUnlinkAutoBackupFile={onUnlinkAutoBackupFile}
            />
          </>
        )}

      <hr className="border-slate-200" />

      {/* Calendar Export (.ics) & Daily Digest Reminders */}
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5">
            <CalendarPlus className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Calendar Export (.ics)
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Export upcoming tasks as an RFC 5545 <code>.ics</code> file for Apple
            Calendar, Google Calendar, or Outlook.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label
                htmlFor={icsRangeId}
                className="block text-[11px] font-semibold text-slate-700"
              >
                Date range
              </label>
              <select
                id={icsRangeId}
                value={icsRange}
                onChange={(e) => setIcsRange(Number(e.target.value) as 30 | 90 | 365)}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium text-slate-800 sm:py-1.5 sm:text-xs"
              >
                <option value={30}>Next 30 days</option>
                <option value={90}>Next 90 days</option>
                <option value={365}>Next 365 days</option>
              </select>
            </div>
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 sm:min-h-8">
              <input
                type="checkbox"
                checked={icsIncludeAlarm}
                onChange={(e) => setIcsIncludeAlarm(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Include reminder alert
            </label>
            <button
              type="button"
              onClick={handleExportIcs}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 sm:min-h-8 sm:py-1.5"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .ics
            </button>
          </div>
          {icsStatusMsg && (
            <p role="status" aria-live="polite" className="text-xs text-emerald-800">
              {icsStatusMsg}
            </p>
          )}
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h4 className="text-xs font-bold text-slate-800">
                Daily Digest Notification (Opt-in)
              </h4>
            </div>
            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              {notifPerm === 'granted'
                ? 'Allowed'
                : notifPerm === 'denied'
                  ? 'Blocked'
                  : notifPerm === 'unsupported'
                    ? 'Unsupported'
                    : 'Not requested'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600">
            Shows a local browser summary once per day when the app is open — zero
            push servers or cloud tracking.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={Boolean(draft.reminders?.enabled)}
                disabled={notifPerm === 'unsupported'}
                onChange={(e) => {
                  void handleToggleReminders(e.target.checked);
                }}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Enable daily digest
            </label>
            <div className="flex items-center gap-1.5">
              <label
                htmlFor={reminderTimeId}
                className="text-[11px] font-semibold text-slate-700"
              >
                Digest time
              </label>
              <input
                id={reminderTimeId}
                type="time"
                value={draft.reminders?.time ?? '08:30'}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    reminders: {
                      enabled: Boolean(draft.reminders?.enabled),
                      time: e.target.value || '08:30',
                    },
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                void handleTestNotification();
              }}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Send Test
            </button>
          </div>
          {reminderStatusMsg && (
            <p role="status" aria-live="polite" className="text-[11px] text-slate-700">
              {reminderStatusMsg}
            </p>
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
