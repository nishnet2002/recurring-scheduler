import {
  APP_VERSION,
  BACKUP_FORMAT_ID,
  CURRENT_SCHEMA_VERSION,
} from '../constants/version';
import {
  parseAndMigrateImportBundle,
  type LoadedAppState,
} from '../db/database';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
} from './cryptoBackup';
import { mergeScheduleStates } from './stateMerge';
import { graphemeLength } from './textSafety';

const DRIVE_FILE_NAME = 'recurring-schedule-encrypted.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const CLIENT_ID_STORAGE_KEY = 'rs-gdrive-client-id';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (err: unknown) => void;
  }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
}

interface WindowWithGsi extends Window {
  google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } };
}

export function getSavedDriveClientId(): string {
  try {
    return window.localStorage.getItem(CLIENT_ID_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDriveClientId(clientId: string): void {
  try {
    const cleaned = clientId.trim();
    if (cleaned) window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, cleaned);
    else window.localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
  } catch {
    // Ignore storage quota / privacy restrictions
  }
}

let gsiLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Drive sync is only available in browsers.'));
  }
  if ((window as WindowWithGsi).google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.append(script);
  });
  return gsiLoadPromise;
}

async function requestDriveAccessToken(clientId: string): Promise<string> {
  await loadGoogleIdentityScript();
  const oauth2 = (window as WindowWithGsi).google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services did not initialize.');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(resp.error_description || resp.error || 'Google sign-in canceled.'),
          );
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: () => reject(new Error('Google sign-in failed or was blocked.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function findDriveBackupFileId(accessToken: string): Promise<string | null> {
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('spaces', 'appDataFolder');
  url.searchParams.set('q', `name='${DRIVE_FILE_NAME}' and trashed=false`);
  url.searchParams.set('fields', 'files(id,name,modifiedTime)');
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error(`Google Drive lookup failed (HTTP ${resp.status}).`);
  }
  const data = (await resp.json()) as { files?: Array<{ id?: string }> };
  return data.files?.[0]?.id ?? null;
}

async function downloadDriveFile(
  accessToken: string,
  fileId: string,
): Promise<unknown> {
  const resp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!resp.ok) {
    throw new Error(`Google Drive download failed (HTTP ${resp.status}).`);
  }
  return resp.json();
}

async function uploadDriveFile(
  accessToken: string,
  existingFileId: string | null,
  content: string,
): Promise<void> {
  const boundary = 'rs-appdata-boundary-' + Date.now();
  const metadata = existingFileId
    ? { name: DRIVE_FILE_NAME }
    : { name: DRIVE_FILE_NAME, parents: ['appDataFolder'] };
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    content +
    `\r\n--${boundary}--`;

  const endpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

  const resp = await fetch(endpoint, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!resp.ok) {
    throw new Error(`Google Drive upload failed (HTTP ${resp.status}).`);
  }
}

export interface DriveSyncResult {
  mergedState: LoadedAppState;
  downloadedRemote: boolean;
  uploadedAt: string;
}

/**
 * Optional zero-server encrypted Google Drive AppData sync using a user-supplied OAuth Client ID.
 * Never embeds any developer secret or backend token.
 */
export async function syncWithGoogleDriveAppData(args: {
  clientId: string;
  passphrase: string;
  localState: LoadedAppState;
}): Promise<DriveSyncResult> {
  const clientId = args.clientId.trim();
  const passphrase = args.passphrase.trim();
  if (!clientId) throw new Error('Enter your Google OAuth Client ID first.');
  if (graphemeLength(passphrase) < 4) {
    throw new Error('Enter an encryption passphrase (at least 4 characters).');
  }

  const accessToken = await requestDriveAccessToken(clientId);
  const fileId = await findDriveBackupFileId(accessToken);

  let mergedState = args.localState;
  let downloadedRemote = false;

  if (fileId) {
    const remoteEnvelope = await downloadDriveFile(accessToken, fileId);
    const decrypted = await decryptJsonWithPassphrase(remoteEnvelope, passphrase);
    const { state: remoteState } = parseAndMigrateImportBundle(decrypted);
    mergedState = mergeScheduleStates(args.localState, remoteState);
    downloadedRemote = true;
  }

  const exportedAt = new Date().toISOString();
  const encryptedEnvelope = await encryptJsonWithPassphrase(
    {
      format: BACKUP_FORMAT_ID,
      appVersion: APP_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt,
      classes: mergedState.classes,
      tasks: mergedState.tasks,
      occurrences: mergedState.occurrences,
      settings: mergedState.settings,
    },
    passphrase,
  );

  await uploadDriveFile(accessToken, fileId, JSON.stringify(encryptedEnvelope));

  return { mergedState, downloadedRemote, uploadedAt: exportedAt };
}
