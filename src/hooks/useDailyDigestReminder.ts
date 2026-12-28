import React from 'react';
import type {
  ReminderSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import {
  buildDailyDigestSummary,
  getLastDigestDate,
  getNotificationPermission,
  setLastDigestDate,
  showLocalNotification,
} from '../utils/reminders';

function isAtOrAfterReminderTime(timeHHMM: string, now: Date): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeHHMM.trim());
  const targetMinutes = match ? Number(match[1]) * 60 + Number(match[2]) : 8 * 60 + 30;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  return currentMinutes >= targetMinutes;
}

export function useDailyDigestReminder(args: {
  reminders?: ReminderSettings;
  todayIso: string;
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  overdueCount: number;
}): void {
  const { reminders, todayIso, tasks, occurrences, overdueCount } = args;

  React.useEffect(() => {
    if (!reminders?.enabled || tasks.length === 0) return;
    if (getNotificationPermission() !== 'granted') return;

    const maybeNotify = () => {
      if (getLastDigestDate() === todayIso) return;
      if (!isAtOrAfterReminderTime(reminders.time, new Date())) return;
      const summary = buildDailyDigestSummary(todayIso, tasks, occurrences, overdueCount);
      if (summary.pendingCount === 0 && summary.overdueCount === 0) return;
      setLastDigestDate(todayIso);
      void showLocalNotification(summary.title, summary.body);
    };

    maybeNotify();
    const timerId = window.setInterval(maybeNotify, 60_000);
    return () => window.clearInterval(timerId);
  }, [reminders?.enabled, reminders?.time, todayIso, tasks, occurrences, overdueCount]);
}
