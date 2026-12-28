export type UpdateCheckResult = 'update-found' | 'up-to-date' | 'unsupported';

/**
 * Triggers a manual service-worker update check against the deployed origin.
 * If a newer build is found, Workbox fires PwaUpdateBanner's onNeedRefresh prompt.
 */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      return 'unsupported';
    }
    await registration.update();
    if (registration.waiting || registration.installing) {
      return 'update-found';
    }
    return 'up-to-date';
  } catch {
    return 'unsupported';
  }
}

/**
 * Unregisters service workers and clears Cache Storage, then reloads the page
 * so a stale cached PWA build updates cleanly without touching IndexedDB data.
 */
export async function forceRefreshAppUpdate(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }
  } catch {
    // Continue to cache clear + reload even if SW unregister fails
  }
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Continue to reload
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
