export const CURRENT_SCHEMA_VERSION = 4;
export const BACKUP_FORMAT_ID = 'recurring-scheduler-backup';

export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';

export const BUILD_SHA = typeof __GIT_SHA__ !== 'undefined' ? __GIT_SHA__ : 'dev';

export const BUILD_TIME = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';

export const HAS_COMMIT_SHA = /^[0-9a-f]{7,40}$/i.test(BUILD_SHA);

export const DISPLAY_VERSION = `v${APP_VERSION} · ${BUILD_SHA}`;

export const FULL_VERSION_LABEL = `v${APP_VERSION} (${BUILD_SHA})`;

export function formatBuildDate(iso: string = BUILD_TIME): string {
  if (!iso) return 'Development build';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}
