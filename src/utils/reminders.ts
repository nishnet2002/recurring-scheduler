import type { TaskDefinition, TaskOccurrence } from '../types/schedule';

export const LAST_DIGEST_STORAGE_KEY = 'rs-last-digest-date';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export interface DigestSummary {
  title: string;
  body: string;
  pendingCount: number;
  totalPoints: number;
  overdueCount: number;
}

export function buildDailyDigestSummary(
  todayIso: string,
  tasks: TaskDefinition[],
  occurrences: TaskOccurrence[],
  overdueCount: number,
): DigestSummary {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const todayPending = occurrences.filter(
    (o) =>
      o.status === 'pending' &&
      o.scheduledDate === todayIso &&
      taskMap.has(o.taskId),
  );
  const pendingCount = todayPending.length;
  const totalPoints = todayPending.reduce(
    (sum, o) => sum + (taskMap.get(o.taskId)?.effortWeight ?? 1),
    0,
  );

  const parts: string[] = [];
  if (pendingCount > 0) {
    parts.push(
      `${pendingCount} ${pendingCount === 1 ? 'task' : 'tasks'} scheduled today (${totalPoints} pts)`,
    );
  } else {
    parts.push('No tasks scheduled today');
  }
  if (overdueCount > 0) {
    parts.push(`${overdueCount} overdue to catch up`);
  }

  return {
    title: 'Recurring Schedule — Daily Digest',
    body: parts.join(' · '),
    pendingCount,
    totalPoints,
    overdueCount,
  };
}

export async function showLocalNotification(
  title: string,
  body: string,
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  const options: NotificationOptions = {
    body,
    tag: 'recurring-schedule-daily-digest',
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

export function getLastDigestDate(): string | null {
  try {
    return window.localStorage.getItem(LAST_DIGEST_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setLastDigestDate(todayIso: string): void {
  try {
    window.localStorage.setItem(LAST_DIGEST_STORAGE_KEY, todayIso);
  } catch {
    // Ignore storage errors in private/restricted browsing contexts
  }
}
