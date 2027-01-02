import type {
  CadenceType,
  ClassMetadata,
  NthWeekdayRule,
  RecurrenceMode,
  ScheduleSettings,
  TaskDefinition,
} from '../types/schedule';
import { getTodayISO } from '../utils/dates';
import { formatNthWeekdayRule } from '../utils/weekdayRules';

export const CLASS_PALETTE = [
  '#2F6F5E', // Pine (5.9:1)
  '#3B6B8C', // Slate Blue (5.7:1)
  '#A65D3B', // Terracotta (4.9:1)
  '#6B7B3A', // Olive (4.7:1)
  '#8A5A44', // Umber (5.8:1)
  '#2B7A78', // Sea Teal (5.1:1)
  '#B45309', // Amber (5.0:1)
  '#52606D', // Stone (6.5:1)
] as const;

export function extractClassCode(taskCode: string): string {
  const normalized = taskCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return normalized.length > 0 ? normalized[0] : '1';
}

/**
 * Normalizes a category key (supports both legacy 1-char codes like '1'/'H'
 * and multi-char keys like 'HEALTH' or 'WORK2', up to 16 chars).
 */
export function normalizeClassCode(raw: string, fallback = '1'): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .replace(/_{2,}/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 16)
    .replace(/[_-]+$/g, '');
  return cleaned || fallback;
}

/**
 * Generates a unique, readable category key from a human category name
 * (e.g., "Health & Fitness" -> "HEALTH", avoiding collisions with existing keys).
 */
export function generateClassCodeFromName(
  name: string,
  existingCodes: Iterable<string>,
): string {
  const used = new Set(Array.from(existingCodes, (c) => c.trim().toUpperCase()));
  const words = name
    .normalize('NFC')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let base = 'CAT';
  if (words.length > 0) {
    base = words[0].slice(0, 8);
  }
  base = normalizeClassCode(base, 'CAT');

  if (!used.has(base)) return base;
  for (let n = 2; n <= 999; n++) {
    const candidate = `${base.slice(0, 12)}${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `CAT${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function getDefaultClassColor(classCode: string): string {
  if (classCode === '1') return '#2F6F5E';
  if (classCode === '2') return '#3B6B8C';
  let hash = 0;
  for (let i = 0; i < classCode.length; i++) {
    hash = (hash * 31 + classCode.charCodeAt(i)) >>> 0;
  }
  return CLASS_PALETTE[hash % CLASS_PALETTE.length];
}

export function pickNextCategoryColor(
  existingClasses: Pick<ClassMetadata, 'colorHex'>[],
): string {
  const used = new Set(existingClasses.map((c) => c.colorHex.trim().toUpperCase()));
  const unused = CLASS_PALETTE.find((hex) => !used.has(hex.toUpperCase()));
  return unused ?? CLASS_PALETTE[existingClasses.length % CLASS_PALETTE.length];
}

/**
 * Full human-readable category name (normalizes legacy "Class X" -> "Category X"
 * without altering user-authored category names).
 */
export function formatCategoryDisplayName(
  cls: Pick<ClassMetadata, 'name'> | undefined,
  fallbackCode: string,
): string {
  const raw = cls?.name?.trim();
  if (!raw) return `Category ${fallbackCode}`;
  return raw.replace(/^Class\s+/i, 'Category ');
}

/**
 * Concise category name for compact chips and task cards. Only strips the
 * legacy seed subtitle ("Category 1 — Primary Periodic" -> "Category 1");
 * user-defined names remain untouched.
 */
export function formatCategoryShortName(
  cls: Pick<ClassMetadata, 'name'> | undefined,
  fallbackCode: string,
): string {
  const full = formatCategoryDisplayName(cls, fallbackCode);
  if (/^Category\s+[A-Z0-9_-]+\s*—/i.test(full)) {
    return full.split('—')[0].trim();
  }
  return full;
}

/**
 * Generates a unique short task code for the chosen category when a user prefers
 * to lead with a human-readable task name instead of manually inventing a code.
 */
export function generateNextTaskCode(
  existingTasks: Pick<TaskDefinition, 'id'>[],
  classCode: string,
): string {
  const cleaned = normalizeClassCode(classCode || '1', '1').replace(/[^A-Z0-9]/g, '');
  const prefix = cleaned.length <= 2 ? cleaned : cleaned.slice(0, 2);
  const used = new Set(existingTasks.map((t) => t.id.trim().toUpperCase()));
  for (let n = 1; n <= 999; n++) {
    const candidate = `${prefix || 'T'}${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix || 'T'}${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

export function defaultIntervalForCadence(cadence: CadenceType): number {
  switch (cadence) {
    case 'every_n_days':
      return 2;
    case 'weekly':
      return 7;
    case 'biweekly':
      return 14;
    case 'every_4_weeks':
      return 28;
    case 'monthly':
      return 30;
    case 'quarterly':
      return 90;
    case 'semi_annual':
      return 180;
    case 'annual':
      return 365;
  }
}

export function formatCadenceLabel(
  cadence: CadenceType,
  intervalDays: number,
  nthWeekdayRule?: NthWeekdayRule,
  recurrenceMode?: RecurrenceMode,
): string {
  let base: string;
  switch (cadence) {
    case 'every_n_days':
      base = intervalDays === 1 ? 'Daily' : `Every ${intervalDays} Days`;
      break;
    case 'weekly':
      base = 'Weekly';
      break;
    case 'biweekly':
      base = 'Biweekly (2 Wks)';
      break;
    case 'every_4_weeks':
      base = 'Every 4 Weeks';
      break;
    case 'monthly':
      base = 'Monthly';
      break;
    case 'quarterly':
      base = 'Quarterly (3 Mos)';
      break;
    case 'semi_annual':
      base = 'Semi-Annual (6 Mos)';
      break;
    case 'annual':
      base = 'Annual (Yearly)';
      break;
  }
  if (nthWeekdayRule) base = `${base} · ${formatNthWeekdayRule(nthWeekdayRule)}`;
  if (recurrenceMode === 'floating') base = `${base} · Floating`;
  return base;
}

export function createSeedClasses(): ClassMetadata[] {
  return [
    {
      classCode: '1',
      name: 'Home & Maintenance',
      colorHex: '#2F6F5E',
      description: 'Deep periodic 4-week inspections and home maintenance routines.',
    },
    {
      classCode: '2',
      name: 'Daily & Weekly Habits',
      colorHex: '#3B6B8C',
      description: 'Frequent multi-day, weekly, and recurring household checks.',
    },
  ];
}

export function createSeedSettings(startDate = getTodayISO()): ScheduleSettings {
  return {
    horizonStartDate: startDate,
    horizonDays: 365,
    weekStartsOn: 1,
    dailyCapacityPoints: 3,
    weeklyCapacityPoints: 15,
  };
}

export function createSeedTasks(startDate = getTodayISO()): TaskDefinition[] {
  const now = new Date().toISOString();

  const fourWeekSeeds: readonly { id: string; label: string }[] = [
    { id: '1A1', label: 'Replace HVAC Air Filter' },
    { id: '1B1', label: 'Clean Dishwasher Filter' },
    { id: '1B2', label: 'Descale Coffee Maker' },
    { id: '1C2', label: 'Test Smoke & CO Alarms' },
    { id: '1D4', label: 'Vacuum Fridge Coils' },
    { id: '1E1', label: 'Deep Clean Bathroom Tile' },
    { id: '1E2', label: 'Wipe Kitchen Cabinets' },
    { id: '1E3', label: 'Wash Window Tracks' },
    { id: '1E4', label: 'Refresh Pantry Inventory' },
    { id: '2CA', label: 'Review Monthly Budget' },
    { id: '2CB', label: 'Run Cloud Photo Backup' },
  ];

  const weeklySeeds: readonly { id: string; label: string }[] = [
    { id: '2B', label: 'Vacuum High-Traffic Floors' },
    { id: '2DA', label: 'Wash Bedding & Towels' },
    { id: '2DB', label: 'Tidy Desk & Inbox Zero' },
  ];

  const fourWeekTasks: TaskDefinition[] = fourWeekSeeds.map(({ id, label }) => ({
    id,
    classCode: extractClassCode(id),
    label,
    notes: 'Every 4 weeks recurring task (click Edit to customize label & details).',
    cadenceType: 'every_4_weeks',
    intervalDays: 28,
    effortWeight: 2,
    skipPolicy: 'skip_cycle',
    startDate,
    isActive: true,
    createdAt: now,
  }));

  const weeklyTasks: TaskDefinition[] = weeklySeeds.map(({ id, label }) => ({
    id,
    classCode: extractClassCode(id),
    label,
    notes: 'Weekly recurring task.',
    cadenceType: 'weekly',
    intervalDays: 7,
    effortWeight: 1,
    skipPolicy: 'skip_cycle',
    startDate,
    isActive: true,
    createdAt: now,
  }));

  const twoDayTask: TaskDefinition = {
    id: '2A',
    classCode: extractClassCode('2A'),
    label: 'Water Indoor Plants',
    notes: 'Every 2 days recurring task.',
    cadenceType: 'every_n_days',
    intervalDays: 2,
    effortWeight: 1,
    skipPolicy: 'skip_cycle',
    startDate,
    isActive: true,
    createdAt: now,
  };

  return [...fourWeekTasks, ...weeklyTasks, twoDayTask];
}
