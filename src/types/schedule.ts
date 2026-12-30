export type CadenceType =
  | 'every_n_days'
  | 'weekly'
  | 'biweekly'
  | 'every_4_weeks'
  | 'monthly'
  | 'quarterly'
  | 'semi_annual'
  | 'annual';

export type RecurrenceMode = 'fixed' | 'floating';

export interface NthWeekdayRule {
  nth: 1 | 2 | 3 | 4 | -1; // -1 = Last weekday of month
  weekday: number; // 0=Sun..6=Sat
}

export interface ChecklistItem {
  id: string;
  text: string;
}

export interface BlackoutWindow {
  id: string;
  startDate: string; // YYYY-MM-DD (inclusive)
  endDate: string; // YYYY-MM-DD (inclusive)
  label: string;
}

export interface ReminderSettings {
  enabled: boolean;
  time: string; // HH:MM (24h local time)
}

export type SkipPolicy = 'skip_cycle' | 'reschedule_soonest';

export type OccurrenceStatus = 'pending' | 'completed' | 'skipped';

export interface ClassMetadata {
  classCode: string; // Unique category identifier (e.g., '1', 'H', 'HEALTH')
  name: string;
  colorHex: string;
  description: string;
}

export interface TaskDefinition {
  id: string; // Unique short task code (e.g., '1A1', 'H1')
  classCode: string; // Category identifier matching ClassMetadata.classCode
  label: string;
  notes: string;
  cadenceType: CadenceType;
  intervalDays: number; // 2 for every 2 days, 7 weekly, 14 biweekly, 28 every_4_weeks, 30 monthly, 90 quarterly, 180 semi_annual, 365 annual
  effortWeight: number; // 1..5 scale used in load balancing & gradient
  skipPolicy: SkipPolicy;
  allowedWeekdays?: number[]; // 0=Sun..6=Sat; undefined or all 7 = any day
  recurrenceMode?: RecurrenceMode; // 'fixed' (default) or 'floating' (completion-anchored)
  nthWeekdayRule?: NthWeekdayRule; // Optional rule like "1st Saturday of the month"
  checklist?: ChecklistItem[]; // Optional 1..8 mini-checklist steps
  startDate: string; // YYYY-MM-DD
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface TaskOccurrence {
  occurrenceId: string;
  taskId: string;
  scheduledDate: string; // YYYY-MM-DD
  originalDate: string; // YYYY-MM-DD
  status: OccurrenceStatus;
  isPinned: boolean;
  completedAt?: string;
  skippedAt?: string;
  note?: string;
  completedChecklistIds?: string[];
  updatedAt?: string;
}

export interface ScheduleSettings {
  horizonStartDate: string; // YYYY-MM-DD
  horizonDays: number; // 365
  weekStartsOn: 0 | 1; // 0 = Sunday, 1 = Monday
  dailyCapacityPoints: number; // Target max comfortable points/day (default 3)
  weeklyCapacityPoints: number; // Target comfortable points/week (default 12)
  blackoutWindows?: BlackoutWindow[];
  reminders?: ReminderSettings;
}

export type MoveSeverity = 'optimal' | 'warning' | 'error';

export interface MoveValidation {
  severity: MoveSeverity;
  hardViolation: boolean;
  isPastDate?: boolean;
  reasons: string[];
}

export interface RebalanceSummary {
  effectiveFrom: string;
  movedCount: number;
  addedCount: number;
  removedCount: number;
  fourWeekOverlaps: number;
  cooldownViolations: number;
  peakDailyLoad: number;
  peakDailyTasks: number;
}

export interface ScheduleSnapshot {
  id: string;
  label: string;
  timestamp: string;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings;
}

export interface ScheduleExportBundle {
  format?: string;
  appVersion?: string;
  schemaVersion: number;
  exportedAt: string;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings;
}
