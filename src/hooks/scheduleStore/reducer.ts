import { applyChecklistItemToggle } from '../../db/database';
import type { ScheduleStoreState, StoreAction } from './types';

export const INITIAL_STORE: ScheduleStoreState = {
  loading: true,
  loadError: null,
  loadSlowOrBlocked: false,
  classes: [],
  tasks: [],
  occurrences: [],
  scheduleOccurrences: [],
  settings: null,
  undoStack: [],
  lastBackupAt: null,
  changesSinceBackup: 0,
  autoBackupFileName: null,
  autoBackupStatus: 'unlinked',
  storageDurability: 'unsupported',
  isOnboardingOpen: false,
};

export function storeReducer(
  state: ScheduleStoreState,
  action: StoreAction,
): ScheduleStoreState {
  switch (action.type) {
    case 'HYDRATE':
      return {
        ...state,
        loading: false,
        loadError: null,
        loadSlowOrBlocked: false,
        classes: action.payload.classes,
        tasks: action.payload.tasks,
        occurrences: action.payload.occurrences,
        scheduleOccurrences: action.payload.occurrences,
        settings: action.payload.settings,
        lastBackupAt: action.payload.lastBackupAt,
        changesSinceBackup:
          action.payload.changesSinceBackup !== undefined
            ? action.payload.changesSinceBackup
            : state.changesSinceBackup,
        autoBackupFileName:
          action.payload.autoBackupFileName !== undefined
            ? action.payload.autoBackupFileName
            : state.autoBackupFileName,
        autoBackupStatus:
          action.payload.autoBackupStatus !== undefined
            ? action.payload.autoBackupStatus
            : state.autoBackupStatus,
        storageDurability: action.payload.storageDurability,
        isOnboardingOpen:
          action.payload.openOnboarding !== undefined
            ? action.payload.openOnboarding
            : state.isOnboardingOpen,
      };
    case 'LOAD_START':
      return { ...state, loading: true, loadError: null, loadSlowOrBlocked: false };
    case 'LOAD_BLOCKED':
      return state.loading ? { ...state, loadSlowOrBlocked: true } : state;
    case 'LOAD_FAILED':
      return {
        ...state,
        loading: false,
        loadError: action.error,
        loadSlowOrBlocked: false,
      };
    case 'APPLY_MUTATION': {
      const nextUndo =
        action.payload.undoLabel && state.settings
          ? [
              {
                id: action.payload.undoId ?? String(Date.now()),
                label: action.payload.undoLabel,
                timestamp: action.payload.undoTimestamp ?? new Date().toISOString(),
                classes: state.classes,
                tasks: state.tasks,
                occurrences: state.occurrences,
                settings: state.settings,
              },
              ...state.undoStack,
            ].slice(0, 20)
          : state.undoStack;
      const nextOccurrences = action.payload.occurrences ?? state.occurrences;
      return {
        ...state,
        classes: action.payload.classes ?? state.classes,
        tasks: action.payload.tasks ?? state.tasks,
        occurrences: nextOccurrences,
        scheduleOccurrences:
          action.payload.occurrences !== undefined
            ? nextOccurrences
            : state.scheduleOccurrences,
        settings: action.payload.settings ?? state.settings,
        undoStack: nextUndo,
      };
    }
    case 'TOGGLE_CHECKLIST_ITEM': {
      let found = false;
      const nextOccurrences = state.occurrences.map((o) => {
        if (o.occurrenceId !== action.occurrenceId) return o;
        found = true;
        return applyChecklistItemToggle(o, action.itemId, action.updatedAt);
      });
      return found ? { ...state, occurrences: nextOccurrences } : state;
    }
    case 'PATCH_OCCURRENCE': {
      let found = false;
      const nextOccurrences = state.occurrences.map((o) => {
        if (o.occurrenceId !== action.occurrenceId) return o;
        found = true;
        return {
          ...o,
          ...action.patch,
        };
      });
      if (!found) return state;
      const nextUndo =
        action.undoLabel && state.settings
          ? [
              {
                id: action.undoId ?? String(Date.now()),
                label: action.undoLabel,
                timestamp: action.undoTimestamp ?? action.patch.updatedAt,
                classes: state.classes,
                tasks: state.tasks,
                occurrences: state.occurrences,
                settings: state.settings,
              },
              ...state.undoStack,
            ].slice(0, 20)
          : state.undoStack;
      return {
        ...state,
        occurrences: nextOccurrences,
        scheduleOccurrences: nextOccurrences,
        undoStack: nextUndo,
      };
    }
    case 'POP_UNDO':
      return {
        ...state,
        classes: action.snapshot.classes,
        tasks: action.snapshot.tasks,
        occurrences: action.snapshot.occurrences,
        scheduleOccurrences: action.snapshot.occurrences,
        settings: action.snapshot.settings,
        undoStack: state.undoStack.slice(1),
      };
    case 'RESET_ALL':
      return {
        ...state,
        classes: action.payload.classes,
        tasks: action.payload.tasks,
        occurrences: action.payload.occurrences,
        scheduleOccurrences: action.payload.occurrences,
        settings: action.payload.settings,
        undoStack: [],
      };
    case 'SET_ONBOARDING_OPEN':
      return { ...state, isOnboardingOpen: action.open };
    case 'SET_LAST_BACKUP_AT':
      return { ...state, lastBackupAt: action.iso };
    case 'SET_CHANGES_SINCE_BACKUP':
      return { ...state, changesSinceBackup: action.count };
    case 'SET_AUTO_BACKUP':
      return {
        ...state,
        autoBackupFileName: action.fileName,
        autoBackupStatus: action.status,
      };
    case 'SET_STORAGE_DURABILITY':
      return { ...state, storageDurability: action.status };
  }
}
