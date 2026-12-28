export type StorageDurabilityStatus = 'persistent' | 'best-effort' | 'unsupported';

export async function getStorageDurability(): Promise<StorageDurabilityStatus> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persisted !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const persisted = await navigator.storage.persisted();
    return persisted ? 'persistent' : 'best-effort';
  } catch {
    return 'unsupported';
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
