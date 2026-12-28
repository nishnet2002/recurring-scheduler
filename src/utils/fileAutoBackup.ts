import type { ScheduleExportBundle } from '../types/schedule';

interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

interface PermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

interface FileHandleWithPermissions extends FileSystemFileHandle {
  queryPermission?: (desc?: PermissionDescriptor) => Promise<PermissionState>;
  requestPermission?: (desc?: PermissionDescriptor) => Promise<PermissionState>;
}

interface WindowWithSavePicker extends Window {
  showSaveFilePicker?: (opts?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>;
}

export function isFileAutoBackupSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as WindowWithSavePicker).showSaveFilePicker === 'function'
  );
}

export async function pickAutoBackupFile(
  suggestedName = 'recurring-schedule-backup.json',
): Promise<FileSystemFileHandle> {
  if (!isFileAutoBackupSupported()) {
    throw new Error(
      'Automatic folder backup requires a browser with the File System Access API (Chrome, Edge, or desktop Chromium).',
    );
  }
  const picker = (window as WindowWithSavePicker).showSaveFilePicker!;
  return picker({
    suggestedName,
    types: [
      {
        description: 'Recurring Schedule JSON Backup',
        accept: { 'application/json': ['.json'] },
      },
    ],
  });
}

export async function checkFileHandlePermission(
  handle: FileSystemFileHandle,
  requestIfNeeded = false,
): Promise<PermissionState> {
  const ext = handle as FileHandleWithPermissions;
  if (typeof ext.queryPermission === 'function') {
    const state = await ext.queryPermission({ mode: 'readwrite' });
    if (state === 'granted' || !requestIfNeeded) return state;
  }
  if (requestIfNeeded && typeof ext.requestPermission === 'function') {
    return ext.requestPermission({ mode: 'readwrite' });
  }
  return 'prompt';
}

export async function writeBundleToFileHandle(
  handle: FileSystemFileHandle,
  bundle: ScheduleExportBundle,
): Promise<void> {
  const permission = await checkFileHandlePermission(handle, false);
  if (permission !== 'granted') {
    throw new Error('Permission required to write to the linked backup file.');
  }
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(bundle, null, 2));
  await writable.close();
}
