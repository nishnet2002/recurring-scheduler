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

const CLASS_PALETTE = [
  '#4F46E5', // Indigo 600 (6.3:1)
  '#0F766E', // Teal 700 (5.4:1)
  '#B45309', // Amber 700 (5.0:1)
  '#BE185D', // Pink 700 (6.1:1)
  '#1D4ED8', // Blue 700 (6.7:1)
  '#6D28D9', // Violet 700 (7.6:1)
  '#047857', // Emerald 700 (5.5:1)
  '#B91C1C', // Red 700 (6.5:1)
];

export function extractClassCode(taskCode: string): string {
  const normalized = taskCode.trim().toUpperCase();
  return normalized.length > 0 ? normalized[0] : '1';
}

export function getDefaultClassColor(classCode: string): string {
  if (classCode === '1') return '#4F46E5';
  if (classCode === '2') return '#0F766E';
  const charCode = classCode.charCodeAt(0) || 0;
  return CLASS_PALETTE[charCode % CLASS_PALETTE.length];
}

/**
 * Generates a unique short task code for the chosen category when a user prefers
 * to lead with a human-readable task name instead of manually inventing a code.
 */
export function generateNextTaskCode(
  existingTasks: Pick<TaskDefinition, 'id'>[],
  classCode: string,
): string {
  const prefix = extractClassCode(classCode || '1');
  const used = new Set(existingTasks.map((t) => t.id.trim().toUpperCase()));
  for (let n = 1; n <= 999; n++) {
    const candidate = `${prefix}${n}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${prefix}${Date.now().toString(36).slice(-3).toUpperCase()}`;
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
      name: 'Category 1 — Primary Periodic',
      colorHex: '#4F46E5',
      description: 'Tasks prefixed with 1 (deep/periodic 4-week inspections & items).',
    },
    {
      classCode: '2',
      name: 'Category 2 — Operational Cadence',
      colorHex: '#0F766E',
      description: 'Tasks prefixed with 2 (frequent 2-day, weekly, and C-series checks).',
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

  const fourWeekIds = [
    '1A1',
    '1B1',
    '1B2',
    '1C2',
    '1D4',
    '1E1',
    '1E2',
    '1E3',
    '1E4',
    '2CA',
    '2CB',
  ];

  const weeklyIds = ['2B', '2DA', '2DB'];

  const fourWeekTasks: TaskDefinition[] = fourWeekIds.map((id) => ({
    id,
    classCode: extractClassCode(id),
    label: `Task ${id}`,
    notes: 'Every 4 weeks recurring task (click Edit to customize label & details).',
    cadenceType: 'every_4_weeks',
    intervalDays: 28,
    effortWeight: 2,
    skipPolicy: 'skip_cycle',
    startDate,
    isActive: true,
    createdAt: now,
  }));

  const weeklyTasks: TaskDefinition[] = weeklyIds.map((id) => ({
    id,
    classCode: extractClassCode(id),
    label: `Task ${id}`,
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
    label: 'Task 2A',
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
