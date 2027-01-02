import type {
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addDays } from './dates';
import { sanitizeDisplayText, segmentGraphemes } from './textSafety';

/**
 * Escapes text per RFC 5545 §3.3.11 (backslash, semicolon, comma, newline).
 */
export function escapeIcsText(raw: string): string {
  return sanitizeDisplayText(raw, { multiline: true, trim: false })
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Folds content lines longer than 75 UTF-8 octets using CRLF + single space per RFC 5545 §3.1,
 * never splitting inside a Unicode grapheme cluster (ZWJ emojis, flags, skin tones, variation selectors).
 */
export function foldIcsLine(line: string): string {
  const safeLine = sanitizeDisplayText(line, { multiline: false, trim: false });
  const encoder = new TextEncoder();
  if (encoder.encode(safeLine).length <= 75) return safeLine;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const grapheme of segmentGraphemes(safeLine)) {
    const chBytes = encoder.encode(grapheme).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (current && currentBytes + chBytes > limit) {
      parts.push(current);
      current = grapheme;
      currentBytes = chBytes;
    } else {
      current += grapheme;
      currentBytes += chBytes;
    }
  }
  if (current) parts.push(current);
  return parts.join('\r\n ');
}

function isoToCompactDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function formatUtcStamp(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function buildDescription(occ: TaskOccurrence, task: TaskDefinition): string {
  const lines: string[] = [];
  if (task.notes.trim()) lines.push(task.notes.trim());
  if (task.checklist && task.checklist.length > 0) {
    const doneSet = new Set(occ.completedChecklistIds ?? []);
    lines.push('Checklist:');
    for (const step of task.checklist) {
      lines.push(`${doneSet.has(step.id) ? '[x]' : '[ ]'} ${step.text}`);
    }
  }
  if (occ.note?.trim()) lines.push(`Occurrence note: ${occ.note.trim()}`);
  lines.push(`Effort: ${task.effortWeight} pt${task.effortWeight === 1 ? '' : 's'} · Code: ${task.id}`);
  return lines.join('\n');
}

function sanitizeCategoryName(name: string): string {
  return name.split('—')[0].replace(/^Class\s+/i, 'Category ').trim();
}

function buildAlarmLines(alarmTime: string, summary: string): string[] {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(alarmTime.trim());
  const hh = match ? Number(match[1]) : 8;
  const mm = match ? Number(match[2]) : 30;
  return [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    foldIcsLine(`DESCRIPTION:${escapeIcsText(summary)}`),
    `TRIGGER:PT${hh}H${mm}M0S`,
    'END:VALARM',
  ];
}

function buildVEventLines(args: {
  occ: TaskOccurrence;
  task: TaskDefinition;
  classMeta?: ClassMetadata;
  dtStamp: string;
  includeAlarm?: boolean;
  alarmTime?: string;
}): string[] {
  const { occ, task, classMeta, dtStamp, includeAlarm, alarmTime } = args;
  const start = isoToCompactDate(occ.scheduledDate);
  const end = isoToCompactDate(addDays(occ.scheduledDate, 1));
  const summary = `[${task.id}] ${task.label}`;
  const description = buildDescription(occ, task);
  const lines = [
    'BEGIN:VEVENT',
    foldIcsLine(`UID:${occ.occurrenceId}@recurring-scheduler.local`),
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`),
    foldIcsLine(`DESCRIPTION:${escapeIcsText(description)}`),
    `STATUS:${occ.status === 'completed' ? 'COMPLETED' : 'CONFIRMED'}`,
  ];
  if (classMeta) {
    lines.push(
      foldIcsLine(`CATEGORIES:${escapeIcsText(sanitizeCategoryName(classMeta.name))}`),
    );
  }
  if (includeAlarm) {
    lines.push(...buildAlarmLines(alarmTime ?? '08:30', summary));
  }
  lines.push('END:VEVENT');
  return lines;
}

export interface GenerateIcsOptions {
  occurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  fromDate: string;
  rangeDays: 30 | 90 | 365;
  includeAlarm?: boolean;
  alarmTime?: string;
  calendarName?: string;
}

export function generateIcsCalendar(options: GenerateIcsOptions): string {
  const {
    occurrences,
    tasks,
    classes,
    fromDate,
    rangeDays,
    includeAlarm = false,
    alarmTime = '08:30',
    calendarName = 'Recurring Schedule',
  } = options;
  const toDate = addDays(fromDate, Math.max(1, rangeDays) - 1);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.classCode, c]));
  const dtStamp = formatUtcStamp();

  const eligible = occurrences
    .filter(
      (o) =>
        o.status !== 'skipped' &&
        o.scheduledDate >= fromDate &&
        o.scheduledDate <= toDate &&
        taskMap.has(o.taskId),
    )
    .toSorted((a, b) =>
      a.scheduledDate === b.scheduledDate
        ? a.taskId.localeCompare(b.taskId)
        : a.scheduledDate.localeCompare(b.scheduledDate),
    );

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Recurring Schedule//Local-First Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    foldIcsLine(`X-WR-CALNAME:${escapeIcsText(calendarName)}`),
  ];

  for (const occ of eligible) {
    const task = taskMap.get(occ.taskId)!;
    lines.push(
      ...buildVEventLines({
        occ,
        task,
        classMeta: classMap.get(task.classCode),
        dtStamp,
        includeAlarm,
        alarmTime,
      }),
    );
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}

export function generateSingleEventIcs(
  occ: TaskOccurrence,
  task: TaskDefinition,
  classMeta?: ClassMetadata,
  includeAlarm = true,
  alarmTime = '08:30',
): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Recurring Schedule//Local-First Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...buildVEventLines({
      occ,
      task,
      classMeta,
      dtStamp: formatUtcStamp(),
      includeAlarm,
      alarmTime,
    }),
    'END:VCALENDAR',
    '',
  ];
  return lines.join('\r\n');
}

export function buildGoogleCalendarUrl(
  occ: TaskOccurrence,
  task: TaskDefinition,
  classMeta?: ClassMetadata,
): string {
  const start = isoToCompactDate(occ.scheduledDate);
  const end = isoToCompactDate(addDays(occ.scheduledDate, 1));
  const title = `[${task.id}] ${task.label}`;
  const detailsParts = [buildDescription(occ, task)];
  if (classMeta) {
    detailsParts.push(`Category: ${sanitizeCategoryName(classMeta.name)}`);
  }
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', title);
  url.searchParams.set('dates', `${start}/${end}`);
  url.searchParams.set('details', detailsParts.join('\n\n'));
  return url.toString();
}

export function downloadIcsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
