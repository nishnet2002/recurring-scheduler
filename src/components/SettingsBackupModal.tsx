import React from 'react';
import { Download, RefreshCw, Settings, Upload, X } from 'lucide-react';
import type { ScheduleSettings } from '../types/schedule';

interface SettingsBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ScheduleSettings;
  onUpdateSettings: (next: ScheduleSettings) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetSeed: () => void;
}

export const SettingsBackupModal: React.FC<SettingsBackupModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onExportJson,
  onImportJson,
  onResetSeed,
}) => {
  const [draft, setDraft] = React.useState<ScheduleSettings>(settings);
  const [confirmReset, setConfirmReset] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setDraft(settings);
    setConfirmReset(false);
  }, [settings, isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Local Datastore Backup"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">
              Calendar Settings & Chrome Backup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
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
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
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
                min={1}
                max={20}
                value={draft.dailyCapacityPoints}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    dailyCapacityPoints: Math.max(1, Number(e.target.value) || 3),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Weekly Load Target (pts)
              </label>
              <input
                type="number"
                min={3}
                max={80}
                value={draft.weeklyCapacityPoints}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    weeklyCapacityPoints: Math.max(3, Number(e.target.value) || 12),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onUpdateSettings(draft);
                onClose();
              }}
              className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Save Settings
            </button>
          </div>

          <hr className="border-slate-200" />

          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Chrome Local Datastore (IndexedDB)
            </h3>
            <p className="text-xs text-slate-600">
              All completed tasks, custom labels, pins, and 1-year schedules are saved
              automatically inside Chrome IndexedDB. Export JSON backups anytime.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Export JSON Backup
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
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
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Reset All Data
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
