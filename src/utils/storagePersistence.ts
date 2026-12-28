export type StorageDurabilityStatus = 'persistent' | 'best-effort' | 'unsupported';

export async function getStorageDurability(): Promise<StorageDurabilityStatus> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persisted !== 'function'
  ) {
    return 'unsupported';
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const persisted = await Promise.race<boolean | null>([
      navigator.storage.persisted(),
      new Promise<null>((resolve) => {
        timeoutId = setTimeout(() => resolve(null), 2000);
      }),
    ]);
    if (persisted === null) return 'unsupported';
    return persisted ? 'persistent' : 'best-effort';
  } catch {
    return 'unsupported';
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

export async function requestPersistentStorage(): Promise<StorageDurabilityStatus> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return getStorageDurability();
  }
  try {
    const granted = await navigator.storage.persist();
    return granted ? 'persistent' : 'best-effort';
  } catch {
    return getStorageDurability();
  }
}
