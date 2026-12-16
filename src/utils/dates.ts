const MS_PER_DAY = 86_400_000;

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODateUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatUTCDateISO(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
  return formatUTCDateISO(parseISODateUTC(iso) + days * MS_PER_DAY);
}

export function diffDays(fromIso: string, toIso: string): number {
  return Math.round((parseISODateUTC(toIso) - parseISODateUTC(fromIso)) / MS_PER_DAY);
}

export function getDayOfWeekUTC(iso: string): number {
  return new Date(parseISODateUTC(iso)).getUTCDay(); // 0=Sun..6=Sat
}

export function getWeekStart(iso: string, weekStartsOn: 0 | 1): string {
  const dow = getDayOfWeekUTC(iso);
  const delta = (dow - weekStartsOn + 7) % 7;
  return addDays(iso, -delta);
}

export function getWeekDates(weekStartIso: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStartIso, i));
}

export function getYearMonth(iso: string): string {
  return iso.slice(0, 7);
}

export function getMonthStart(iso: string): string {
  return `${getYearMonth(iso)}-01`;
}

export function addMonths(iso: string, months: number): string {
  const [year, month] = iso.split('-').map(Number);
  return formatUTCDateISO(Date.UTC(year, month - 1 + months, 1));
}

export function getMonthDates(monthStartIso: string): string[] {
  const [year, month] = monthStartIso.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: daysInMonth }, (_, index) =>
    formatUTCDateISO(Date.UTC(year, month - 1, index + 1)),
  );
}

export function formatMonthYear(iso: string): string {
  return new Date(parseISODateUTC(iso)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatShortDate(iso: string): string {
  const dt = new Date(parseISODateUTC(iso));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatWeekdayShort(iso: string): string {
  const dt = new Date(parseISODateUTC(iso));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  });
}

export function formatFullDate(iso: string): string {
  const dt = new Date(parseISODateUTC(iso));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function maxISO(a: string, b: string): string {
  return a >= b ? a : b;
}

export function minISO(a: string, b: string): string {
  return a <= b ? a : b;
}
