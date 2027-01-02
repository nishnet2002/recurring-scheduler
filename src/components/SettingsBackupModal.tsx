import React from 'react';
import {
  Bell,
  CalendarPlus,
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
import {
  createUniqueItemId,
  graphemeLength,
  sanitizeDisplayText,
} from '../utils/textSafety';
import {
  COLOR_PALETTES,
  type ThemePreference,
  useColorPalette,
  useThemePreference,
} from '../utils/theme';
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
  const { palette: colorPalette, setPalette: setColorPalette } = useColorPalette();

  const [draft, setDraft] = React.useState<ScheduleSettings>(settings);
  const [dailyInput, setDailyInput] = React.useState(String(settings.dailyCapacityPoints));
  const [weeklyInput, setWeeklyInput] = React.useState(String(settings.weeklyCapacityPoints));
  const [selectedPackId, setSelectedPackId] = React.useState<StarterPackId>('home');
  const [confirmReplacePack, setConfirmReplacePack] = React.useState(false);
  const [pendingImportFile, setPendingImportFile] = React.useState<File | null>(null);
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

  const weekStartsOnId = React.useId();
  const dailyTargetId = React.useId();
  const weeklyTargetId = React.useId();
  const blackoutStartId = React.useId();
  const blackoutEndId = React.useId();
  const blackoutLabelId = React.useId();
  const icsRangeId = React.useId();
  const reminderTimeId = React.useId();

  React.useEffect(() => {
    setDraft(settings);
    setDailyInput(String(settings.dailyCapacityPoints));
    setWeeklyInput(String(settings.weeklyCapacityPoints));
    setConfirmReplacePack(false);
    setPendingImportFile(null);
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
    const cleanLabel = sanitizeDisplayText(blackoutLabel);
    if (graphemeLength(cleanLabel) > 40) return;
    const next = [
      ...(draft.blackoutWindows ?? []),
      {
        id: createUniqueItemId('bw'),
        startDate: blackoutStart,
        endDate: blackoutEnd,
        label: cleanLabel || 'Away',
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
          <label
            htmlFor={weekStartsOnId}
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Week Starts On
          </label>
          <select
            id={weekStartsOnId}
            value={draft.weekStartsOn}
            onChange={(e) =>
              setDraft({
                ...draft,
                weekStartsOn: Number(e.target.value) as 0 | 1,
              })
            }
            className="rs-input mt-1 w-full rounded-lg px-2.5 py-2 text-base sm:text-sm"
          >
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={dailyTargetId}
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Daily Load Target (pts)
          </label>
          <input
            id={dailyTargetId}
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
            className="rs-input tabular-nums mt-1 w-full rounded-lg px-2.5 py-2 text-base sm:text-sm"
          />
        </div>

        <div>
          <label
            htmlFor={weeklyTargetId}
            className="block text-xs font-semibold text-[var(--rs-ink-secondary)]"
          >
            Weekly Load Target (pts)
          </label>
          <input
            id={weeklyTargetId}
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
            className="rs-input tabular-nums mt-1 w-full rounded-lg px-2.5 py-2 text-base sm:text-sm"
          />
        </div>
      </div>

      <hr className="border-[var(--rs-border)]" />

      {/* Appearance (Light / Dark / System) */}
      <fieldset className="space-y-2">
        <legend className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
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
                    ? 'border-[var(--rs-accent)] bg-[var(--rs-accent-soft)] ring-1 ring-[var(--rs-accent)]'
                    : 'border-[var(--rs-border)] bg-[var(--rs-surface)] hover:bg-[var(--rs-surface-subtle)]'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--rs-ink)]">
                  <Icon
                    className="h-3.5 w-3.5 text-[var(--rs-accent-text)]"
                    aria-hidden="true"
                  />
                  {label}
                </span>
                <span className="text-[11px] text-[var(--rs-ink-muted)]">{hint}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
          Color Theme
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {COLOR_PALETTES.map((item) => {
            const active = colorPalette === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                data-swatch-palette={item.id}
                onClick={() => setColorPalette(item.id)}
                className={`flex min-h-11 cursor-pointer flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-[var(--rs-accent)] bg-[var(--rs-accent-soft)] ring-1 ring-[var(--rs-accent)]'
                    : 'border-[var(--rs-border)] bg-[var(--rs-surface)] hover:bg-[var(--rs-surface-subtle)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-4 w-full overflow-hidden rounded-md border border-[var(--rs-border)]"
                >
                  <span
                    className="h-full flex-1"
                    style={{ backgroundColor: 'var(--swatch-canvas)' }}
                  />
                  <span
                    className="h-full flex-1"
                    style={{ backgroundColor: 'var(--swatch-surface)' }}
                  />
                  <span
                    className="h-full flex-1"
                    style={{ backgroundColor: 'var(--swatch-accent)' }}
                  />
                </span>
                <span className="text-xs font-semibold text-[var(--rs-ink)]">
                  {item.label}
                </span>
                <span className="text-[11px] leading-snug text-[var(--rs-ink-muted)]">
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <hr className="border-[var(--rs-border)]" />

      {/* Vacation & Blackout Windows */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Palmtree
            className="h-4 w-4 text-[var(--rs-warning-ink)]"
            aria-hidden="true"
          />
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
            Vacation &amp; Blackout Windows
          </h2>
        </div>
        <p className="text-xs text-[var(--rs-ink-secondary)]">
          Tasks scheduled during these dates are redistributed to adjacent days and never
          count as missed streaks. Click{' '}
          <strong className="text-[var(--rs-ink)]">Save Settings</strong> to rebalance.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-4">
            <label
              htmlFor={blackoutStartId}
              className="block text-[11px] font-semibold text-[var(--rs-ink-secondary)]"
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
              className="rs-input mt-1 w-full rounded-lg px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor={blackoutEndId}
              className="block text-[11px] font-semibold text-[var(--rs-ink-secondary)]"
            >
              End date
            </label>
            <input
              id={blackoutEndId}
              type="date"
              value={blackoutEnd}
              min={blackoutStart || undefined}
              onChange={(e) => setBlackoutEnd(e.target.value)}
              className="rs-input mt-1 w-full rounded-lg px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor={blackoutLabelId}
              className="block text-[11px] font-semibold text-[var(--rs-ink-secondary)]"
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
                maxLength={120}
                className="rs-input min-w-0 flex-1 rounded-lg px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
              />
              <button
                type="button"
                onClick={handleAddBlackout}
                disabled={!blackoutStart || !blackoutEnd || blackoutStart > blackoutEnd}
                aria-label="Add blackout window"
                className="rs-btn-primary inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-8"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {(draft.blackoutWindows ?? []).length > 0 ? (
          <ul className="divide-y divide-[var(--rs-warning-border)] rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)]">
            {(draft.blackoutWindows ?? []).map((bw) => (
              <li
                key={bw.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--rs-ink)]"
              >
                <div className="min-w-0">
                  <span className="font-semibold">{bw.label || 'Away'}</span>{' '}
                  <span className="tabular-nums font-mono text-[11px] text-[var(--rs-warning-ink)]">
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
                  className="inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center rounded-md text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-[var(--rs-ink-muted)]">
            No vacation windows configured.
          </p>
        )}
      </div>

      {onApplyStarterPack && (
        <>
          <hr className="border-[var(--rs-border)]" />
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Layers
                className="h-4 w-4 text-[var(--rs-accent-text)]"
                aria-hidden="true"
              />
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
                Starter Template Packs
              </h2>
            </div>
            <p className="text-xs text-[var(--rs-ink-secondary)]">
              Add a curated routine pack into your existing schedule without wiping
              current tasks, or load it fresh.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                aria-label="Choose a starter pack"
                value={selectedPackId}
                onChange={(e) => {
                  setSelectedPackId(e.target.value as StarterPackId);
                  setConfirmReplacePack(false);
                }}
                className="rs-input flex-1 rounded-lg px-3 py-2 text-base font-medium sm:text-sm"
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
                  className="rs-btn-primary inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-xs font-semibold sm:flex-none"
                >
                  Merge Pack
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReplacePack(true)}
                  className="rs-btn-secondary inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-xs font-semibold sm:flex-none"
                >
                  Replace
                </button>
              </div>
            </div>
            {confirmReplacePack && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] p-3 text-xs text-[var(--rs-ink)] sm:flex-row sm:items-center sm:justify-between"
              >
                <p>
                  Replace your{' '}
                  <strong className="tabular-nums">{tasks.length} current tasks</strong>{' '}
                  with{' '}
                  <strong>
                    {STARTER_PACKS.find((p) => p.id === selectedPackId)?.name ??
                      selectedPackId}
                  </strong>
                  ? You can still Undo right afterward.
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReplacePack(false)}
                    className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyStarterPack(selectedPackId, 'replace');
                      setConfirmReplacePack(false);
                      onClose();
                    }}
                    className="rs-btn-danger inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  >
                    Confirm Replace
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <hr className="border-[var(--rs-border)]" />

      <div className="space-y-2.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
          Saved in this browser
        </h2>
        <p className="text-xs leading-relaxed text-[var(--rs-ink-secondary)]">
          Your tasks and schedule are stored automatically in this browser&apos;s{' '}
          <strong className="text-[var(--rs-ink)]">IndexedDB</strong>. Clearing{' '}
          <strong className="text-[var(--rs-ink)]">browsing history alone</strong> keeps
          your data intact, but clearing{' '}
          <strong className="text-[var(--rs-ink)]">cookies &amp; site data</strong> (or
          closing Private/Incognito windows) erases it. Export a JSON backup at any time.
        </p>

        <div className="rs-panel-subtle grid grid-cols-1 divide-y divide-[var(--rs-border)] rounded-xl text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="flex items-center gap-2 p-3">
            <ShieldCheck
              className={`h-4 w-4 shrink-0 ${
                storageDurability === 'persistent'
                  ? 'text-[var(--rs-success-ink)]'
                  : 'text-[var(--rs-ink-muted)]'
              }`}
              aria-hidden="true"
            />
            <div>
              <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
                Storage durability
              </div>
              <div className="font-semibold text-[var(--rs-ink)]">{durabilityLabel}</div>
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
              Last JSON backup
            </div>
            <div className="font-semibold text-[var(--rs-ink)]">
              {formatBackupTimestamp(lastBackupAt)}
            </div>
            {changesSinceBackup >= 20 && (
              <div className="mt-1 inline-flex items-center rounded-full border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-warning-ink)]">
                {changesSinceBackup} changes since backup
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onExportJson}
            className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Export JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Import JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                setPendingImportFile(file);
                setConfirmReset(false);
              }
            }}
          />

          <button
            type="button"
            onClick={() => {
              setConfirmReset(true);
              setPendingImportFile(null);
            }}
            className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-3 py-2 text-xs font-semibold text-[var(--rs-danger-ink)] hover:bg-[var(--rs-danger-hover)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Reset to Default Seed
          </button>
        </div>

        {pendingImportFile && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] p-3 text-xs text-[var(--rs-ink)] sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="min-w-0">
              Import <strong className="break-all">{pendingImportFile.name}</strong> and
              replace your{' '}
              <strong className="tabular-nums">{tasks.length} current tasks</strong>? You
              can still Undo right afterward.
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingImportFile(null)}
                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const file = pendingImportFile;
                  setPendingImportFile(null);
                  onImportJson(file);
                  onClose();
                }}
                className="rs-btn-primary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                Confirm Import
              </button>
            </div>
          </div>
        )}

        {confirmReset && (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-xl border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] p-3 text-xs text-[var(--rs-ink)] sm:flex-row sm:items-center sm:justify-between"
          >
            <p>
              This permanently clears your{' '}
              <strong className="tabular-nums">{tasks.length} tasks</strong>, archived
              history, and Undo stack, replacing them with the default seed schedule.
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetSeed();
                  setConfirmReset(false);
                  onClose();
                }}
                className="rs-btn-danger inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              >
                Confirm Reset All Data
              </button>
            </div>
          </div>
        )}
      </div>

      {onImportState &&
        onMarkBackupCompleted &&
        onLinkAutoBackupFile &&
        onReconnectAutoBackupFile &&
        onUnlinkAutoBackupFile && (
          <>
            <hr className="border-[var(--rs-border)]" />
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

      <hr className="border-[var(--rs-border)]" />

      {/* Calendar Export (.ics) & Daily Digest Reminders */}
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5">
            <CalendarPlus
              className="h-4 w-4 text-[var(--rs-accent-text)]"
              aria-hidden="true"
            />
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
              Calendar Export (.ics)
            </h2>
          </div>
          <p className="text-xs text-[var(--rs-ink-secondary)]">
            Export upcoming tasks as an RFC 5545 <code className="font-mono">.ics</code>{' '}
            file for Apple Calendar, Google Calendar, or Outlook.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label
                htmlFor={icsRangeId}
                className="block text-[11px] font-semibold text-[var(--rs-ink-secondary)]"
              >
                Date range
              </label>
              <select
                id={icsRangeId}
                value={icsRange}
                onChange={(e) => setIcsRange(Number(e.target.value) as 30 | 90 | 365)}
                className="rs-input mt-1 rounded-lg px-2.5 py-2 text-base font-medium sm:py-1.5 sm:text-xs"
              >
                <option value={30}>Next 30 days</option>
                <option value={90}>Next 90 days</option>
                <option value={365}>Next 365 days</option>
              </select>
            </div>
            <label className="rs-panel-subtle inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--rs-ink-secondary)] sm:min-h-8">
              <input
                type="checkbox"
                checked={icsIncludeAlarm}
                onChange={(e) => setIcsIncludeAlarm(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--rs-border-strong)]"
              />
              Include reminder alert
            </label>
            <button
              type="button"
              onClick={handleExportIcs}
              className="rs-btn-primary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold sm:min-h-8 sm:py-1.5"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Export .ics
            </button>
          </div>
          {icsStatusMsg && (
            <p
              role="status"
              aria-live="polite"
              className="text-xs text-[var(--rs-success-ink)]"
            >
              {icsStatusMsg}
            </p>
          )}
        </div>

        <div className="rs-panel-subtle space-y-2 rounded-xl p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Bell
                className="h-4 w-4 text-[var(--rs-accent-text)]"
                aria-hidden="true"
              />
              <h3 className="text-xs font-semibold text-[var(--rs-ink)]">
                Daily Digest Notification (Opt-in)
              </h3>
            </div>
            <span className="rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-ink-muted)]">
              {notifPerm === 'granted'
                ? 'Allowed'
                : notifPerm === 'denied'
                  ? 'Blocked'
                  : notifPerm === 'unsupported'
                    ? 'Unsupported'
                    : 'Not requested'}
            </span>
          </div>
          <p className="text-[11px] text-[var(--rs-ink-secondary)]">
            Shows a local browser summary once per day when the app is open — zero push
            servers or cloud tracking.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--rs-ink)]">
              <input
                type="checkbox"
                checked={Boolean(draft.reminders?.enabled)}
                disabled={notifPerm === 'unsupported'}
                onChange={(e) => {
                  void handleToggleReminders(e.target.checked);
                }}
                className="h-4 w-4 rounded border-[var(--rs-border-strong)]"
              />
              Enable daily digest
            </label>
            <div className="flex items-center gap-1.5">
              <label
                htmlFor={reminderTimeId}
                className="text-[11px] font-semibold text-[var(--rs-ink-secondary)]"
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
                className="rs-input rounded-lg px-2 py-1 text-base sm:text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                void handleTestNotification();
              }}
              className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
            >
              Send Test
            </button>
          </div>
          {reminderStatusMsg && (
            <p
              role="status"
              aria-live="polite"
              className="text-[11px] text-[var(--rs-ink-secondary)]"
            >
              {reminderStatusMsg}
            </p>
          )}
        </div>
      </div>

      <hr className="border-[var(--rs-border)]" />
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rs-ink-muted)]">
            App Version &amp; Updates
          </h2>
          <span
            title={`Built ${formatBuildDate()}`}
            className="tabular-nums rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--rs-ink-secondary)]"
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
            className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:cursor-wait disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 text-[var(--rs-accent-text)] ${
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
              className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
            >
              <Info
                className="h-4 w-4 text-[var(--rs-accent-text)]"
                aria-hidden="true"
              />
              About Us &amp; GitHub Feedback
            </button>
          )}
        </div>
        {updateCheckState !== 'idle' && updateCheckState !== 'checking' && (
          <p role="status" className="text-xs text-[var(--rs-ink-secondary)]">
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
            className="rs-btn-primary w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold"
          >
            Save Settings
          </button>
        }
      >
        <div className="rs-panel rounded-xl p-4">{body}</div>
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
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <div className="flex items-center gap-2">
          <Settings
            className="h-5 w-5 text-[var(--rs-ink-secondary)]"
            aria-hidden="true"
          />
          <h1 id={titleId} className="text-base font-semibold text-[var(--rs-ink)]">
            Settings &amp; Browser Backup
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rs-btn-ghost cursor-pointer rounded-lg p-1.5"
          aria-label="Close settings"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">{body}</div>

      <div
        className="sticky bottom-0 z-10 flex items-center justify-end gap-2 border-t border-[var(--rs-border)] px-4 py-3 backdrop-blur-xs sm:px-5"
        style={{ backgroundColor: 'var(--rs-header-glass)' }}
      >
        <button
          type="button"
          onClick={onClose}
          className="rs-btn-secondary cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold"
        >
          Close
        </button>
        <button
          type="button"
          onClick={saveAndClose}
          className="rs-btn-primary cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold"
        >
          Save Settings
        </button>
      </div>
    </NativeDialog>
  );
};
