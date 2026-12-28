import React from 'react';
import type { OnboardingCompletionResult } from '../components/OnboardingModal';
import {
  generateClassCodeFromName,
  getDefaultClassColor,
  pickNextCategoryColor,
} from '../data/seedData';
import {
  buildStarterPackContent,
  getStarterPack,
  mergeStarterPack,
  type StarterPackId,
} from '../data/starterPacks';
import {
  archiveOccurrencesBefore,
  classifyStartupError,
  clearAutoBackupFileHandle,
  createFullExportBundle,
  db,
  deleteAndRecreateDatabase,
  deleteTaskAndDelta,
  ensureDatabaseReady,
  getAutoBackupFileHandle,
  getChangesSinceBackup,
  getLastBackupAt,
  getOnboardingCompleted,
  incrementChangesSinceBackup,
  initializeOrLoadState,
  parseAndMigrateImportBundle,
  resetChangesSinceBackup,
  resetToSeedState,
  saveAutoBackupFileHandle,
  saveClassesMetadata,
  saveFullState,
  saveOccurrenceDelta,
  saveTaskAndDelta,
  setLastBackupAt,
  setOnboardingCompleted,
  updateOccurrenceRecord,
  type LoadedAppState,
  type StartupErrorInfo,
} from '../db/database';
import { rebalanceScheduleAsync } from '../engine/rebalanceAsync';
import {
  extendRollingHorizonIfNeeded,
  generateInitialSchedule,
  validateMove,
} from '../engine/scheduler';
import type {
  ClassMetadata,
  OccurrenceStatus,
  ScheduleSettings,
  ScheduleSnapshot,
  SkipPolicy,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import {
  addDays,
  formatShortDate,
  getMonthStart,
  getTodayISO,
  getWeekStart,
  maxISO,
} from '../utils/dates';
import {
  checkFileHandlePermission,
  isFileAutoBackupSupported,
  pickAutoBackupFile,
  writeBundleToFileHandle,
} from '../utils/fileAutoBackup';
import { checkForAppUpdate } from '../utils/pwaUpdate';
import {
  computeRebalanceDiff,
  type RebalanceDiffReport,
} from '../utils/rebalanceDiff';
import {
  buildStateFromRoutinePack,
  mergeSanitizedRoutinePack,
  type SanitizedRoutinePack,
} from '../utils/sharePack';
import { mergeScheduleStates } from '../utils/stateMerge';
import {
  getStorageDurability,
  requestPersistentStorage,
  type StorageDurabilityStatus,
} from '../utils/storagePersistence';
import { notifyOtherTabs, subscribeToTabSync } from '../utils/tabSync';

export type AutoBackupStatus = 'unlinked' | 'ready' | 'needs-permission' | 'unsupported';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning';
  hasDiff?: boolean;
}

interface ScheduleStoreState {
  loading: boolean;
  loadError: StartupErrorInfo | null;
  loadSlowOrBlocked: boolean;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings | null;
  undoStack: ScheduleSnapshot[];
  lastBackupAt: string | null;
  changesSinceBackup: number;
  autoBackupFileName: string | null;
  autoBackupStatus: AutoBackupStatus;
  storageDurability: StorageDurabilityStatus;
  isOnboardingOpen: boolean;
}

type StoreAction =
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
      };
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

function storeReducer(state: ScheduleStoreState, action: StoreAction): ScheduleStoreState {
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
                id: String(Date.now()),
                label: action.payload.undoLabel,
                timestamp: new Date().toISOString(),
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
        classes: action.payload.classes ?? state.classes,
        tasks: action.payload.tasks ?? state.tasks,
        occurrences: action.payload.occurrences ?? state.occurrences,
        settings: action.payload.settings ?? state.settings,
        undoStack: nextUndo,
      };
    }
    case 'POP_UNDO':
      return {
        ...state,
        classes: action.snapshot.classes,
        tasks: action.snapshot.tasks,
        occurrences: action.snapshot.occurrences,
        settings: action.snapshot.settings,
        undoStack: state.undoStack.slice(1),
      };
    case 'RESET_ALL':
      return {
        ...state,
        classes: action.payload.classes,
        tasks: action.payload.tasks,
        occurrences: action.payload.occurrences,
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

const INITIAL_STORE: ScheduleStoreState = {
  loading: true,
  loadError: null,
  loadSlowOrBlocked: false,
  classes: [],
  tasks: [],
  occurrences: [],
  settings: null,
  undoStack: [],
  lastBackupAt: null,
  changesSinceBackup: 0,
  autoBackupFileName: null,
  autoBackupStatus: 'unlinked',
  storageDurability: 'unsupported',
  isOnboardingOpen: false,
};

interface UseScheduleStoreCallbacks {
  onInitialPeriod: (weekStart: string, monthStart: string) => void;
  onSyncPeriodForSettings: (weekStart: string, monthStart?: string) => void;
  onOpenMoveModal: (occ: TaskOccurrence, targetDate?: string) => void;
  onOpenAddTask: () => void;
}

export function useScheduleStore(callbacks: UseScheduleStoreCallbacks) {
  const [state, dispatch] = React.useReducer(storeReducer, INITIAL_STORE);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [lastRebalanceDiff, setLastRebalanceDiff] =
    React.useState<RebalanceDiffReport | null>(null);
  const persistRequestedRef = React.useRef(false);
  const autoBackupHandleRef = React.useRef<FileSystemFileHandle | null>(null);
  const autoBackupTimerRef = React.useRef<number | null>(null);
  const latestStateRef = React.useRef(state);
  const callbacksRef = React.useRef(callbacks);

  React.useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  React.useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  const showToast = React.useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', hasDiff = false) => {
      const id = Date.now();
      setToast({ id, text, tone, hasDiff });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, hasDiff ? 7000 : 5000);
    },
    [],
  );

  const recordRebalanceDiff = React.useCallback(
    (args: {
      title: string;
      effectiveFrom: string;
      prevOccurrences: TaskOccurrence[];
      nextOccurrences: TaskOccurrence[];
      tasks: TaskDefinition[];
    }): RebalanceDiffReport => {
      const report = computeRebalanceDiff(args);
      if (report.changes.length > 0) {
        setLastRebalanceDiff(report);
      }
      return report;
    },
    [],
  );

  const ensurePersistentStorage = React.useCallback(() => {
    if (persistRequestedRef.current) return;
    persistRequestedRef.current = true;
    void requestPersistentStorage().then((status) => {
      dispatch({ type: 'SET_STORAGE_DURABILITY', status });
    });
  }, []);

  const markBackupCompleted = React.useCallback(async (iso = new Date().toISOString()) => {
    await Promise.all([setLastBackupAt(iso), resetChangesSinceBackup()]);
    dispatch({ type: 'SET_LAST_BACKUP_AT', iso });
    dispatch({ type: 'SET_CHANGES_SINCE_BACKUP', count: 0 });
  }, []);

  const scheduleAutoBackup = React.useCallback(() => {
    const handle = autoBackupHandleRef.current;
    if (!handle) return;
    if (autoBackupTimerRef.current !== null) {
      window.clearTimeout(autoBackupTimerRef.current);
    }
    autoBackupTimerRef.current = window.setTimeout(() => {
      autoBackupTimerRef.current = null;
      const cur = latestStateRef.current;
      if (!cur.settings || !autoBackupHandleRef.current) return;
      const targetHandle = autoBackupHandleRef.current;
      void checkFileHandlePermission(targetHandle, false)
        .then(async (perm) => {
          if (perm !== 'granted') {
            dispatch({
              type: 'SET_AUTO_BACKUP',
              fileName: targetHandle.name,
              status: 'needs-permission',
            });
            return;
          }
          const bundle = await createFullExportBundle({
            classes: cur.classes,
            tasks: cur.tasks,
            occurrences: cur.occurrences,
            settings: cur.settings!,
          });
          await writeBundleToFileHandle(targetHandle, bundle);
          await markBackupCompleted(bundle.exportedAt);
          dispatch({
            type: 'SET_AUTO_BACKUP',
            fileName: targetHandle.name,
            status: 'ready',
          });
        })
        .catch(() => {
          dispatch({
            type: 'SET_AUTO_BACKUP',
            fileName: targetHandle.name,
            status: 'needs-permission',
          });
        });
    }, 1500);
  }, [markBackupCompleted]);

  const bumpChangeCounter = React.useCallback(() => {
    void incrementChangesSinceBackup(1).then((count) => {
      dispatch({ type: 'SET_CHANGES_SINCE_BACKUP', count });
    });
    scheduleAutoBackup();
  }, [scheduleAutoBackup]);

  const [loadAttempt, setLoadAttempt] = React.useState(0);

  const retryLoad = React.useCallback(() => {
    db.close({ disableAutoOpen: false });
    dispatch({ type: 'LOAD_START' });
    setLoadAttempt((n) => n + 1);
  }, []);

  const handleResetCorruptedDatabase = React.useCallback(async () => {
    dispatch({ type: 'LOAD_START' });
    try {
      await deleteAndRecreateDatabase();
    } catch (err) {
      console.error('Failed to reset corrupted database:', err);
      dispatch({ type: 'LOAD_FAILED', error: classifyStartupError(err) });
      return;
    }
    setLoadAttempt((n) => n + 1);
  }, []);

  // Initial load + rolling 365-day horizon auto-extension + historical archiving
  React.useEffect(() => {
    let mounted = true;
    const unsubscribeBlocked = db.subscribeBlocked(() => {
      if (mounted) dispatch({ type: 'LOAD_BLOCKED' });
    });
    const watchdogTimer = window.setTimeout(() => {
      if (mounted) dispatch({ type: 'LOAD_BLOCKED' });
    }, 5000);

    const clearWatchdog = () => {
      window.clearTimeout(watchdogTimer);
    };

    const runLoad = async () => {
      // Serialize DB open/upgrade first so concurrent reads never race WebKit upgrades
      await ensureDatabaseReady();

      const [
        loaded,
        onboardingDone,
        lastBackupAt,
        storageDurability,
        changesSinceBackup,
        fileHandle,
      ] = await Promise.all([
        initializeOrLoadState(),
        getOnboardingCompleted(),
        getLastBackupAt(),
        getStorageDurability(),
        getChangesSinceBackup(),
        isFileAutoBackupSupported()
          ? getAutoBackupFileHandle().catch(() => null)
          : Promise.resolve(null),
      ]);

      if (!mounted) return;
      const today = getTodayISO();

      let autoBackupStatus: AutoBackupStatus = isFileAutoBackupSupported()
        ? 'unlinked'
        : 'unsupported';
      let autoBackupFileName: string | null = null;
      if (fileHandle && isFileAutoBackupSupported()) {
        autoBackupHandleRef.current = fileHandle;
        autoBackupFileName = fileHandle.name;
        const perm = await checkFileHandlePermission(fileHandle, false).catch(
          () => 'prompt' as PermissionState,
        );
        autoBackupStatus = perm === 'granted' ? 'ready' : 'needs-permission';
      }

      // Automatically extend the horizon out to today + 365d when < 300d remain (non-fatal)
      let finalOccurrences = loaded.occurrences;
      let finalSettings = loaded.settings;
      try {
        const extended = extendRollingHorizonIfNeeded(
          loaded.tasks,
          loaded.occurrences,
          loaded.settings,
          today,
        );
        if (extended.extended) {
          finalOccurrences = extended.occurrences;
          finalSettings = extended.settings;
          await saveOccurrenceDelta(
            loaded.occurrences,
            finalOccurrences,
            finalSettings,
          );
          notifyOtherTabs('rolling-horizon-extend');
        }
      } catch (err) {
        console.warn('Rolling horizon auto-extension skipped:', err);
        finalOccurrences = loaded.occurrences;
        finalSettings = loaded.settings;
      }

      // Archive completed/skipped items older than 365 days into archive table (non-fatal)
      const archiveCutoff = addDays(today, -365);
      const archivedCount = await archiveOccurrencesBefore(archiveCutoff).catch((err) => {
        console.warn('Historical archive skipped:', err);
        return 0;
      });
      if (archivedCount > 0) {
        finalOccurrences = finalOccurrences.filter(
          (o) =>
            !(
              o.scheduledDate < archiveCutoff &&
              (o.status === 'completed' || o.status === 'skipped')
            ),
        );
      }

      if (!mounted) return;
      clearWatchdog();
      dispatch({
        type: 'HYDRATE',
        payload: {
          classes: loaded.classes,
          tasks: loaded.tasks,
          occurrences: finalOccurrences,
          settings: finalSettings,
          lastBackupAt,
          changesSinceBackup,
          autoBackupFileName,
          autoBackupStatus,
          storageDurability,
          openOnboarding: !onboardingDone,
        },
      });

      const anchor = maxISO(today, finalSettings.horizonStartDate);
      callbacksRef.current.onInitialPeriod(
        getWeekStart(anchor, finalSettings.weekStartsOn),
        getMonthStart(anchor),
      );
    };

    void runLoad()
      .catch((err) => {
        clearWatchdog();
        console.error('Failed to load schedule from IndexedDB:', err);
        const error = classifyStartupError(err);
        if (mounted) dispatch({ type: 'LOAD_FAILED', error });
        if (error.kind === 'version-mismatch') {
          void checkForAppUpdate();
        }
      })
      .finally(() => {
        clearWatchdog();
      });

    return () => {
      mounted = false;
      clearWatchdog();
      unsubscribeBlocked();
      if (autoBackupTimerRef.current !== null) {
        window.clearTimeout(autoBackupTimerRef.current);
      }
    };
  }, [loadAttempt]);

  // Multi-tab synchronization via BroadcastChannel (with localStorage fallback)
  React.useEffect(() => {
    return subscribeToTabSync(() => {
      Promise.all([
        initializeOrLoadState(),
        getLastBackupAt(),
        getStorageDurability(),
      ])
        .then(([loaded, lastBackupAt, storageDurability]) => {
          dispatch({
            type: 'HYDRATE',
            payload: {
              classes: loaded.classes,
              tasks: loaded.tasks,
              occurrences: loaded.occurrences,
              settings: loaded.settings,
              lastBackupAt,
              storageDurability,
            },
          });
        })
        .catch((err) => {
          console.error('Failed to sync state from another tab:', err);
        });
    });
  }, []);

  const handleUndo = React.useCallback(async () => {
    if (state.undoStack.length === 0) return;
    const latest = state.undoStack[0];
    dispatch({ type: 'POP_UNDO', snapshot: latest });
    await saveFullState({
      classes: latest.classes,
      tasks: latest.tasks,
      occurrences: latest.occurrences,
      settings: latest.settings,
    });
    notifyOtherTabs(`undo:${latest.label}`);
    showToast(`Undid: ${latest.label}`, 'info');
  }, [state.undoStack, showToast]);

  const handleToggleComplete = React.useCallback(
    async (occ: TaskOccurrence) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const nowIso = new Date().toISOString();
      const nextStatus: OccurrenceStatus =
        occ.status === 'completed' ? 'pending' : 'completed';
      const updatedOcc: TaskOccurrence = {
        ...occ,
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? nowIso : undefined,
        updatedAt: nowIso,
      };
      const prevOccs = state.occurrences;
      const baseOccs = prevOccs.map((o) =>
        o.occurrenceId === occ.occurrenceId ? updatedOcc : o,
      );
      const task = state.tasks.find((t) => t.id === occ.taskId);
      const isFloating = task?.recurrenceMode === 'floating';

      if (isFloating) {
        const anchorIso =
          nextStatus === 'completed'
            ? addDays(nowIso.slice(0, 10), 1)
            : maxISO(getTodayISO(), state.settings.horizonStartDate);
        const res = await rebalanceScheduleAsync({
          tasks: state.tasks,
          existingOccurrences: baseOccs,
          settings: state.settings,
          effectiveFrom: anchorIso,
        });
        dispatch({
          type: 'APPLY_MUTATION',
          payload: {
            occurrences: res.occurrences,
            undoLabel:
              nextStatus === 'completed'
                ? `Complete ${occ.taskId}`
                : `Reopen ${occ.taskId}`,
          },
        });
        await saveOccurrenceDelta(prevOccs, res.occurrences);
        bumpChangeCounter();
        notifyOtherTabs(`toggle-complete:${occ.occurrenceId}`);
        showToast(
          nextStatus === 'completed'
            ? `${occ.taskId} done — next floating date shifted from today.`
            : `${occ.taskId} reopened and floating dates updated.`,
          nextStatus === 'completed' ? 'success' : 'info',
        );
        return;
      }

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: baseOccs,
          undoLabel:
            nextStatus === 'completed'
              ? `Complete ${occ.taskId}`
              : `Reopen ${occ.taskId}`,
        },
      });
      await updateOccurrenceRecord(updatedOcc);
      bumpChangeCounter();
      notifyOtherTabs(`toggle-complete:${occ.occurrenceId}`);
      showToast(
        nextStatus === 'completed'
          ? `${occ.taskId} marked done and saved in this browser.`
          : `${occ.taskId} reopened.`,
        nextStatus === 'completed' ? 'success' : 'info',
      );
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleToggleChecklistItem = React.useCallback(
    async (occ: TaskOccurrence, itemId: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const currentIds = occ.completedChecklistIds ?? [];
      const exists = currentIds.includes(itemId);
      const nextIds = exists
        ? currentIds.filter((id) => id !== itemId)
        : [...currentIds, itemId];
      const updatedOcc: TaskOccurrence = {
        ...occ,
        completedChecklistIds: nextIds.length > 0 ? nextIds : undefined,
        updatedAt: new Date().toISOString(),
      };
      const nextOccs = state.occurrences.map((o) =>
        o.occurrenceId === occ.occurrenceId ? updatedOcc : o,
      );
      dispatch({
        type: 'APPLY_MUTATION',
        payload: { occurrences: nextOccs },
      });
      await updateOccurrenceRecord(updatedOcc);
      bumpChangeCounter();
      notifyOtherTabs(`checklist:${occ.occurrenceId}`);
    },
    [state.settings, state.occurrences, ensurePersistentStorage, bumpChangeCounter],
  );

  const handleTogglePin = React.useCallback(
    async (occ: TaskOccurrence) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const updatedOcc: TaskOccurrence = {
        ...occ,
        isPinned: !occ.isPinned,
        updatedAt: new Date().toISOString(),
      };
      const nextOccs = state.occurrences.map((o) =>
        o.occurrenceId === occ.occurrenceId ? updatedOcc : o,
      );
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: nextOccs,
          undoLabel: `${occ.isPinned ? 'Unpin' : 'Pin'} ${occ.taskId}`,
        },
      });
      await updateOccurrenceRecord(updatedOcc);
      bumpChangeCounter();
      notifyOtherTabs(`toggle-pin:${occ.occurrenceId}`);
    },
    [state.settings, state.occurrences, ensurePersistentStorage, bumpChangeCounter],
  );

  const handleUpdateOccurrenceNote = React.useCallback(
    async (occ: TaskOccurrence, note: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const cleaned = note.trim();
      const updatedOcc: TaskOccurrence = {
        ...occ,
        note: cleaned || undefined,
        updatedAt: new Date().toISOString(),
      };
      const nextOccs = state.occurrences.map((o) =>
        o.occurrenceId === occ.occurrenceId ? updatedOcc : o,
      );
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: nextOccs,
          undoLabel: cleaned ? `Add note on ${occ.taskId}` : `Clear note on ${occ.taskId}`,
        },
      });
      await updateOccurrenceRecord(updatedOcc);
      bumpChangeCounter();
      notifyOtherTabs(`note:${occ.occurrenceId}`);
      showToast(cleaned ? 'Saved occurrence note.' : 'Cleared occurrence note.', 'success');
    },
    [
      state.settings,
      state.occurrences,
      ensurePersistentStorage,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleBulkMarkDone = React.useCallback(
    async (selected: TaskOccurrence[]) => {
      if (!state.settings || selected.length === 0) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const targetIds = new Set(selected.map((o) => o.occurrenceId));
      const nowIso = new Date().toISOString();
      let nextOccs = prevOccs.map((o) =>
        targetIds.has(o.occurrenceId)
          ? { ...o, status: 'completed' as const, completedAt: nowIso, updatedAt: nowIso }
          : o,
      );
      const hasFloating = selected.some(
        (occ) => state.tasks.find((t) => t.id === occ.taskId)?.recurrenceMode === 'floating',
      );
      if (hasFloating) {
        const res = await rebalanceScheduleAsync({
          tasks: state.tasks,
          existingOccurrences: nextOccs,
          settings: state.settings,
          effectiveFrom: addDays(nowIso.slice(0, 10), 1),
        });
        nextOccs = res.occurrences;
      }
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: nextOccs,
          undoLabel: `Complete ${selected.length} past-due tasks`,
        },
      });
      await saveOccurrenceDelta(prevOccs, nextOccs);
      bumpChangeCounter();
      notifyOtherTabs(`bulk-done:${selected.length}`);
      showToast(
        `Marked ${selected.length} past-due ${selected.length === 1 ? 'task' : 'tasks'} done${hasFloating ? ' and shifted floating dates' : ''}.`,
        'success',
      );
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleBulkSkipAll = React.useCallback(
    async (overdueList: TaskOccurrence[]) => {
      if (!state.settings || overdueList.length === 0) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const targetIds = new Set(overdueList.map((o) => o.occurrenceId));
      const nowIso = new Date().toISOString();
      const withSkips = prevOccs.map((o) =>
        targetIds.has(o.occurrenceId)
          ? { ...o, status: 'skipped' as const, skippedAt: nowIso, updatedAt: nowIso }
          : o,
      );

      const effectiveFrom = maxISO(getTodayISO(), state.settings.horizonStartDate);
      const res = await rebalanceScheduleAsync({
        tasks: state.tasks,
        existingOccurrences: withSkips,
        settings: state.settings,
        effectiveFrom,
      });

      const diff = recordRebalanceDiff({
        title: `Skipped ${overdueList.length} past-due tasks & rebalanced`,
        effectiveFrom,
        prevOccurrences: withSkips,
        nextOccurrences: res.occurrences,
        tasks: state.tasks,
      });

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: res.occurrences,
          undoLabel: `Skip ${overdueList.length} past-due tasks`,
        },
      });
      await saveOccurrenceDelta(prevOccs, res.occurrences);
      bumpChangeCounter();
      notifyOtherTabs(`bulk-skip:${overdueList.length}`);
      showToast(
        `Skipped ${overdueList.length} past-due tasks and adjusted ${res.summary.movedCount} upcoming tasks.`,
        'info',
        diff.changes.length > 0,
      );
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleConfirmMove = React.useCallback(
    async (occ: TaskOccurrence, targetDate: string, rebalanceFollowing: boolean) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const movedOcc: TaskOccurrence = {
        ...occ,
        scheduledDate: targetDate,
        isPinned: true,
        updatedAt: new Date().toISOString(),
      };
      let nextOccs = prevOccs.map((o) =>
        o.occurrenceId === occ.occurrenceId ? movedOcc : o,
      );

      if (rebalanceFollowing) {
        const effectiveFrom = addDays(targetDate, 1);
        const res = await rebalanceScheduleAsync({
          tasks: state.tasks,
          existingOccurrences: nextOccs,
          settings: state.settings,
          effectiveFrom,
        });
        const diff = recordRebalanceDiff({
          title: `Moved ${occ.taskId} to ${formatShortDate(targetDate)} & rebalanced`,
          effectiveFrom,
          prevOccurrences: nextOccs,
          nextOccurrences: res.occurrences,
          tasks: state.tasks,
        });
        nextOccs = res.occurrences;
        dispatch({
          type: 'APPLY_MUTATION',
          payload: {
            occurrences: nextOccs,
            undoLabel: `Move ${occ.taskId} & rebalance`,
          },
        });
        await saveOccurrenceDelta(prevOccs, nextOccs);
        bumpChangeCounter();
        notifyOtherTabs(`move-rebalance:${occ.taskId}`);
        showToast(
          `Moved ${occ.taskId} to ${formatShortDate(targetDate)} and adjusted ${res.summary.movedCount} later tasks.`,
          'success',
          diff.changes.length > 0,
        );
      } else {
        dispatch({
          type: 'APPLY_MUTATION',
          payload: {
            occurrences: nextOccs,
            undoLabel: `Move ${occ.taskId} to ${targetDate}`,
          },
        });
        await updateOccurrenceRecord(movedOcc);
        bumpChangeCounter();
        notifyOtherTabs(`move:${occ.occurrenceId}`);
        showToast(
          `Moved ${occ.taskId} to ${formatShortDate(targetDate)} (pinned).`,
          'success',
        );
      }
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleDropMove = React.useCallback(
    async (occurrenceId: string, targetDate: string) => {
      if (!state.settings) return;
      const occ = state.occurrences.find((o) => o.occurrenceId === occurrenceId);
      if (!occ || occ.scheduledDate === targetDate) return;

      const validation = validateMove(
        occ,
        targetDate,
        state.tasks,
        state.occurrences,
        state.settings,
      );
      if (validation.hardViolation) {
        callbacksRef.current.onOpenMoveModal(occ, targetDate);
        showToast(
          `Blocked direct drop onto ${formatShortDate(targetDate)}: ${validation.reasons[0]}`,
          'warning',
        );
        return;
      }

      await handleConfirmMove(occ, targetDate, false);
      if (validation.severity === 'warning') {
        showToast(
          `Moved ${occ.taskId} to ${formatShortDate(targetDate)} (${validation.reasons[0]}).`,
          'warning',
        );
      }
    },
    [state.settings, state.tasks, state.occurrences, handleConfirmMove, showToast],
  );

  const handleConfirmSkip = React.useCallback(
    async (occ: TaskOccurrence, policy: SkipPolicy, note?: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const nowIso = new Date().toISOString();
      const withSkip = prevOccs.map((o) =>
        o.occurrenceId === occ.occurrenceId
          ? {
              ...o,
              status: 'skipped' as const,
              skippedAt: nowIso,
              updatedAt: nowIso,
              note: note !== undefined ? note || undefined : o.note,
            }
          : o,
      );

      const effectiveFrom = addDays(occ.scheduledDate, 1);
      const res = await rebalanceScheduleAsync({
        tasks: state.tasks,
        existingOccurrences: withSkip,
        settings: state.settings,
        effectiveFrom,
        forceRecoveryTaskId: policy === 'reschedule_soonest' ? occ.taskId : undefined,
      });

      const diff = recordRebalanceDiff({
        title: `Skipped ${occ.taskId} on ${formatShortDate(occ.scheduledDate)}`,
        effectiveFrom,
        prevOccurrences: withSkip,
        nextOccurrences: res.occurrences,
        tasks: state.tasks,
      });

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: res.occurrences,
          undoLabel: `Skip ${occ.taskId} on ${occ.scheduledDate}`,
        },
      });
      await saveOccurrenceDelta(prevOccs, res.occurrences);
      bumpChangeCounter();
      notifyOtherTabs(`skip:${occ.occurrenceId}`);
      showToast(
        `Skipped ${occ.taskId} on ${formatShortDate(occ.scheduledDate)} and adjusted ${res.summary.movedCount} later tasks.`,
        'info',
        diff.changes.length > 0,
      );
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleAddTask = React.useCallback(
    async (newTask: TaskDefinition) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const nextTasks = [...state.tasks, newTask];
      const nextClasses = state.classes.some((c) => c.classCode === newTask.classCode)
        ? state.classes
        : [
            ...state.classes,
            {
              classCode: newTask.classCode,
              name: `Category ${newTask.classCode}`,
              colorHex: getDefaultClassColor(newTask.classCode),
              description: `Tasks prefixed with ${newTask.classCode}.`,
            },
          ];

      const effectiveFrom = maxISO(newTask.startDate, state.settings.horizonStartDate);
      const res = await rebalanceScheduleAsync({
        tasks: nextTasks,
        existingOccurrences: prevOccs,
        settings: state.settings,
        effectiveFrom,
      });

      const diff = recordRebalanceDiff({
        title: `Added ${newTask.label} (${newTask.id})`,
        effectiveFrom,
        prevOccurrences: prevOccs,
        nextOccurrences: res.occurrences,
        tasks: nextTasks,
      });

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: nextClasses,
          tasks: nextTasks,
          occurrences: res.occurrences,
          undoLabel: `Add ${newTask.label}`,
        },
      });
      await saveTaskAndDelta(newTask, nextClasses, prevOccs, res.occurrences);
      bumpChangeCounter();
      notifyOtherTabs(`add-task:${newTask.id}`);
      showToast(
        `Added ${newTask.label} from ${formatShortDate(effectiveFrom)} and adjusted ${res.summary.movedCount} upcoming tasks.`,
        'success',
        diff.changes.length > 0,
      );
    },
    [
      state.settings,
      state.classes,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleSaveTask = React.useCallback(
    async (updated: TaskDefinition, shouldRebalance: boolean) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const stamped: TaskDefinition = {
        ...updated,
        updatedAt: new Date().toISOString(),
      };
      const prevOccs = state.occurrences;
      const nextTasks = state.tasks.map((t) => (t.id === stamped.id ? stamped : t));
      const nextClasses = state.classes.some((c) => c.classCode === stamped.classCode)
        ? state.classes
        : [
            ...state.classes,
            {
              classCode: updated.classCode,
              name: `Category ${updated.classCode}`,
              colorHex: getDefaultClassColor(updated.classCode),
              description: `Tasks in Category ${updated.classCode}.`,
            },
          ];

      let nextOccs = prevOccs;
      let hasDiff = false;
      if (shouldRebalance) {
        const effectiveFrom = maxISO(getTodayISO(), state.settings.horizonStartDate);
        const res = await rebalanceScheduleAsync({
          tasks: nextTasks,
          existingOccurrences: prevOccs,
          settings: state.settings,
          effectiveFrom,
        });
        nextOccs = res.occurrences;
        const diff = recordRebalanceDiff({
          title: `Updated ${updated.label} (${updated.id})`,
          effectiveFrom,
          prevOccurrences: prevOccs,
          nextOccurrences: nextOccs,
          tasks: nextTasks,
        });
        hasDiff = diff.changes.length > 0;
      }

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: nextClasses,
          tasks: nextTasks,
          occurrences: nextOccs,
          undoLabel: `Edit ${updated.label}`,
        },
      });
      await saveTaskAndDelta(stamped, nextClasses, prevOccs, nextOccs);
      bumpChangeCounter();
      notifyOtherTabs(`edit-task:${stamped.id}`);
      showToast(
        shouldRebalance
          ? `Updated ${stamped.label} and adjusted the upcoming schedule.`
          : `Updated ${stamped.label}.`,
        'success',
        hasDiff,
      );
    },
    [
      state.settings,
      state.classes,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleDeleteTask = React.useCallback(
    async (taskId: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const target = state.tasks.find((t) => t.id === taskId);
      const taskName = target?.label ?? taskId;
      const nextTasks = state.tasks.filter((t) => t.id !== taskId);
      const effectiveFrom = maxISO(getTodayISO(), state.settings.horizonStartDate);
      const remainingOccs = prevOccs.filter(
        (o) => o.taskId !== taskId || o.status === 'completed' || o.status === 'skipped',
      );
      const res = await rebalanceScheduleAsync({
        tasks: nextTasks,
        existingOccurrences: remainingOccs,
        settings: state.settings,
        effectiveFrom,
      });

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          tasks: nextTasks,
          occurrences: res.occurrences,
          undoLabel: `Delete ${taskName}`,
        },
      });
      await deleteTaskAndDelta(taskId, prevOccs, res.occurrences);
      bumpChangeCounter();
      notifyOtherTabs(`delete-task:${taskId}`);
      showToast(`Removed "${taskName}" and rebalanced remaining tasks.`, 'info');
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleSaveClasses = React.useCallback(
    async (updatedClasses: ClassMetadata[]) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: updatedClasses,
          undoLabel: 'Update categories',
        },
      });
      await saveClassesMetadata(updatedClasses);
      bumpChangeCounter();
      notifyOtherTabs('save-classes');
      showToast('Category names & colors saved.', 'success');
    },
    [state.settings, ensurePersistentStorage, bumpChangeCounter, showToast],
  );

  const handleCreateCategory = React.useCallback(
    async (input: {
      name: string;
      colorHex?: string;
      description?: string;
    }): Promise<ClassMetadata | null> => {
      const cur = latestStateRef.current;
      if (!cur.settings) return null;
      const trimmedName = input.name.trim();
      if (!trimmedName) return null;

      ensurePersistentStorage();
      const existingCodes = new Set<string>([
        ...cur.classes.map((c) => c.classCode),
        ...cur.tasks.map((t) => t.classCode),
      ]);
      const classCode = generateClassCodeFromName(trimmedName, existingCodes);
      const colorHex =
        input.colorHex && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(input.colorHex.trim())
          ? input.colorHex.trim()
          : pickNextCategoryColor(cur.classes);

      const created: ClassMetadata = {
        classCode,
        name: trimmedName,
        colorHex,
        description: (input.description ?? '').trim(),
      };
      const nextClasses = [...cur.classes, created];

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: nextClasses,
          undoLabel: `Add category ${created.name}`,
        },
      });
      await saveClassesMetadata(nextClasses);
      bumpChangeCounter();
      notifyOtherTabs(`create-class:${created.classCode}`);
      showToast(`Added category "${created.name}".`, 'success');
      return created;
    },
    [ensurePersistentStorage, bumpChangeCounter, showToast],
  );

  const handleDeleteCategory = React.useCallback(
    async (classCode: string, reassignToClassCode?: string) => {
      const cur = latestStateRef.current;
      if (!cur.settings) return;
      const target = cur.classes.find((c) => c.classCode === classCode);
      const affectedTasks = cur.tasks.filter((t) => t.classCode === classCode);
      const remainingClasses = cur.classes.filter((c) => c.classCode !== classCode);

      if (affectedTasks.length > 0) {
        const fallbackCode =
          reassignToClassCode &&
          reassignToClassCode !== classCode &&
          remainingClasses.some((c) => c.classCode === reassignToClassCode)
            ? reassignToClassCode
            : remainingClasses[0]?.classCode;
        if (!fallbackCode) {
          showToast('Create another category before removing the last one.', 'warning');
          return;
        }
        ensurePersistentStorage();
        const nowIso = new Date().toISOString();
        const nextTasks = cur.tasks.map((t) =>
          t.classCode === classCode
            ? { ...t, classCode: fallbackCode, updatedAt: nowIso }
            : t,
        );
        dispatch({
          type: 'APPLY_MUTATION',
          payload: {
            classes: remainingClasses,
            tasks: nextTasks,
            undoLabel: `Delete category ${target?.name ?? classCode}`,
          },
        });
        await saveFullState({
          classes: remainingClasses,
          tasks: nextTasks,
          occurrences: cur.occurrences,
          settings: cur.settings,
        });
        bumpChangeCounter();
        notifyOtherTabs(`delete-class:${classCode}`);
        const targetDest = remainingClasses.find((c) => c.classCode === fallbackCode);
        showToast(
          `Removed "${target?.name ?? classCode}" and moved ${affectedTasks.length} ${
            affectedTasks.length === 1 ? 'task' : 'tasks'
          } to ${targetDest?.name ?? fallbackCode}.`,
          'info',
        );
        return;
      }

      if (remainingClasses.length === cur.classes.length) return;
      ensurePersistentStorage();
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: remainingClasses,
          undoLabel: `Delete category ${target?.name ?? classCode}`,
        },
      });
      await saveClassesMetadata(remainingClasses);
      bumpChangeCounter();
      notifyOtherTabs(`delete-class:${classCode}`);
      showToast(`Removed category "${target?.name ?? classCode}".`, 'info');
    },
    [ensurePersistentStorage, bumpChangeCounter, showToast],
  );

  const handleRebalanceFromToday = React.useCallback(async () => {
    if (!state.settings) return;
    ensurePersistentStorage();
    const prevOccs = state.occurrences;
    const effectiveFrom = maxISO(getTodayISO(), state.settings.horizonStartDate);
    const res = await rebalanceScheduleAsync({
      tasks: state.tasks,
      existingOccurrences: prevOccs,
      settings: state.settings,
      effectiveFrom,
    });
    const diff = recordRebalanceDiff({
      title: `Rebalanced schedule from ${formatShortDate(effectiveFrom)}`,
      effectiveFrom,
      prevOccurrences: prevOccs,
      nextOccurrences: res.occurrences,
      tasks: state.tasks,
    });
    dispatch({
      type: 'APPLY_MUTATION',
      payload: {
        occurrences: res.occurrences,
        undoLabel: 'Rebalance future schedule',
      },
    });
    await saveOccurrenceDelta(prevOccs, res.occurrences);
    bumpChangeCounter();
    notifyOtherTabs('rebalance');
    showToast(
      `Rebalanced future schedule from ${formatShortDate(effectiveFrom)}: ${res.summary.movedCount} moved, ${res.summary.fourWeekOverlaps} 4-week overlaps.`,
      'success',
      diff.changes.length > 0,
    );
  }, [
    state.settings,
    state.tasks,
    state.occurrences,
    ensurePersistentStorage,
    recordRebalanceDiff,
    bumpChangeCounter,
    showToast,
  ]);

  const handleUpdateSettings = React.useCallback(
    async (nextSettings: ScheduleSettings, currentWeekStart?: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const weekStartChanged = nextSettings.weekStartsOn !== state.settings.weekStartsOn;
      const blackoutsChanged =
        JSON.stringify(nextSettings.blackoutWindows ?? []) !==
        JSON.stringify(state.settings.blackoutWindows ?? []);
      let nextOccs = prevOccs;
      let hasDiff = false;
      if (weekStartChanged || blackoutsChanged) {
        const effectiveFrom = maxISO(getTodayISO(), nextSettings.horizonStartDate);
        const res = await rebalanceScheduleAsync({
          tasks: state.tasks,
          existingOccurrences: prevOccs,
          settings: nextSettings,
          effectiveFrom,
        });
        nextOccs = res.occurrences;
        if (blackoutsChanged) {
          const diff = recordRebalanceDiff({
            title: 'Updated vacation / blackout windows',
            effectiveFrom,
            prevOccurrences: prevOccs,
            nextOccurrences: nextOccs,
            tasks: state.tasks,
          });
          hasDiff = diff.changes.length > 0;
        }
        if (weekStartChanged) {
          callbacksRef.current.onSyncPeriodForSettings(
            getWeekStart(currentWeekStart || getTodayISO(), nextSettings.weekStartsOn),
          );
        }
      }
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: nextOccs,
          settings: nextSettings,
          undoLabel: 'Update settings',
        },
      });
      await saveOccurrenceDelta(prevOccs, nextOccs, nextSettings);
      bumpChangeCounter();
      notifyOtherTabs('update-settings');
      showToast(
        blackoutsChanged
          ? 'Settings saved and tasks shifted around blackout windows.'
          : 'Settings saved.',
        'success',
        hasDiff,
      );
    },
    [
      state.settings,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleExportJson = React.useCallback(async () => {
    if (!state.settings) return;
    const bundle = await createFullExportBundle({
      classes: state.classes,
      tasks: state.tasks,
      occurrences: state.occurrences,
      settings: state.settings,
    });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recurring-schedule-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await markBackupCompleted(bundle.exportedAt);
    notifyOtherTabs('export-backup');
    showToast('Exported schedule JSON backup.', 'success');
  }, [
    state.classes,
    state.tasks,
    state.occurrences,
    state.settings,
    markBackupCompleted,
    showToast,
  ]);

  const handleImportState = React.useCallback(
    async (
      incoming: LoadedAppState,
      mode: 'replace' | 'merge',
      sourceLabel = 'Sync import',
    ) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const targetState =
        mode === 'merge'
          ? mergeScheduleStates(
              {
                classes: state.classes,
                tasks: state.tasks,
                occurrences: state.occurrences,
                settings: state.settings,
              },
              incoming,
            )
          : incoming;

      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: targetState.classes,
          tasks: targetState.tasks,
          occurrences: targetState.occurrences,
          settings: targetState.settings,
          undoLabel: sourceLabel,
        },
      });
      await saveFullState(targetState, undefined, { clearArchive: mode === 'replace' });
      notifyOtherTabs('import-sync');
      const start = targetState.settings.horizonStartDate;
      callbacksRef.current.onSyncPeriodForSettings(
        getWeekStart(start, targetState.settings.weekStartsOn),
        getMonthStart(start),
      );
      showToast(
        `${sourceLabel} complete (${targetState.tasks.length} tasks).`,
        'success',
      );
    },
    [
      state.classes,
      state.tasks,
      state.occurrences,
      state.settings,
      ensurePersistentStorage,
      showToast,
    ],
  );

  const handleImportJson = React.useCallback(
    async (file: File) => {
      try {
        ensurePersistentStorage();
        const text = await file.text();
        const { state: parsed, fromVersion, toVersion, migrated } =
          parseAndMigrateImportBundle(JSON.parse(text));
        await handleImportState(parsed, 'replace', 'Import JSON backup');
        if (migrated) {
          showToast(
            `Imported ${parsed.tasks.length} tasks (migrated schema v${fromVersion} → v${toVersion}).`,
            'success',
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to import JSON backup.',
          'warning',
        );
      }
    },
    [ensurePersistentStorage, handleImportState, showToast],
  );

  const handleLinkAutoBackupFile = React.useCallback(async () => {
    if (!state.settings) return;
    try {
      const handle = await pickAutoBackupFile(`recurring-schedule-${getTodayISO()}.json`);
      await saveAutoBackupFileHandle(handle);
      autoBackupHandleRef.current = handle;
      const bundle = await createFullExportBundle({
        classes: state.classes,
        tasks: state.tasks,
        occurrences: state.occurrences,
        settings: state.settings,
      });
      await writeBundleToFileHandle(handle, bundle);
      await markBackupCompleted(bundle.exportedAt);
      dispatch({
        type: 'SET_AUTO_BACKUP',
        fileName: handle.name,
        status: 'ready',
      });
      showToast(`Auto-backup linked to "${handle.name}".`, 'success');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      showToast(
        err instanceof Error ? err.message : 'Could not link auto-backup file.',
        'warning',
      );
    }
  }, [
    state.classes,
    state.tasks,
    state.occurrences,
    state.settings,
    markBackupCompleted,
    showToast,
  ]);

  const handleReconnectAutoBackupFile = React.useCallback(async () => {
    const handle = autoBackupHandleRef.current;
    if (!handle || !state.settings) return;
    try {
      const perm = await checkFileHandlePermission(handle, true);
      if (perm !== 'granted') {
        showToast('Write permission was not granted for the backup file.', 'warning');
        return;
      }
      const bundle = await createFullExportBundle({
        classes: state.classes,
        tasks: state.tasks,
        occurrences: state.occurrences,
        settings: state.settings,
      });
      await writeBundleToFileHandle(handle, bundle);
      await markBackupCompleted(bundle.exportedAt);
      dispatch({
        type: 'SET_AUTO_BACKUP',
        fileName: handle.name,
        status: 'ready',
      });
      showToast(`Auto-backup resumed for "${handle.name}".`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to write backup file.',
        'warning',
      );
    }
  }, [
    state.classes,
    state.tasks,
    state.occurrences,
    state.settings,
    markBackupCompleted,
    showToast,
  ]);

  const handleUnlinkAutoBackupFile = React.useCallback(async () => {
    await clearAutoBackupFileHandle();
    autoBackupHandleRef.current = null;
    dispatch({
      type: 'SET_AUTO_BACKUP',
      fileName: null,
      status: isFileAutoBackupSupported() ? 'unlinked' : 'unsupported',
    });
    showToast('Unlinked local auto-backup file.', 'info');
  }, [showToast]);

  const handleApplyRoutinePack = React.useCallback(
    async (pack: SanitizedRoutinePack, mode: 'replace' | 'merge') => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const today = maxISO(getTodayISO(), state.settings.horizonStartDate);

      if (mode === 'merge') {
        const merged = mergeSanitizedRoutinePack(state.classes, state.tasks, pack, today);
        if (merged.addedTasks.length === 0) {
          showToast(`All tasks from "${pack.name}" are already in your schedule.`, 'info');
          return;
        }
        const res = await rebalanceScheduleAsync({
          tasks: merged.tasks,
          existingOccurrences: state.occurrences,
          settings: state.settings,
          effectiveFrom: today,
        });
        const diff = recordRebalanceDiff({
          title: `Merged routine pack "${pack.name}"`,
          effectiveFrom: today,
          prevOccurrences: state.occurrences,
          nextOccurrences: res.occurrences,
          tasks: merged.tasks,
        });
        const nextState: LoadedAppState = {
          classes: merged.classes,
          tasks: merged.tasks,
          occurrences: res.occurrences,
          settings: state.settings,
        };
        dispatch({
          type: 'APPLY_MUTATION',
          payload: { ...nextState, undoLabel: `Merge ${pack.name}` },
        });
        await saveFullState(nextState);
        bumpChangeCounter();
        notifyOtherTabs('merge-routine-pack');
        showToast(
          `Merged ${merged.addedTasks.length} tasks from "${pack.name}".`,
          'success',
          diff.changes.length > 0,
        );
        return;
      }

      const nextSettings: ScheduleSettings = {
        ...state.settings,
        horizonStartDate: today,
        horizonDays: Math.max(365, state.settings.horizonDays),
        dailyCapacityPoints:
          pack.recommendedDailyPoints ?? state.settings.dailyCapacityPoints,
        weeklyCapacityPoints:
          pack.recommendedWeeklyPoints ?? state.settings.weeklyCapacityPoints,
      };
      const built = buildStateFromRoutinePack(pack, today);
      const generated =
        built.tasks.length > 0
          ? generateInitialSchedule(built.tasks, nextSettings).occurrences
          : [];
      const nextState: LoadedAppState = {
        classes: built.classes,
        tasks: built.tasks,
        occurrences: generated,
        settings: nextSettings,
      };
      dispatch({
        type: 'APPLY_MUTATION',
        payload: { ...nextState, undoLabel: `Load ${pack.name}` },
      });
      await saveFullState(nextState, undefined, { clearArchive: true });
      bumpChangeCounter();
      notifyOtherTabs('load-routine-pack');
      callbacksRef.current.onSyncPeriodForSettings(
        getWeekStart(today, nextSettings.weekStartsOn),
        getMonthStart(today),
      );
      showToast(`Loaded "${pack.name}" (${built.tasks.length} tasks).`, 'success');
    },
    [
      state.settings,
      state.classes,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleApplyAdvisorPatch = React.useCallback(
    async (patch: {
      taskId: string;
      allowedWeekdays?: number[];
      effortWeight?: number;
    }) => {
      const target = state.tasks.find((t) => t.id === patch.taskId);
      if (!target || !state.settings) return;
      const updated: TaskDefinition = {
        ...target,
        ...(patch.allowedWeekdays !== undefined
          ? { allowedWeekdays: patch.allowedWeekdays }
          : {}),
        ...(patch.effortWeight !== undefined
          ? { effortWeight: patch.effortWeight }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      await handleSaveTask(updated, true);
    },
    [state.tasks, state.settings, handleSaveTask],
  );

  const handleResetSeed = React.useCallback(async () => {
    const fresh = await resetToSeedState(getTodayISO());
    dispatch({ type: 'RESET_ALL', payload: fresh });
    await resetChangesSinceBackup();
    dispatch({ type: 'SET_CHANGES_SINCE_BACKUP', count: 0 });
    notifyOtherTabs('reset-seed');
    callbacksRef.current.onSyncPeriodForSettings(
      getWeekStart(fresh.settings.horizonStartDate, fresh.settings.weekStartsOn),
      getMonthStart(fresh.settings.horizonStartDate),
    );
    showToast('Schedule reset to default 15 seed tasks.', 'info');
  }, [showToast]);

  const hasExistingUserActivity = React.useMemo(
    () =>
      state.occurrences.some((o) => o.status === 'completed' || o.status === 'skipped') ||
      state.tasks.some((t) => t.label !== `Task ${t.id}`),
    [state.occurrences, state.tasks],
  );

  const setIsOnboardingOpen = React.useCallback((open: boolean) => {
    dispatch({ type: 'SET_ONBOARDING_OPEN', open });
  }, []);

  const handleSkipOnboarding = React.useCallback(() => {
    dispatch({ type: 'SET_ONBOARDING_OPEN', open: false });
    void setOnboardingCompleted(true);
  }, []);

  const handleApplyStarterPack = React.useCallback(
    async (
      packId: StarterPackId,
      mode: 'replace' | 'merge',
      overrideSettings?: ScheduleSettings,
    ) => {
      const baseSettings = overrideSettings ?? state.settings;
      if (!baseSettings) return;
      ensurePersistentStorage();
      const today = maxISO(getTodayISO(), baseSettings.horizonStartDate);
      const pack = getStarterPack(packId);

      if (mode === 'merge') {
        const merged = mergeStarterPack(state.classes, state.tasks, packId, today);
        if (merged.addedTasks.length === 0) {
          showToast(`All tasks from "${pack.name}" are already in your schedule.`, 'info');
          return;
        }
        const prevOccs = state.occurrences;
        const res = await rebalanceScheduleAsync({
          tasks: merged.tasks,
          existingOccurrences: prevOccs,
          settings: baseSettings,
          effectiveFrom: today,
        });
        const diff = recordRebalanceDiff({
          title: `Merged "${pack.name}" (${merged.addedTasks.length} new tasks)`,
          effectiveFrom: today,
          prevOccurrences: prevOccs,
          nextOccurrences: res.occurrences,
          tasks: merged.tasks,
        });
        const nextState = {
          classes: merged.classes,
          tasks: merged.tasks,
          occurrences: res.occurrences,
          settings: baseSettings,
        };
        dispatch({
          type: 'APPLY_MUTATION',
          payload: {
            ...nextState,
            undoLabel: `Merge ${pack.name}`,
          },
        });
        await saveFullState(nextState);
        bumpChangeCounter();
        notifyOtherTabs(`merge-pack:${packId}`);
        showToast(
          `Merged ${merged.addedTasks.length} tasks from "${pack.name}" into your schedule.`,
          'success',
          diff.changes.length > 0,
        );
        return;
      }

      // Replace mode
      const nextSettings: ScheduleSettings = {
        ...baseSettings,
        horizonStartDate: today,
        horizonDays: Math.max(365, baseSettings.horizonDays),
      };
      const built = buildStarterPackContent(packId, today);
      const generated =
        built.tasks.length > 0
          ? generateInitialSchedule(built.tasks, nextSettings).occurrences
          : [];
      const nextState = {
        classes: built.classes,
        tasks: built.tasks,
        occurrences: generated,
        settings: nextSettings,
      };
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          ...nextState,
          undoLabel: `Load ${pack.name}`,
        },
      });
      await saveFullState(nextState, undefined, { clearArchive: true });
      bumpChangeCounter();
      notifyOtherTabs(`load-pack:${packId}`);
      callbacksRef.current.onSyncPeriodForSettings(
        getWeekStart(today, nextSettings.weekStartsOn),
        getMonthStart(today),
      );
      showToast(
        packId === 'blank'
          ? 'Clean workspace ready! Add your first recurring task.'
          : `Loaded "${pack.name}" (${built.tasks.length} balanced recurring tasks).`,
        'success',
      );
    },
    [
      state.settings,
      state.classes,
      state.tasks,
      state.occurrences,
      ensurePersistentStorage,
      recordRebalanceDiff,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleCompleteOnboarding = React.useCallback(
    async (result: OnboardingCompletionResult) => {
      dispatch({ type: 'SET_ONBOARDING_OPEN', open: false });
      await setOnboardingCompleted(true);
      ensurePersistentStorage();

      if (!state.settings) return;
      const nextSettings: ScheduleSettings = {
        ...state.settings,
        weekStartsOn: result.weekStartsOn,
        dailyCapacityPoints: result.dailyCapacityPoints,
        weeklyCapacityPoints: result.weeklyCapacityPoints,
      };

      const settingsChanged =
        nextSettings.weekStartsOn !== state.settings.weekStartsOn ||
        nextSettings.dailyCapacityPoints !== state.settings.dailyCapacityPoints ||
        nextSettings.weeklyCapacityPoints !== state.settings.weeklyCapacityPoints;

      const selectedPack: StarterPackId =
        result.starterPackId ??
        (result.workspaceMode === 'blank' ? 'blank' : 'classic');

      if (!hasExistingUserActivity && selectedPack === 'blank') {
        await handleApplyStarterPack('blank', 'replace', nextSettings);
        callbacksRef.current.onOpenAddTask();
        return;
      }

      if (!hasExistingUserActivity && selectedPack !== 'classic') {
        await handleApplyStarterPack(selectedPack, 'replace', nextSettings);
        return;
      }

      if (settingsChanged) {
        await handleUpdateSettings(nextSettings);
      }
      showToast("You're all set! Your 1-year schedule is ready.", 'success');
    },
    [
      state.settings,
      hasExistingUserActivity,
      ensurePersistentStorage,
      handleApplyStarterPack,
      handleUpdateSettings,
      showToast,
    ],
  );

  return {
    ...state,
    toast,
    lastRebalanceDiff,
    hasExistingUserActivity,
    setIsOnboardingOpen,
    showToast,
    retryLoad,
    handleResetCorruptedDatabase,
    markBackupCompleted,
    handleUndo,
    handleToggleComplete,
    handleToggleChecklistItem,
    handleTogglePin,
    handleUpdateOccurrenceNote,
    handleBulkMarkDone,
    handleBulkSkipAll,
    handleConfirmMove,
    handleDropMove,
    handleConfirmSkip,
    handleAddTask,
    handleSaveTask,
    handleDeleteTask,
    handleSaveClasses,
    handleCreateCategory,
    handleDeleteCategory,
    handleRebalanceFromToday,
    handleUpdateSettings,
    handleApplyStarterPack,
    handleApplyRoutinePack,
    handleApplyAdvisorPatch,
    handleExportJson,
    handleImportJson,
    handleImportState,
    handleLinkAutoBackupFile,
    handleReconnectAutoBackupFile,
    handleUnlinkAutoBackupFile,
    handleResetSeed,
    handleSkipOnboarding,
    handleCompleteOnboarding,
  };
}
