import React from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  FolderSync,
  KeyRound,
  QrCode,
  ShieldAlert,
  Unlink,
  Upload,
} from 'lucide-react';
import {
  createFullExportBundle,
  parseAndMigrateImportBundle,
  type LoadedAppState,
} from '../db/database';
import type { AutoBackupStatus } from '../hooks/useScheduleStore';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
  isCryptoAvailable,
} from '../utils/cryptoBackup';
import { getTodayISO } from '../utils/dates';
import {
  getSavedDriveClientId,
  saveDriveClientId,
  syncWithGoogleDriveAppData,
} from '../utils/googleDriveSync';
import { decodeSyncCode, encodeQrMatrix, encodeSyncCode } from '../utils/syncCode';

interface SyncTransferSectionProps {
  currentState: LoadedAppState;
  changesSinceBackup: number;
  autoBackupFileName: string | null;
  autoBackupStatus: AutoBackupStatus;
  onImportState: (
    incoming: LoadedAppState,
    mode: 'replace' | 'merge',
    sourceLabel: string,
  ) => void;
  onMarkBackupCompleted: (iso?: string) => void;
  onLinkAutoBackupFile: () => void;
  onReconnectAutoBackupFile: () => void;
  onUnlinkAutoBackupFile: () => void;
}

export const SyncTransferSection: React.FC<SyncTransferSectionProps> = ({
  currentState,
  changesSinceBackup,
  autoBackupFileName,
  autoBackupStatus,
  onImportState,
  onMarkBackupCompleted,
  onLinkAutoBackupFile,
  onReconnectAutoBackupFile,
  onUnlinkAutoBackupFile,
}) => {
  const [syncMode, setSyncMode] = React.useState<'compact' | 'full'>('compact');
  const [syncPassphrase, setSyncPassphrase] = React.useState('');
  const [generatedCode, setGeneratedCode] = React.useState('');
  const [syncStatusMsg, setSyncStatusMsg] = React.useState('');
  const [copyFeedback, setCopyFeedback] = React.useState('');
  const [copyOk, setCopyOk] = React.useState<boolean | null>(null);
  const lastCopyMsgRef = React.useRef('');
  const copyTimerRef = React.useRef<number | null>(null);

  const [incomingCode, setIncomingCode] = React.useState('');
  const [importPassphrase, setImportPassphrase] = React.useState('');
  const [backupPassphrase, setBackupPassphrase] = React.useState('');
  const [driveClientId, setDriveClientId] = React.useState(() => getSavedDriveClientId());
  const [driveBusy, setDriveBusy] = React.useState(false);
  const [cryptoStatusMsg, setCryptoStatusMsg] = React.useState('');
  const encFileRef = React.useRef<HTMLInputElement>(null);

  const syncPassId = React.useId();
  const incomingCodeId = React.useId();
  const importPassId = React.useId();
  const backupPassId = React.useId();
  const driveClientIdInputId = React.useId();

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const qrMatrix = React.useMemo(
    () => (generatedCode ? encodeQrMatrix(generatedCode) : null),
    [generatedCode],
  );

  const handleGenerateCode = async () => {
    setSyncStatusMsg('');
    try {
      const code = await encodeSyncCode(currentState, {
        compact: syncMode === 'compact',
        passphrase: syncPassphrase.trim() || undefined,
      });
      setGeneratedCode(code);
      onMarkBackupCompleted();
      setSyncStatusMsg(
        syncMode === 'compact'
          ? `Compact sync code ready (${code.length} chars — ${code.length <= 1800 ? 'scannable QR shown below' : 'copy text to share'}).`
          : `Full backup sync code ready (${code.length} chars).`,
      );
    } catch (err) {
      setSyncStatusMsg(
        err instanceof Error ? err.message : 'Failed to generate sync code.',
      );
    }
  };

  const announceCopy = (ok: boolean) => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    let msg = ok ? 'Copied' : 'Copy failed';
    if (msg === lastCopyMsgRef.current) msg += '\u00A0';
    lastCopyMsgRef.current = msg;
    setCopyOk(ok);
    setCopyFeedback(msg);
    copyTimerRef.current = window.setTimeout(() => {
      setCopyOk(null);
      setCopyFeedback('');
    }, 2200);
  };

  const handleCopyCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      announceCopy(true);
    } catch {
      try {
        const prevFocus = document.activeElement as HTMLElement | null;
        const field = document.createElement('textarea');
        field.value = generatedCode;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
        document.body.append(field);
        field.select();
        const ok = document.execCommand('copy');
        field.remove();
        prevFocus?.focus({ preventScroll: true });
        announceCopy(ok);
      } catch {
        announceCopy(false);
      }
    }
  };

  const handleImportCode = async (mode: 'merge' | 'replace') => {
    setSyncStatusMsg('');
    try {
      const { state } = await decodeSyncCode(incomingCode, importPassphrase);
      onImportState(state, mode, mode === 'merge' ? 'Merge sync code' : 'Replace from sync code');
      setIncomingCode('');
      setSyncStatusMsg(
        mode === 'merge'
          ? 'Merged incoming sync code with your local schedule.'
          : 'Replaced local schedule from sync code.',
      );
    } catch (err) {
      setSyncStatusMsg(
        err instanceof Error ? err.message : 'Could not decode sync code.',
      );
    }
  };

  const handleDownloadEncrypted = async () => {
    setCryptoStatusMsg('');
    try {
      const bundle = await createFullExportBundle(currentState);
      const envelope = await encryptJsonWithPassphrase(bundle, backupPassphrase.trim());
      const blob = new Blob([JSON.stringify(envelope, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `recurring-schedule-${getTodayISO()}.rsenc.json`;
      a.click();
      URL.revokeObjectURL(url);
      onMarkBackupCompleted(bundle.exportedAt);
      setCryptoStatusMsg('Downloaded AES-256-GCM encrypted backup.');
    } catch (err) {
      setCryptoStatusMsg(
        err instanceof Error ? err.message : 'Failed to encrypt backup.',
      );
    }
  };

  const handleImportEncryptedFile = async (file: File) => {
    setCryptoStatusMsg('');
    try {
      const text = await file.text();
      const decrypted = await decryptJsonWithPassphrase(
        JSON.parse(text),
        backupPassphrase.trim(),
      );
      const { state } = parseAndMigrateImportBundle(decrypted);
      onImportState(state, 'merge', 'Import encrypted backup');
      setCryptoStatusMsg('Decrypted and merged encrypted backup.');
    } catch (err) {
      setCryptoStatusMsg(
        err instanceof Error ? err.message : 'Failed to decrypt backup file.',
      );
    }
  };

  const handleDriveSync = async () => {
    setCryptoStatusMsg('');
    setDriveBusy(true);
    try {
      saveDriveClientId(driveClientId);
      const result = await syncWithGoogleDriveAppData({
        clientId: driveClientId,
        passphrase: backupPassphrase.trim(),
        localState: currentState,
      });
      if (result.downloadedRemote) {
        onImportState(result.mergedState, 'replace', 'Google Drive AppData sync');
      }
      onMarkBackupCompleted(result.uploadedAt);
      setCryptoStatusMsg(
        result.downloadedRemote
          ? 'Synced & merged encrypted schedule with Google Drive AppData.'
          : 'Uploaded initial encrypted backup to Google Drive AppData.',
      );
    } catch (err) {
      setCryptoStatusMsg(
        err instanceof Error ? err.message : 'Google Drive sync failed.',
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const needsBackupNudge = changesSinceBackup >= 20;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <QrCode className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Multi-Device Sync &amp; Auto-Backup
          </h3>
        </div>
        {needsBackupNudge && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {changesSinceBackup} changes since backup
          </span>
        )}
      </div>

      {needsBackupNudge && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
          You have made <strong>{changesSinceBackup} changes</strong> since your last
          export or sync. Download a backup or generate a sync code below to keep your
          schedule safe.
        </div>
      )}

      {/* Zero-backend Sync Code & QR */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div>
          <h4 className="text-xs font-bold text-slate-900">
            QR &amp; Sync Code Transfer (Zero Server)
          </h4>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Copy a compressed code or scan the QR to move your schedule directly between
            phone and desktop.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
            <input
              type="radio"
              name="sync-code-mode"
              checked={syncMode === 'compact'}
              onChange={() => setSyncMode('compact')}
            />
            Compact QR (tasks + settings)
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
            <input
              type="radio"
              name="sync-code-mode"
              checked={syncMode === 'full'}
              onChange={() => setSyncMode('full')}
            />
            Full code (includes history)
          </label>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor={syncPassId}
              className="block text-[11px] font-medium text-slate-600"
            >
              Optional encryption passphrase
            </label>
            <input
              id={syncPassId}
              type="password"
              autoComplete="off"
              value={syncPassphrase}
              onChange={(e) => setSyncPassphrase(e.target.value)}
              placeholder="Leave blank for plain compressed code"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleGenerateCode()}
            className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            Generate Code / QR
          </button>
        </div>

        {generatedCode && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
            {qrMatrix && (
              <div className="flex justify-center rounded-lg bg-white p-2">
                <svg
                  role="img"
                  aria-label="QR code for schedule transfer"
                  viewBox={`0 0 ${qrMatrix.size} ${qrMatrix.size}`}
                  className="h-44 w-44 max-w-full rounded border border-slate-200 bg-white"
                  shapeRendering="crispEdges"
                >
                  <rect width={qrMatrix.size} height={qrMatrix.size} fill="#FFFFFF" />
                  {qrMatrix.data.map((row, y) =>
                    row.map((dark, x) =>
                      dark ? (
                        <rect
                          key={`${x}-${y}`}
                          x={x}
                          y={y}
                          width={1}
                          height={1}
                          fill="#0F172A"
                        />
                      ) : null,
                    ),
                  )}
                </svg>
              </div>
            )}

            <div className="flex items-start gap-2">
              <textarea
                readOnly
                aria-label="Generated sync code"
                rows={2}
                value={generatedCode}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
              />
              <div className="relative flex shrink-0 flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  aria-label="Copy sync code"
                  className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copyOk ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Copy
                </button>
                <span
                  role="status"
                  className={`text-[10px] font-semibold transition-opacity ${
                    copyFeedback ? 'opacity-100 text-slate-700' : 'opacity-0'
                  }`}
                >
                  {copyFeedback}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2 border-t border-slate-200 pt-2.5">
          <label
            htmlFor={incomingCodeId}
            className="block text-[11px] font-semibold text-slate-700"
          >
            Paste sync code from another device
          </label>
          <textarea
            id={incomingCodeId}
            rows={2}
            value={incomingCode}
            onChange={(e) => setIncomingCode(e.target.value)}
            placeholder="RS4Q.... or RS4F.... or RS4E...."
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
          />
          {incomingCode.trim().startsWith('RS4E.') && (
            <div>
              <label
                htmlFor={importPassId}
                className="block text-[11px] font-medium text-slate-600"
              >
                Passphrase for encrypted code
              </label>
              <input
                id={importPassId}
                type="password"
                autoComplete="off"
                value={importPassphrase}
                onChange={(e) => setImportPassphrase(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!incomingCode.trim()}
              onClick={() => void handleImportCode('merge')}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Merge Code
            </button>
            <button
              type="button"
              disabled={!incomingCode.trim()}
              onClick={() => void handleImportCode('replace')}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Replace Local
            </button>
          </div>
        </div>

        {syncStatusMsg && (
          <p role="status" className="text-xs font-medium text-slate-700">
            {syncStatusMsg}
          </p>
        )}
      </div>

      {/* File System Access API Auto-Backup */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex items-center gap-1.5">
          <FolderSync className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h4 className="text-xs font-bold text-slate-900">
            Local / iCloud / Dropbox Auto-Backup
          </h4>
        </div>
        {autoBackupStatus === 'unsupported' ? (
          <p className="text-[11px] text-slate-600">
            Direct folder auto-backup isn&apos;t supported in this browser (requires
            Chrome, Edge, or desktop Chromium). Use manual JSON export or Sync Codes
            instead.
          </p>
        ) : (
          <>
            <p className="text-[11px] text-slate-600">
              {autoBackupStatus === 'ready' && autoBackupFileName
                ? `Auto-saving changes to "${autoBackupFileName}".`
                : autoBackupStatus === 'needs-permission' && autoBackupFileName
                  ? `Paused — grant permission again to keep updating "${autoBackupFileName}".`
                  : 'Link a .json file inside a local or cloud-synced folder (iCloud, Dropbox, Drive) to auto-save changes.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {autoBackupStatus === 'needs-permission' && (
                <button
                  type="button"
                  onClick={onReconnectAutoBackupFile}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <FolderSync className="h-3.5 w-3.5" aria-hidden="true" />
                  Resume Auto-Backup
                </button>
              )}
              <button
                type="button"
                onClick={onLinkAutoBackupFile}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FolderSync className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                {autoBackupFileName ? 'Change Backup File' : 'Link Auto-Backup File'}
              </button>
              {autoBackupFileName && (
                <button
                  type="button"
                  onClick={onUnlinkAutoBackupFile}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  Unlink
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Encrypted Backup & Optional Google Drive AppData Sync */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="flex items-center gap-1.5">
          <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h4 className="text-xs font-bold text-slate-900">
            Encrypted Backup (AES-256) &amp; Google Drive Sync
          </h4>
        </div>
        {!isCryptoAvailable() ? (
          <p className="text-[11px] text-slate-600">
            Encryption requires a secure browser context (HTTPS or localhost).
          </p>
        ) : (
          <>
            <div>
              <label
                htmlFor={backupPassId}
                className="block text-[11px] font-medium text-slate-600"
              >
                Encryption passphrase (stays on your device)
              </label>
              <input
                id={backupPassId}
                type="password"
                autoComplete="off"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
                placeholder="At least 4 characters"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={backupPassphrase.trim().length < 4}
                onClick={() => void handleDownloadEncrypted()}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Export Encrypted
              </button>
              <button
                type="button"
                disabled={backupPassphrase.trim().length < 4}
                onClick={() => encFileRef.current?.click()}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Import &amp; Merge Encrypted
              </button>
              <input
                ref={encFileRef}
                type="file"
                accept="application/json,.rsenc.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportEncryptedFile(f);
                  e.target.value = '';
                }}
              />
            </div>

            <details className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
              <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700">
                <Cloud className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                Optional: Google Drive AppData Sync
              </summary>
              <div className="mt-2.5 space-y-2">
                <p className="text-[11px] text-slate-600">
                  Stores your encrypted backup inside your private Google Drive AppData
                  folder using your own OAuth Web Client ID (with `drive.appdata` scope).
                  No developer server sees your data.
                </p>
                <div>
                  <label
                    htmlFor={driveClientIdInputId}
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Google OAuth Client ID
                  </label>
                  <input
                    id={driveClientIdInputId}
                    type="text"
                    value={driveClientId}
                    onChange={(e) => setDriveClientId(e.target.value)}
                    placeholder="123456-abc.apps.googleusercontent.com"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px]"
                  />
                </div>
                <button
                  type="button"
                  disabled={
                    driveBusy ||
                    !driveClientId.trim() ||
                    backupPassphrase.trim().length < 4
                  }
                  onClick={() => void handleDriveSync()}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  {driveBusy ? 'Syncing…' : 'Sync with Google Drive'}
                </button>
              </div>
            </details>

            {cryptoStatusMsg && (
              <p role="status" className="text-xs font-medium text-slate-700">
                {cryptoStatusMsg}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};
