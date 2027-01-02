import type { StartupErrorInfo } from '../../db/database';
import type {
  ClassMetadata,
  ScheduleSettings,
  ScheduleSnapshot,
  TaskDefinition,
  TaskOccurrence,
} from '../../types/schedule';
import type { StorageDurabilityStatus } from '../../utils/storagePersistence';

export type AutoBackupStatus = 'unlinked' | 'ready' | 'needs-permission' | 'unsupported';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning';
  hasDiff?: boolean;
}

export interface ScheduleStoreState {
  loading: boolean;
  loadError: StartupErrorInfo | null;
  loadSlowOrBlocked: boolean;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  /**
   * Reference-stable occurrences list for schedule analytics (metrics, attention,
   * overdue, snapshots, insights). Updates on every structural/status/date change
   * but stays reference-identical on TOGGLE_CHECKLIST_ITEM so rapid checklist clicks
   * never trigger 365-day analytics recomputations.
   */
  scheduleOccurrences: TaskOccurrence[];
  settings: ScheduleSettings | null;
  undoStack: ScheduleSnapshot[];
  lastBackupAt: string | null;
  changesSinceBackup: number;
  autoBackupFileName: string | null;
  autoBackupStatus: AutoBackupStatus;
  storageDurability: StorageDurabilityStatus;
  isOnboardingOpen: boolean;
}

export type StoreAction =
  | {
      type: 'HYDRATE';
      payload: {
        classes: ClassMetadata[];
        tasks: TaskDefinition[];
        occurrences: TaskOccurrence[];
        settings: ScheduleSettings;
        lastBackupAt: string | null;
        changesSinceBackup?: number;
        autoBackupFileName?: string | null;
        autoBackupStatus?: AutoBackupStatus;
        storageDurability: StorageDurabilityStatus;
        openOnboarding?: boolean;
      };
    }
  | { type: 'LOAD_START' }
  | { type: 'LOAD_BLOCKED' }
  | { type: 'LOAD_FAILED'; error: StartupErrorInfo }
  | {
      type: 'APPLY_MUTATION';
      payload: {
        classes?: ClassMetadata[];
        tasks?: TaskDefinition[];
        occurrences?: TaskOccurrence[];
        settings?: ScheduleSettings;
        undoLabel?: string;
        undoId?: string;
        undoTimestamp?: string;
      };
    }
  | {
      type: 'TOGGLE_CHECKLIST_ITEM';
      occurrenceId: string;
      itemId: string;
      updatedAt: string;
    }
  | {
      type: 'PATCH_OCCURRENCE';
      occurrenceId: string;
      patch: Partial<Omit<TaskOccurrence, 'occurrenceId'>> & { updatedAt: string };
      undoLabel?: string;
      undoId?: string;
      undoTimestamp?: string;
    }
  | { type: 'POP_UNDO'; snapshot: ScheduleSnapshot }
  | {
      type: 'RESET_ALL';
      payload: {
        classes: ClassMetadata[];
        tasks: TaskDefinition[];
        occurrences: TaskOccurrence[];
        settings: ScheduleSettings;
      };
    }
  | { type: 'SET_ONBOARDING_OPEN'; open: boolean }
  | { type: 'SET_LAST_BACKUP_AT'; iso: string | null }
  | { type: 'SET_CHANGES_SINCE_BACKUP'; count: number }
  | {
      type: 'SET_AUTO_BACKUP';
      fileName: string | null;
      status: AutoBackupStatus;
    }
  | { type: 'SET_STORAGE_DURABILITY'; status: StorageDurabilityStatus };

export interface UseScheduleStoreCallbacks {
  onInitialPeriod: (weekStart: string, monthStart: string) => void;
  onSyncPeriodForSettings: (weekStart: string, monthStart?: string) => void;
  onOpenMoveModal: (occ: TaskOccurrence, targetDate?: string) => void;
  onOpenAddTask: () => void;
}
