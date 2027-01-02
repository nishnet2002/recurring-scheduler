import {
  extractClassCode,
  generateNextTaskCode,
  getDefaultClassColor,
  normalizeClassCode,
} from '../data/seedData';
import type {
  CadenceType,
  ChecklistItem,
  ClassMetadata,
  NthWeekdayRule,
  RecurrenceMode,
  ScheduleSettings,
  SkipPolicy,
  TaskDefinition,
} from '../types/schedule';
import { base64ToBytes, bytesToBase64 } from './cryptoBackup';
import {
  normalizeCompareKey,
  normalizeTaskCode,
  sanitizeDisplayText,
} from './textSafety';
import { normalizeAllowedWeekdays } from './weekdayRules';

export const SHARE_PACK_FORMAT_ID = 'recurring-scheduler-pack';

export interface SanitizedRoutineTask {
  id: string;
  classCode: string;
  label: string;
  notes: string;
  cadenceType: CadenceType;
  intervalDays: number;
  effortWeight: number;
  skipPolicy: SkipPolicy;
  allowedWeekdays?: number[];
  recurrenceMode?: RecurrenceMode;
  nthWeekdayRule?: NthWeekdayRule;
  checklist?: ChecklistItem[];
}

/**
 * Shareable routine pack stripped of all personal completion history, occurrence notes,
 * pinned dates, start dates, and vacation/blackout windows.
 */
export interface SanitizedRoutinePack {
  format: typeof SHARE_PACK_FORMAT_ID;
  version: 1;
  name: string;
  description: string;
  classes: ClassMetadata[];
  tasks: SanitizedRoutineTask[];
  recommendedDailyPoints?: number;
  recommendedWeeklyPoints?: number;
}

const VALID_CADENCES = new Set<CadenceType>([
  'every_n_days',
  'weekly',
  'biweekly',
  'every_4_weeks',
  'monthly',
  'quarterly',
  'semi_annual',
  'annual',
]);

export function buildSanitizedRoutinePack(args: {
  name: string;
  description: string;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  settings?: ScheduleSettings;
}): SanitizedRoutinePack {
  const activeTasks = args.tasks.filter((t) => t.isActive);
  const usedClassCodes = new Set(activeTasks.map((t) => t.classCode));
  const sanitizedClasses = args.classes
    .filter((c) => usedClassCodes.has(c.classCode))
    .map((c) => ({
      classCode: c.classCode,
      name: sanitizeDisplayText(c.name) || `Category ${c.classCode}`,
      colorHex: c.colorHex,
      description: sanitizeDisplayText(c.description, { multiline: true }),
    }));

  const sanitizedTasks: SanitizedRoutineTask[] = activeTasks.map((t) => ({
    id: normalizeTaskCode(t.id, `${t.classCode}1`),
    classCode: t.classCode,
    label: sanitizeDisplayText(t.label) || `Task ${t.id}`,
    notes: sanitizeDisplayText(t.notes, { multiline: true, trim: false }),
    cadenceType: t.cadenceType,
    intervalDays: t.intervalDays,
    effortWeight: t.effortWeight,
    skipPolicy: t.skipPolicy,
    ...(t.allowedWeekdays && t.allowedWeekdays.length > 0
      ? { allowedWeekdays: normalizeAllowedWeekdays(t.allowedWeekdays) }
      : {}),
    ...(t.recurrenceMode === 'floating' ? { recurrenceMode: 'floating' } : {}),
    ...(t.nthWeekdayRule ? { nthWeekdayRule: { ...t.nthWeekdayRule } } : {}),
    ...(t.checklist && t.checklist.length > 0
      ? {
          checklist: t.checklist
            .map((s) => ({ id: s.id, text: sanitizeDisplayText(s.text) }))
            .filter((s) => s.text.length > 0),
        }
      : {}),
  }));

  return {
    format: SHARE_PACK_FORMAT_ID,
    version: 1,
    name: sanitizeDisplayText(args.name) || 'Shared Routine Pack',
    description:
      sanitizeDisplayText(args.description, { multiline: true }) ||
      'Curated recurring task preset.',
    classes: sanitizedClasses,
    tasks: sanitizedTasks,
    ...(args.settings
      ? {
          recommendedDailyPoints: args.settings.dailyCapacityPoints,
          recommendedWeeklyPoints: args.settings.weeklyCapacityPoints,
        }
      : {}),
  };
}

export function encodeSharePackToParam(pack: SanitizedRoutinePack): string {
  const bytes = new TextEncoder().encode(JSON.stringify(pack));
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function encodeSharePackToUrl(
  pack: SanitizedRoutinePack,
  baseUrl?: string,
): string {
  const originBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://nishnet2002.github.io/recurring-scheduler/');
  const cleanBase = originBase.split('#')[0];
  return `${cleanBase}#/import-pack?pack=${encodeSharePackToParam(pack)}`;
}

export function validateSanitizedRoutinePack(raw: unknown): SanitizedRoutinePack {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid routine pack format.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== SHARE_PACK_FORMAT_ID) {
    throw new Error('File or link is not a Recurring Schedule routine pack.');
  }
  if (!Array.isArray(obj.tasks) || obj.tasks.length === 0) {
    throw new Error('Routine pack does not contain any tasks.');
  }

  const seenPackIds = new Set<string>();
  const tasks: SanitizedRoutineTask[] = obj.tasks.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Invalid task at index ${idx} in routine pack.`);
    }
    const t = entry as Record<string, unknown>;
    const rawId = typeof t.id === 'string' ? t.id : `P${idx + 1}`;
    const baseId = normalizeTaskCode(rawId, `P${idx + 1}`);
    let id = baseId;
    let suffix = 2;
    while (seenPackIds.has(id)) {
      id = `${baseId.slice(0, Math.max(1, 16 - String(suffix).length))}${suffix}`;
      suffix++;
    }
    seenPackIds.add(id);

    const classCode =
      typeof t.classCode === 'string' && t.classCode.trim()
        ? normalizeClassCode(t.classCode, extractClassCode(id))
        : extractClassCode(id);
    const cadenceType = t.cadenceType as CadenceType;
    if (!VALID_CADENCES.has(cadenceType)) {
      throw new Error(`Task "${id}" in routine pack has an invalid cadence.`);
    }
    const effort = Number(t.effortWeight);
    const interval = Number(t.intervalDays);

    let nthWeekdayRule: NthWeekdayRule | undefined;
    if (
      t.nthWeekdayRule &&
      typeof t.nthWeekdayRule === 'object' &&
      !Array.isArray(t.nthWeekdayRule)
    ) {
      const r = t.nthWeekdayRule as Record<string, unknown>;
      const nth = Number(r.nth);
      const weekday = Number(r.weekday);
      if (
        [1, 2, 3, 4, -1].includes(nth) &&
        Number.isInteger(weekday) &&
        weekday >= 0 &&
        weekday <= 6
      ) {
        nthWeekdayRule = { nth: nth as NthWeekdayRule['nth'], weekday };
      }
    }

    const checklist: ChecklistItem[] | undefined = Array.isArray(t.checklist)
      ? t.checklist
          .filter((item): item is Record<string, unknown> =>
            Boolean(item && typeof item === 'object' && !Array.isArray(item)),
          )
          .map((item, i) => ({
            id:
              typeof item.id === 'string' && sanitizeDisplayText(item.id)
                ? sanitizeDisplayText(item.id)
                : `step-${i + 1}`,
            text: typeof item.text === 'string' ? sanitizeDisplayText(item.text) : '',
          }))
          .filter((item) => item.text.length > 0)
          .slice(0, 8)
      : undefined;

    const cleanLabel = typeof t.label === 'string' ? sanitizeDisplayText(t.label) : '';
    const cleanNotes =
      typeof t.notes === 'string'
        ? sanitizeDisplayText(t.notes, { multiline: true, trim: false })
        : '';

    return {
      id,
      classCode,
      label: cleanLabel || `Task ${id}`,
      notes: cleanNotes,
      cadenceType,
      intervalDays: Number.isFinite(interval)
        ? Math.min(365, Math.max(1, Math.round(interval)))
        : 7,
      effortWeight: Number.isFinite(effort)
        ? Math.min(5, Math.max(1, Math.round(effort)))
        : 1,
      skipPolicy: t.skipPolicy === 'reschedule_soonest' ? 'reschedule_soonest' : 'skip_cycle',
      ...(Array.isArray(t.allowedWeekdays)
        ? { allowedWeekdays: normalizeAllowedWeekdays(t.allowedWeekdays.map(Number)) }
        : {}),
      ...(t.recurrenceMode === 'floating' ? { recurrenceMode: 'floating' } : {}),
      ...(nthWeekdayRule ? { nthWeekdayRule } : {}),
      ...(checklist && checklist.length > 0 ? { checklist } : {}),
    };
  });

  const classes: ClassMetadata[] = Array.isArray(obj.classes)
    ? obj.classes
        .filter((c): c is Record<string, unknown> =>
          Boolean(c && typeof c === 'object' && !Array.isArray(c)),
        )
        .map((c) => {
          const code =
            typeof c.classCode === 'string' && c.classCode.trim()
              ? normalizeClassCode(c.classCode, '1')
              : '1';
          const cleanName = typeof c.name === 'string' ? sanitizeDisplayText(c.name) : '';
          const cleanDesc =
            typeof c.description === 'string'
              ? sanitizeDisplayText(c.description, { multiline: true })
              : '';
          return {
            classCode: code,
            name: cleanName || `Category ${code}`,
            colorHex:
              typeof c.colorHex === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(c.colorHex.trim())
                ? c.colorHex.trim()
                : getDefaultClassColor(code),
            description: cleanDesc,
          };
        })
    : [];

  return {
    format: SHARE_PACK_FORMAT_ID,
    version: 1,
    name:
      typeof obj.name === 'string' && sanitizeDisplayText(obj.name)
        ? sanitizeDisplayText(obj.name)
        : 'Shared Routine Pack',
    description:
      typeof obj.description === 'string'
        ? sanitizeDisplayText(obj.description, { multiline: true })
        : '',
    classes,
    tasks,
    ...(typeof obj.recommendedDailyPoints === 'number'
      ? { recommendedDailyPoints: Math.min(20, Math.max(1, Math.round(obj.recommendedDailyPoints))) }
      : {}),
    ...(typeof obj.recommendedWeeklyPoints === 'number'
      ? { recommendedWeeklyPoints: Math.min(80, Math.max(3, Math.round(obj.recommendedWeeklyPoints))) }
      : {}),
  };
}

export function decodeSharePackFromString(raw: string): SanitizedRoutinePack {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Paste a share link or routine pack JSON.');

  // Raw JSON
  if (trimmed.startsWith('{')) {
    return validateSanitizedRoutinePack(JSON.parse(trimmed));
  }

  // Extract ?pack=... from full URL or hash route
  let param = trimmed;
  const packIdx = trimmed.indexOf('pack=');
  if (packIdx >= 0) {
    const queryStr = trimmed.slice(packIdx);
    const params = new URLSearchParams(queryStr);
    param = params.get('pack') ?? '';
  }
  if (!param) throw new Error('No routine pack payload found in link.');

  let b64 = param.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const bytes = base64ToBytes(b64);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return validateSanitizedRoutinePack(JSON.parse(text));
}

export function mergeSanitizedRoutinePack(
  existingClasses: ClassMetadata[],
  existingTasks: TaskDefinition[],
  pack: SanitizedRoutinePack,
  startDate: string,
): { classes: ClassMetadata[]; tasks: TaskDefinition[]; addedTasks: TaskDefinition[] } {
  const now = new Date().toISOString();
  const nextClasses = [...existingClasses];
  for (const cls of pack.classes) {
    if (!nextClasses.some((c) => c.classCode === cls.classCode)) {
      nextClasses.push(cls);
    }
  }

  const nextTasks = [...existingTasks];
  const addedTasks: TaskDefinition[] = [];
  const existingLabels = new Set(existingTasks.map((t) => normalizeCompareKey(t.label)));

  for (const pt of pack.tasks) {
    if (existingLabels.has(normalizeCompareKey(pt.label))) continue;
    const id = nextTasks.some((t) => t.id === pt.id)
      ? generateNextTaskCode(nextTasks, pt.classCode)
      : pt.id;
    const created: TaskDefinition = {
      ...pt,
      id,
      startDate,
      isActive: true,
      createdAt: now,
    };
    if (!nextClasses.some((c) => c.classCode === created.classCode)) {
      nextClasses.push({
        classCode: created.classCode,
        name: `Category ${created.classCode}`,
        colorHex: getDefaultClassColor(created.classCode),
        description: '',
      });
    }
    nextTasks.push(created);
    addedTasks.push(created);
    existingLabels.add(normalizeCompareKey(created.label));
  }

  return { classes: nextClasses, tasks: nextTasks, addedTasks };
}

export function buildStateFromRoutinePack(
  pack: SanitizedRoutinePack,
  startDate: string,
): { classes: ClassMetadata[]; tasks: TaskDefinition[] } {
  const merged = mergeSanitizedRoutinePack([], [], pack, startDate);
  return { classes: merged.classes, tasks: merged.tasks };
}
