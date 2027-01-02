import type {
  CadenceType,
  ClassMetadata,
  SkipPolicy,
  TaskDefinition,
} from '../types/schedule';
import { getTodayISO } from '../utils/dates';
import { normalizeCompareKey } from '../utils/textSafety';
import {
  createSeedClasses,
  createSeedTasks,
  defaultIntervalForCadence,
  generateNextTaskCode,
} from './seedData';

export type StarterPackId =
  | 'home'
  | 'wellness'
  | 'vehicle'
  | 'devops'
  | 'classic'
  | 'blank';

interface PackTaskSeed {
  id: string;
  classCode: string;
  label: string;
  notes: string;
  cadenceType: CadenceType;
  intervalDays?: number;
  effortWeight: number;
  skipPolicy?: SkipPolicy;
  allowedWeekdays?: number[];
}

export interface StarterPack {
  id: StarterPackId;
  name: string;
  tagline: string;
  badge?: string;
  previewItems: string[];
  classes: ClassMetadata[];
  tasks: PackTaskSeed[];
}

export const STARTER_PACKS: StarterPack[] = [
  {
    id: 'home',
    name: 'Home Maintenance',
    tagline: 'Keep appliances, filters, and safety checks effortlessly on rotation.',
    badge: 'Popular',
    previewItems: [
      'Replace HVAC air filter',
      'Clean dishwasher filter',
      'Test smoke & CO alarms',
      'Descale kettle / coffee maker',
    ],
    classes: [
      {
        classCode: 'H',
        name: 'Home Care',
        colorHex: '#0F766E',
        description: 'Appliances, filters, cleaning, and home safety checks.',
      },
    ],
    tasks: [
      {
        id: 'H1',
        classCode: 'H',
        label: 'Replace HVAC Air Filter',
        notes: 'Check filter size & airflow arrow; note MERV rating when done.',
        cadenceType: 'every_4_weeks',
        effortWeight: 2,
      },
      {
        id: 'H2',
        classCode: 'H',
        label: 'Clean Dishwasher & Washer Filters',
        notes: 'Rinse drain trap, wipe door gasket, run hot rinse cycle.',
        cadenceType: 'every_4_weeks',
        effortWeight: 2,
      },
      {
        id: 'H3',
        classCode: 'H',
        label: 'Descale Coffee Maker & Kettle',
        notes: 'Run descaling solution or vinegar cycle, then flush twice with water.',
        cadenceType: 'every_4_weeks',
        effortWeight: 1,
      },
      {
        id: 'H4',
        classCode: 'H',
        label: 'Test Smoke & CO Alarms',
        notes: 'Press test buttons across all rooms and vacuum dust around sensors.',
        cadenceType: 'monthly',
        effortWeight: 1,
      },
      {
        id: 'H5',
        classCode: 'H',
        label: 'Deep Clean Fridge & Pantry Check',
        notes: 'Wipe shelves, toss expired items, and restock staples list.',
        cadenceType: 'biweekly',
        effortWeight: 2,
        allowedWeekdays: [0, 6],
      },
      {
        id: 'H6',
        classCode: 'H',
        label: 'Vacuum & Mop High-Traffic Floors',
        notes: 'Kitchen, entryway, and living room sweep + damp mop.',
        cadenceType: 'weekly',
        effortWeight: 2,
      },
    ],
  },
  {
    id: 'wellness',
    name: 'Personal Wellness & Admin',
    tagline: 'Bills, backups, meal planning, and personal resets without overwhelm.',
    previewItems: [
      'Review monthly budget & bills',
      'Cloud & photo backup check',
      'Weekly meal prep plan',
      'Wash bedding & towels',
    ],
    classes: [
      {
        classCode: 'P',
        name: 'Personal & Admin',
        colorHex: '#4F46E5',
        description: 'Finances, backups, personal routines, and weekly resets.',
      },
    ],
    tasks: [
      {
        id: 'P1',
        classCode: 'P',
        label: 'Review Monthly Budget & Bills',
        notes: 'Verify autopay statements, subscriptions, and savings transfers.',
        cadenceType: 'monthly',
        effortWeight: 2,
      },
      {
        id: 'P2',
        classCode: 'P',
        label: 'Cloud & Photo Backup Check',
        notes: 'Confirm phone photos, important docs, and password vault synced.',
        cadenceType: 'every_4_weeks',
        effortWeight: 2,
      },
      {
        id: 'P3',
        classCode: 'P',
        label: 'Weekly Meal Prep & Groceries',
        notes: 'Plan 4–5 dinners and build a clean grocery list.',
        cadenceType: 'weekly',
        effortWeight: 2,
        allowedWeekdays: [0, 6],
      },
      {
        id: 'P4',
        classCode: 'P',
        label: 'Wash Bedding & Bath Towels',
        notes: 'Hot wash sheets and pillowcases; swap fresh towels.',
        cadenceType: 'weekly',
        effortWeight: 1,
      },
      {
        id: 'P5',
        classCode: 'P',
        label: 'Inbox, Downloads & Desk Zero',
        notes: 'Archive old emails, clear Downloads folder, tidy desk.',
        cadenceType: 'biweekly',
        effortWeight: 1,
        allowedWeekdays: [1, 2, 3, 4, 5],
      },
      {
        id: 'P6',
        classCode: 'P',
        label: 'Water Indoor Plants & Check Soil',
        notes: 'Check moisture before watering; rotate pots toward sunlight.',
        cadenceType: 'every_n_days',
        intervalDays: 3,
        effortWeight: 1,
      },
    ],
  },
  {
    id: 'vehicle',
    name: 'Vehicle & Yard Care',
    tagline: 'Simple outdoor & car upkeep spaced across comfortable weekends.',
    previewItems: [
      'Check tire pressure & treads',
      'Wash car & wipe interior',
      'Check wiper fluid & oil',
      'Lawn mowing / yard tidy',
    ],
    classes: [
      {
        classCode: 'V',
        name: 'Vehicle & Yard',
        colorHex: '#B45309',
        description: 'Car maintenance, fluids, exterior wash, and yard care.',
      },
    ],
    tasks: [
      {
        id: 'V1',
        classCode: 'V',
        label: 'Check Tire Pressure & Treads',
        notes: 'Check cold PSI against door-jamb sticker including spare.',
        cadenceType: 'every_4_weeks',
        effortWeight: 2,
        allowedWeekdays: [0, 6],
      },
      {
        id: 'V2',
        classCode: 'V',
        label: 'Check Oil & Windshield Fluid',
        notes: 'Top up washer fluid and check dipstick level & color.',
        cadenceType: 'every_4_weeks',
        effortWeight: 1,
      },
      {
        id: 'V3',
        classCode: 'V',
        label: 'Wash Car & Vacuum Interior',
        notes: 'Rinse undercarriage, wipe dashboard, shake out floor mats.',
        cadenceType: 'biweekly',
        effortWeight: 2,
        allowedWeekdays: [0, 6],
      },
      {
        id: 'V4',
        classCode: 'V',
        label: 'Mow Lawn / Sweep Patio & Porch',
        notes: 'Trim edges, blow leaves, and clear outdoor drains.',
        cadenceType: 'weekly',
        effortWeight: 3,
        allowedWeekdays: [0, 6],
      },
    ],
  },
  {
    id: 'devops',
    name: 'DevOps & Solo-Founder',
    tagline: 'Security, backups, dependency updates, and cost hygiene on autopilot.',
    previewItems: [
      'Verify database backup restore',
      'Review error logs & uptime',
      'Update dependencies & CVEs',
      'Monthly cloud cost audit',
    ],
    classes: [
      {
        classCode: 'D',
        name: 'DevOps & Ops',
        colorHex: '#6D28D9',
        description: 'Reliability, security, backups, and infrastructure hygiene.',
      },
    ],
    tasks: [
      {
        id: 'D1',
        classCode: 'D',
        label: 'Verify Database Backup Restore',
        notes: 'Run a test restore into staging and check row counts.',
        cadenceType: 'every_4_weeks',
        effortWeight: 3,
        allowedWeekdays: [1, 2, 3, 4, 5],
      },
      {
        id: 'D2',
        classCode: 'D',
        label: 'Monthly Cloud Cost & Quota Audit',
        notes: 'Inspect billing spikes, idle snapshots, and expiring credits.',
        cadenceType: 'monthly',
        effortWeight: 2,
        allowedWeekdays: [1, 2, 3, 4, 5],
      },
      {
        id: 'D3',
        classCode: 'D',
        label: 'Rotate Secrets & Review Access',
        notes: 'Audit PATs, SSH keys, and unused third-party OAuth tokens.',
        cadenceType: 'every_4_weeks',
        effortWeight: 2,
        allowedWeekdays: [1, 2, 3, 4, 5],
      },
      {
        id: 'D4',
        classCode: 'D',
        label: 'Dependency & Security Patch Sweep',
        notes: 'Run audit checks, patch minor/security deps, verify CI green.',
        cadenceType: 'biweekly',
        effortWeight: 2,
        allowedWeekdays: [1, 2, 3, 4, 5],
      },
      {
        id: 'D5',
        classCode: 'D',
        label: 'Review Error Logs & Uptime Alerts',
        notes: 'Triage new Sentry/log spikes and check slow endpoints.',
        cadenceType: 'weekly',
        effortWeight: 1,
        allowedWeekdays: [1, 2, 3, 4, 5],
      },
    ],
  },
  {
    id: 'classic',
    name: 'Classic 15 Sample',
    tagline: 'The original 15 balanced 4-week, weekly, and 2-day demo tasks.',
    previewItems: ['11 four-week routines', '3 weekly checks', '1 every-2-days check'],
    classes: createSeedClasses(),
    tasks: [],
  },
  {
    id: 'blank',
    name: 'Blank Slate',
    tagline: 'Start empty and create your own recurring routines from scratch.',
    previewItems: ['Zero preloaded tasks', 'Add your first task immediately'],
    classes: createSeedClasses(),
    tasks: [],
  },
];

export function getStarterPack(packId: StarterPackId): StarterPack {
  return STARTER_PACKS.find((p) => p.id === packId) ?? STARTER_PACKS[0];
}

export function buildStarterPackContent(
  packId: StarterPackId,
  startDate: string = getTodayISO(),
): { classes: ClassMetadata[]; tasks: TaskDefinition[] } {
  if (packId === 'classic') {
    return {
      classes: createSeedClasses(),
      tasks: createSeedTasks(startDate),
    };
  }
  if (packId === 'blank') {
    return {
      classes: createSeedClasses(),
      tasks: [],
    };
  }

  const pack = getStarterPack(packId);
  const now = new Date().toISOString();
  const tasks: TaskDefinition[] = pack.tasks.map((seed) => ({
    id: seed.id,
    classCode: seed.classCode,
    label: seed.label,
    notes: seed.notes,
    cadenceType: seed.cadenceType,
    intervalDays: seed.intervalDays ?? defaultIntervalForCadence(seed.cadenceType),
    effortWeight: seed.effortWeight,
    skipPolicy: seed.skipPolicy ?? 'skip_cycle',
    allowedWeekdays: seed.allowedWeekdays,
    startDate,
    isActive: true,
    createdAt: now,
  }));

  return {
    classes: pack.classes.map((c) => ({ ...c })),
    tasks,
  };
}

/**
 * Merges a starter pack's categories and tasks into an existing schedule without
 * overwriting existing tasks. Colliding task codes are automatically renumbered.
 */
export function mergeStarterPack(
  existingClasses: ClassMetadata[],
  existingTasks: TaskDefinition[],
  packId: StarterPackId,
  startDate: string = getTodayISO(),
): {
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  addedTasks: TaskDefinition[];
} {
  const { classes: packClasses, tasks: packTasks } = buildStarterPackContent(
    packId,
    startDate,
  );

  const mergedClasses = [...existingClasses];
  for (const cls of packClasses) {
    if (!mergedClasses.some((c) => c.classCode === cls.classCode)) {
      mergedClasses.push(cls);
    }
  }

  const mergedTasks = [...existingTasks];
  const addedTasks: TaskDefinition[] = [];
  const existingLabels = new Set(
    existingTasks.map((t) => `${t.classCode}:${normalizeCompareKey(t.label)}`),
  );

  for (const task of packTasks) {
    const labelKey = `${task.classCode}:${normalizeCompareKey(task.label)}`;
    if (existingLabels.has(labelKey)) continue;

    const idTaken = mergedTasks.some((t) => t.id === task.id);
    const nextId = idTaken ? generateNextTaskCode(mergedTasks, task.classCode) : task.id;
    const candidate: TaskDefinition = {
      ...task,
      id: nextId,
    };
    mergedTasks.push(candidate);
    addedTasks.push(candidate);
    existingLabels.add(labelKey);
  }

  return {
    classes: mergedClasses,
    tasks: mergedTasks,
    addedTasks,
  };
}
