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
