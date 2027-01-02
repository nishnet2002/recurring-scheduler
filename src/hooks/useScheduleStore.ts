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
  applyChecklistItemToggle,
  applyOccurrenceWriteBatch,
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
  type LoadedAppState,
  type OccurrenceWriteOp,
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
import { sanitizeDisplayText } from '../utils/textSafety';
import {
  createWriteCoalescer,
  type WriteCoalescer,
} from '../utils/writeCoalescer';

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

interface UseScheduleStoreCallbacks {
  onInitialPeriod: (weekStart: string, monthStart: string) => void;
  onSyncPeriodForSettings: (weekStart: string, monthStart?: string) => void;
  onOpenMoveModal: (occ: TaskOccurrence, targetDate?: string) => void;
  onOpenAddTask: () => void;
}

export function useScheduleStore(callbacks: UseScheduleStoreCallbacks) {
  const [state, dispatch] = React.useReducer(storeReducer, INITIAL_STORE);
  const [toast, setToast] = React.useState<ToastMessage | null>(null);
  const [persistenceError, setPersistenceError] = React.useState<string | null>(null);
  const [lastRebalanceDiff, setLastRebalanceDiff] =
    React.useState<RebalanceDiffReport | null>(null);
  const persistRequestedRef = React.useRef(false);
  const autoBackupHandleRef = React.useRef<FileSystemFileHandle | null>(null);
  const autoBackupTimerRef = React.useRef<number | null>(null);
  const changeCounterTimerRef = React.useRef<number | null>(null);
  const pendingChangeCountRef = React.useRef<number | null>(null);
  const liveStateRef = React.useRef<ScheduleStoreState>(INITIAL_STORE);
  const callbacksRef = React.useRef(callbacks);
  const showToastRef = React.useRef<
    (text: string, tone?: ToastMessage['tone'], hasDiff?: boolean) => void
  >(() => {});
  const undoSeqRef = React.useRef(0);
  const writeCoalescerRef = React.useRef<WriteCoalescer<OccurrenceWriteOp> | null>(null);
  const batchSideEffectsRef = React.useRef<{
    scheduleChangeCountDispatch: (count: number) => void;
    scheduleAutoBackup: () => void;
  }>({
    scheduleChangeCountDispatch: () => {},
    scheduleAutoBackup: () => {},
  });
  const inFlightAsyncRebalanceRef = React.useRef(0);
  const interimOptimisticActionsRef = React.useRef<StoreAction[]>([]);

  React.useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  const getWriteCoalescer = React.useCallback((): WriteCoalescer<OccurrenceWriteOp> => {
    if (!writeCoalescerRef.current) {
      writeCoalescerRef.current = createWriteCoalescer<OccurrenceWriteOp>({
        windowMs: 120,
        flushBatch: async (ops, reasons) => {
          const res = await applyOccurrenceWriteBatch(ops, undefined, {
            incrementChanges: true,
          });
          setPersistenceError(null);
          if (res.changesSinceBackup !== undefined) {
            batchSideEffectsRef.current.scheduleChangeCountDispatch(
              res.changesSinceBackup,
            );
          }
          if (res.appliedCount > 0) {
            batchSideEffectsRef.current.scheduleAutoBackup();
            const reason =
              reasons.length === 1 ? reasons[0] : `batch:${ops.length}`;
            notifyOtherTabs(reason);
          }
        },
        onBackgroundError: (err) => {
          console.error('Failed to persist coalesced occurrence writes:', err);
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Recent changes could not be saved to browser storage.';
          setPersistenceError(message);
          showToastRef.current(
            'Could not save recent changes to browser storage. Retry or export a backup.',
            'warning',
          );
        },
      });
    }
    return writeCoalescerRef.current;
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const flushNow = () => {
      void writeCoalescerRef.current?.flush().catch((err) => {
        console.error('Failed to flush pending schedule writes:', err);
      });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', flushNow);
    // Capture phase runs before database.ts's bubble-phase pagehide db.close()
    window.addEventListener('pagehide', flushNow, { capture: true });
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow, { capture: true });
      writeCoalescerRef.current?.dispose();
    };
  }, []);

  const makeUndoMeta = React.useCallback((undoLabel: string) => {
    undoSeqRef.current += 1;
    const undoTimestamp = new Date().toISOString();
    return {
      undoLabel,
      undoId: `${Date.now()}-${undoSeqRef.current}`,
      undoTimestamp,
    };
  }, []);

  const commitAction = React.useCallback((action: StoreAction): ScheduleStoreState => {
    const next = storeReducer(liveStateRef.current, action);
    liveStateRef.current = next;
    dispatch(action);
    return next;
  }, []);

  const commitOptimisticAction = React.useCallback(
    (action: StoreAction): ScheduleStoreState => {
      if (inFlightAsyncRebalanceRef.current > 0) {
        interimOptimisticActionsRef.current.push(action);
      }
      return commitAction(action);
    },
    [commitAction],
  );

  const enqueueOccurrenceWrite = React.useCallback(
    (op: OccurrenceWriteOp, reason: string): Promise<void> =>
      getWriteCoalescer().enqueueCoalesced(op, reason),
    [getWriteCoalescer],
  );

  const enqueueMutation = React.useCallback(
    <T,>(task: () => Promise<T>): Promise<T> =>
      getWriteCoalescer().enqueueImmediate(task),
    [getWriteCoalescer],
  );

  const runAsyncRebalance = React.useCallback(
    async <T,>(
      work: () => Promise<T>,
    ): Promise<{ result: T; replayActions: StoreAction[] }> => {
      inFlightAsyncRebalanceRef.current += 1;
      const startIdx = interimOptimisticActionsRef.current.length;
      try {
        const result = await work();
        const replayActions = interimOptimisticActionsRef.current.slice(startIdx);
        return { result, replayActions };
      } finally {
        inFlightAsyncRebalanceRef.current = Math.max(
          0,
          inFlightAsyncRebalanceRef.current - 1,
        );
        if (inFlightAsyncRebalanceRef.current === 0) {
          interimOptimisticActionsRef.current = [];
        }
      }
    },
    [],
  );

  const commitWithReplays = React.useCallback(
    (primaryAction: StoreAction, replayActions: StoreAction[]): ScheduleStoreState => {
      let next = commitAction(primaryAction);
      for (const replay of replayActions) {
        const sanitized =
          replay.type === 'PATCH_OCCURRENCE'
            ? { ...replay, undoLabel: undefined }
            : replay;
        next = commitAction(sanitized);
      }
      return next;
    },
    [commitAction],
  );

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

  React.useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const dismissPersistenceError = React.useCallback(() => {
    setPersistenceError(null);
  }, []);

  const handleRetryPersist = React.useCallback(async () => {
    await enqueueMutation(async () => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      try {
        await saveFullState({
          classes: cur.classes,
          tasks: cur.tasks,
          occurrences: cur.occurrences,
          settings: cur.settings,
        });
        setPersistenceError(null);
        notifyOtherTabs('retry-persist');
        showToast('All schedule changes saved to browser storage.', 'success');
      } catch (err) {
        console.error('Failed to retry persisting schedule state:', err);
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Browser storage still could not save changes.';
        setPersistenceError(message);
        showToast('Still unable to save to browser storage. Export a JSON backup to protect your data.', 'warning');
      }
    });
  }, [enqueueMutation, showToast]);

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
      commitAction({ type: 'SET_STORAGE_DURABILITY', status });
    });
  }, [commitAction]);

  const clearPendingChangeCount = React.useCallback(() => {
    if (changeCounterTimerRef.current !== null) {
      window.clearTimeout(changeCounterTimerRef.current);
      changeCounterTimerRef.current = null;
    }
    pendingChangeCountRef.current = null;
  }, []);

  const markBackupCompleted = React.useCallback(
    async (iso = new Date().toISOString()) => {
      await writeCoalescerRef.current?.flush();
      clearPendingChangeCount();
      await Promise.all([setLastBackupAt(iso), resetChangesSinceBackup()]);
      clearPendingChangeCount();
      commitAction({ type: 'SET_LAST_BACKUP_AT', iso });
      commitAction({ type: 'SET_CHANGES_SINCE_BACKUP', count: 0 });
    },
    [clearPendingChangeCount, commitAction],
  );

  const scheduleAutoBackup = React.useCallback(() => {
    const handle = autoBackupHandleRef.current;
    if (!handle) return;
    if (autoBackupTimerRef.current !== null) {
      window.clearTimeout(autoBackupTimerRef.current);
    }
    autoBackupTimerRef.current = window.setTimeout(() => {
      autoBackupTimerRef.current = null;
      const cur = liveStateRef.current;
      if (!cur.settings || !autoBackupHandleRef.current) return;
      const targetHandle = autoBackupHandleRef.current;
      void checkFileHandlePermission(targetHandle, false)
        .then(async (perm) => {
          if (perm !== 'granted') {
            commitAction({
              type: 'SET_AUTO_BACKUP',
              fileName: targetHandle.name,
              status: 'needs-permission',
            });
            return;
          }
          const latest = liveStateRef.current;
          if (!latest.settings) return;
          const bundle = await createFullExportBundle({
            classes: latest.classes,
            tasks: latest.tasks,
            occurrences: latest.occurrences,
            settings: latest.settings,
          });
          await writeBundleToFileHandle(targetHandle, bundle);
          await markBackupCompleted(bundle.exportedAt);
          commitAction({
            type: 'SET_AUTO_BACKUP',
            fileName: targetHandle.name,
            status: 'ready',
          });
        })
        .catch(() => {
          commitAction({
            type: 'SET_AUTO_BACKUP',
            fileName: targetHandle.name,
            status: 'needs-permission',
          });
        });
    }, 1500);
  }, [commitAction, markBackupCompleted]);

  const scheduleChangeCountDispatch = React.useCallback(
    (count: number) => {
      pendingChangeCountRef.current = count;
      if (changeCounterTimerRef.current !== null) return;
      changeCounterTimerRef.current = window.setTimeout(() => {
        changeCounterTimerRef.current = null;
        const nextCount = pendingChangeCountRef.current;
        pendingChangeCountRef.current = null;
        if (nextCount !== null) {
          commitAction({ type: 'SET_CHANGES_SINCE_BACKUP', count: nextCount });
        }
      }, 250);
    },
    [commitAction],
  );

  React.useEffect(() => {
    batchSideEffectsRef.current = {
      scheduleChangeCountDispatch,
      scheduleAutoBackup,
    };
  }, [scheduleChangeCountDispatch, scheduleAutoBackup]);

  const bumpChangeCounter = React.useCallback(() => {
    void incrementChangesSinceBackup(1).then((count) => {
      scheduleChangeCountDispatch(count);
    });
    scheduleAutoBackup();
  }, [scheduleChangeCountDispatch, scheduleAutoBackup]);

  const [loadAttempt, setLoadAttempt] = React.useState(0);

  const retryLoad = React.useCallback(() => {
    db.close({ disableAutoOpen: false });
    commitAction({ type: 'LOAD_START' });
    setLoadAttempt((n) => n + 1);
  }, [commitAction]);

  const handleResetCorruptedDatabase = React.useCallback(async () => {
    commitAction({ type: 'LOAD_START' });
    try {
      await deleteAndRecreateDatabase();
    } catch (err) {
      console.error('Failed to reset corrupted database:', err);
      commitAction({ type: 'LOAD_FAILED', error: classifyStartupError(err) });
      return;
    }
    setLoadAttempt((n) => n + 1);
  }, [commitAction]);

  // Initial load + rolling 365-day horizon auto-extension + historical archiving
  React.useEffect(() => {
    let mounted = true;
    const unsubscribeBlocked = db.subscribeBlocked(() => {
      if (mounted) commitAction({ type: 'LOAD_BLOCKED' });
    });
    const watchdogTimer = window.setTimeout(() => {
      if (mounted) commitAction({ type: 'LOAD_BLOCKED' });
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

      const autoBackupSupported = isFileAutoBackupSupported();
      const autoBackupStatus: AutoBackupStatus = autoBackupSupported
        ? fileHandle
          ? 'needs-permission'
          : 'unlinked'
        : 'unsupported';
      const autoBackupFileName: string | null =
        fileHandle && autoBackupSupported ? fileHandle.name : null;
      if (fileHandle && autoBackupSupported) {
        autoBackupHandleRef.current = fileHandle;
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

      if (!mounted) return;
      clearWatchdog();
      commitAction({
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

      // Run non-blocking background startup checks after the schedule is visible
      if (fileHandle && autoBackupSupported) {
        void checkFileHandlePermission(fileHandle, false)
          .then((perm) => {
            if (!mounted) return;
            if (perm === 'granted') {
              commitAction({
                type: 'SET_AUTO_BACKUP',
                fileName: fileHandle.name,
                status: 'ready',
              });
            }
          })
          .catch(() => undefined);
      }

      const archiveCutoff = addDays(today, -365);
      void archiveOccurrencesBefore(archiveCutoff)
        .then((archivedCount) => {
          if (!mounted || archivedCount <= 0) return;
          const current = liveStateRef.current;
          const pruned = current.occurrences.filter(
            (o) =>
              !(
                o.scheduledDate < archiveCutoff &&
                (o.status === 'completed' || o.status === 'skipped')
              ),
          );
          if (pruned.length !== current.occurrences.length) {
            commitAction({
              type: 'APPLY_MUTATION',
              payload: { occurrences: pruned },
            });
          }
        })
        .catch((err) => {
          console.warn('Historical archive skipped:', err);
        });
    };

    void runLoad()
      .catch((err) => {
        clearWatchdog();
        console.error('Failed to load schedule from IndexedDB:', err);
        const error = classifyStartupError(err);
        if (mounted) commitAction({ type: 'LOAD_FAILED', error });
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
  }, [loadAttempt, commitAction]);

  // Multi-tab synchronization via BroadcastChannel (with localStorage fallback)
  React.useEffect(() => {
    let mounted = true;
    let syncSeq = 0;
    const unsubscribe = subscribeToTabSync(() => {
      syncSeq += 1;
      const mySeq = syncSeq;
      void enqueueMutation(async () => {
        if (!mounted || mySeq !== syncSeq) return;
        const [loaded, lastBackupAt, storageDurability] = await Promise.all([
          initializeOrLoadState(),
          getLastBackupAt(),
          getStorageDurability(),
        ]);
        if (!mounted || mySeq !== syncSeq) return;
        commitAction({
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
      }).catch((err) => {
        console.error('Failed to sync state from another tab:', err);
      });
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [commitAction, enqueueMutation]);

  const getTaskDisplayLabel = React.useCallback(
    (tasksList: TaskDefinition[], taskId: string): string =>
      tasksList.find((t) => t.id === taskId)?.label ?? taskId,
    [],
  );

  const handleUndo = React.useCallback(async () => {
    await enqueueMutation(async () => {
      const cur = liveStateRef.current;
      if (cur.undoStack.length === 0) return;
      const latest = cur.undoStack[0];
      const prevSettings = cur.settings;
      try {
        await saveFullState({
          classes: latest.classes,
          tasks: latest.tasks,
          occurrences: latest.occurrences,
          settings: latest.settings,
        });
      } catch (err) {
        console.error('Failed to persist undo snapshot:', err);
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Failed to save undo snapshot to browser storage.';
        setPersistenceError(message);
        showToast('Could not undo because browser storage failed to save.', 'warning');
        return;
      }
      commitAction({ type: 'POP_UNDO', snapshot: latest });
      setPersistenceError(null);
      bumpChangeCounter();
      notifyOtherTabs(`undo:${latest.label}`);
      if (
        prevSettings &&
        (prevSettings.weekStartsOn !== latest.settings.weekStartsOn ||
          prevSettings.horizonStartDate !== latest.settings.horizonStartDate)
      ) {
        const anchor = maxISO(getTodayISO(), latest.settings.horizonStartDate);
        callbacksRef.current.onSyncPeriodForSettings(
          getWeekStart(anchor, latest.settings.weekStartsOn),
          getMonthStart(anchor),
        );
      }
      showToast(`Undid: ${latest.label}`, 'info');
    });
  }, [bumpChangeCounter, commitAction, enqueueMutation, showToast]);

  const handleToggleComplete = React.useCallback(
    async (occ: TaskOccurrence) => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const latestOcc = cur.occurrences.find((o) => o.occurrenceId === occ.occurrenceId);
      if (!latestOcc) return;
      const task = cur.tasks.find((t) => t.id === latestOcc.taskId);
      const isFloating = task?.recurrenceMode === 'floating';

      if (isFloating) {
        await enqueueMutation(async () => {
          const latest = liveStateRef.current;
          if (!latest.settings) return;
          const currentOcc = latest.occurrences.find(
            (o) => o.occurrenceId === occ.occurrenceId,
          );
          if (!currentOcc) return;
          ensurePersistentStorage();
          const nowIso = new Date().toISOString();
          const nextStatus: OccurrenceStatus =
            currentOcc.status === 'completed' ? 'pending' : 'completed';
          const updatedOcc: TaskOccurrence = {
            ...currentOcc,
            status: nextStatus,
            completedAt: nextStatus === 'completed' ? nowIso : undefined,
            updatedAt: nowIso,
          };
          const prevOccs = latest.occurrences;
          const baseOccs = prevOccs.map((o) =>
            o.occurrenceId === currentOcc.occurrenceId ? updatedOcc : o,
          );
          const anchorIso =
            nextStatus === 'completed'
              ? addDays(nowIso.slice(0, 10), 1)
              : maxISO(getTodayISO(), latest.settings.horizonStartDate);
          const { result: res, replayActions } = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: latest.tasks,
              existingOccurrences: baseOccs,
              settings: latest.settings!,
              effectiveFrom: anchorIso,
            }),
          );
          const taskLabel = getTaskDisplayLabel(latest.tasks, currentOcc.taskId);
          commitWithReplays(
            {
              type: 'APPLY_MUTATION',
              payload: {
                occurrences: res.occurrences,
                ...makeUndoMeta(
                  nextStatus === 'completed'
                    ? `Complete ${taskLabel}`
                    : `Reopen ${taskLabel}`,
                ),
              },
            },
            replayActions,
          );
          await saveOccurrenceDelta(prevOccs, res.occurrences);
          bumpChangeCounter();
          notifyOtherTabs(`toggle-complete:${currentOcc.occurrenceId}`);
          showToast(
            nextStatus === 'completed'
              ? `${taskLabel} done — next floating date shifted from today.`
              : `${taskLabel} reopened and floating dates updated.`,
            nextStatus === 'completed' ? 'success' : 'info',
          );
        });
        return;
      }

      ensurePersistentStorage();
      const taskLabel = getTaskDisplayLabel(cur.tasks, latestOcc.taskId);
      const nowIso = new Date().toISOString();
      const nextStatus: OccurrenceStatus =
        latestOcc.status === 'completed' ? 'pending' : 'completed';
      const patch = {
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? nowIso : undefined,
        updatedAt: nowIso,
      };
      commitOptimisticAction({
        type: 'PATCH_OCCURRENCE',
        occurrenceId: latestOcc.occurrenceId,
        patch,
        ...makeUndoMeta(
          nextStatus === 'completed'
            ? `Complete ${taskLabel}`
            : `Reopen ${taskLabel}`,
        ),
      });
      showToast(
        nextStatus === 'completed'
          ? `${taskLabel} marked done and saved in this browser.`
          : `${taskLabel} reopened.`,
        nextStatus === 'completed' ? 'success' : 'info',
      );
      await enqueueOccurrenceWrite(
        { kind: 'patch', occurrenceId: latestOcc.occurrenceId, patch },
        `toggle-complete:${latestOcc.occurrenceId}`,
      );
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      enqueueOccurrenceWrite,
      runAsyncRebalance,
      commitOptimisticAction,
      commitWithReplays,
      getTaskDisplayLabel,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleToggleChecklistItem = React.useCallback(
    async (occ: TaskOccurrence, itemId: string) => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      if (!cur.occurrences.some((o) => o.occurrenceId === occ.occurrenceId)) return;
      ensurePersistentStorage();
      const updatedAt = new Date().toISOString();
      commitOptimisticAction({
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: occ.occurrenceId,
        itemId,
        updatedAt,
      });
      await enqueueOccurrenceWrite(
        {
          kind: 'toggle-checklist',
          occurrenceId: occ.occurrenceId,
          itemId,
          updatedAt,
        },
        `checklist:${occ.occurrenceId}`,
      );
    },
    [ensurePersistentStorage, commitOptimisticAction, enqueueOccurrenceWrite],
  );

  const handleTogglePin = React.useCallback(
    async (occ: TaskOccurrence) => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const latestOcc = cur.occurrences.find((o) => o.occurrenceId === occ.occurrenceId);
      if (!latestOcc) return;
      ensurePersistentStorage();
      const taskLabel = getTaskDisplayLabel(cur.tasks, latestOcc.taskId);
      const nextPinned = !latestOcc.isPinned;
      const patch = {
        isPinned: nextPinned,
        updatedAt: new Date().toISOString(),
      };
      commitOptimisticAction({
        type: 'PATCH_OCCURRENCE',
        occurrenceId: latestOcc.occurrenceId,
        patch,
        ...makeUndoMeta(`${latestOcc.isPinned ? 'Unpin' : 'Pin'} ${taskLabel}`),
      });
      await enqueueOccurrenceWrite(
        { kind: 'patch', occurrenceId: latestOcc.occurrenceId, patch },
        `toggle-pin:${latestOcc.occurrenceId}`,
      );
    },
    [
      ensurePersistentStorage,
      commitOptimisticAction,
      enqueueOccurrenceWrite,
      getTaskDisplayLabel,
      makeUndoMeta,
    ],
  );

  const handleUpdateOccurrenceNote = React.useCallback(
    async (occ: TaskOccurrence, note: string) => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const latestOcc = cur.occurrences.find((o) => o.occurrenceId === occ.occurrenceId);
      if (!latestOcc) return;
      ensurePersistentStorage();
      const cleaned = note.trim();
      const patch = {
        note: cleaned || undefined,
        updatedAt: new Date().toISOString(),
      };
      commitOptimisticAction({
        type: 'PATCH_OCCURRENCE',
        occurrenceId: latestOcc.occurrenceId,
        patch,
        ...makeUndoMeta(
          cleaned ? `Add note on ${latestOcc.taskId}` : `Clear note on ${latestOcc.taskId}`,
        ),
      });
      showToast(cleaned ? 'Saved occurrence note.' : 'Cleared occurrence note.', 'success');
      await enqueueOccurrenceWrite(
        { kind: 'patch', occurrenceId: latestOcc.occurrenceId, patch },
        `note:${latestOcc.occurrenceId}`,
      );
    },
    [
      ensurePersistentStorage,
      commitOptimisticAction,
      enqueueOccurrenceWrite,
      makeUndoMeta,
      showToast,
    ],
  );

  const handleBulkMarkDone = React.useCallback(
    async (selected: TaskOccurrence[]) => {
      if (selected.length === 0) return;
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const prevOccs = cur.occurrences;
        const targetIds = new Set(selected.map((o) => o.occurrenceId));
        const nowIso = new Date().toISOString();
        let nextOccs = prevOccs.map((o) =>
          targetIds.has(o.occurrenceId)
            ? { ...o, status: 'completed' as const, completedAt: nowIso, updatedAt: nowIso }
            : o,
        );
        const hasFloating = selected.some(
          (occ) => cur.tasks.find((t) => t.id === occ.taskId)?.recurrenceMode === 'floating',
        );
        let replayActions: StoreAction[] = [];
        if (hasFloating) {
          const rebalanced = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: cur.tasks,
              existingOccurrences: nextOccs,
              settings: cur.settings!,
              effectiveFrom: addDays(nowIso.slice(0, 10), 1),
            }),
          );
          nextOccs = rebalanced.result.occurrences;
          replayActions = rebalanced.replayActions;
        }
        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              occurrences: nextOccs,
              ...makeUndoMeta(`Complete ${selected.length} past-due tasks`),
            },
          },
          replayActions,
        );
        await saveOccurrenceDelta(prevOccs, nextOccs);
        bumpChangeCounter();
        notifyOtherTabs(`bulk-done:${selected.length}`);
        showToast(
          `Marked ${selected.length} past-due ${selected.length === 1 ? 'task' : 'tasks'} done${hasFloating ? ' and shifted floating dates' : ''}.`,
          'success',
        );
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleBulkSkipAll = React.useCallback(
    async (overdueList: TaskOccurrence[]) => {
      if (overdueList.length === 0) return;
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const prevOccs = cur.occurrences;
        const targetIds = new Set(overdueList.map((o) => o.occurrenceId));
        const nowIso = new Date().toISOString();
        const withSkips = prevOccs.map((o) =>
          targetIds.has(o.occurrenceId)
            ? { ...o, status: 'skipped' as const, skippedAt: nowIso, updatedAt: nowIso }
            : o,
        );

        const effectiveFrom = maxISO(getTodayISO(), cur.settings.horizonStartDate);
        const { result: res, replayActions } = await runAsyncRebalance(() =>
          rebalanceScheduleAsync({
            tasks: cur.tasks,
            existingOccurrences: withSkips,
            settings: cur.settings!,
            effectiveFrom,
          }),
        );

        const diff = recordRebalanceDiff({
          title: `Skipped ${overdueList.length} past-due tasks & rebalanced`,
          effectiveFrom,
          prevOccurrences: withSkips,
          nextOccurrences: res.occurrences,
          tasks: cur.tasks,
        });

        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              occurrences: res.occurrences,
              ...makeUndoMeta(`Skip ${overdueList.length} past-due tasks`),
            },
          },
          replayActions,
        );
        await saveOccurrenceDelta(prevOccs, res.occurrences);
        bumpChangeCounter();
        notifyOtherTabs(`bulk-skip:${overdueList.length}`);
        showToast(
          `Skipped ${overdueList.length} past-due tasks and adjusted ${res.summary.movedCount} upcoming tasks.`,
          'info',
          diff.changes.length > 0,
        );
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleConfirmMove = React.useCallback(
    async (occ: TaskOccurrence, targetDate: string, rebalanceFollowing: boolean) => {
      if (rebalanceFollowing) {
        await enqueueMutation(async () => {
          const cur = liveStateRef.current;
          if (!cur.settings) return;
          const latestOcc = cur.occurrences.find(
            (o) => o.occurrenceId === occ.occurrenceId,
          );
          if (!latestOcc) return;
          ensurePersistentStorage();
          const prevOccs = cur.occurrences;
          const movedOcc: TaskOccurrence = {
            ...latestOcc,
            scheduledDate: targetDate,
            isPinned: true,
            updatedAt: new Date().toISOString(),
          };
          const movedOccs = prevOccs.map((o) =>
            o.occurrenceId === latestOcc.occurrenceId ? movedOcc : o,
          );
          const effectiveFrom = maxISO(addDays(targetDate, 1), getTodayISO());
          const { result: res, replayActions } = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: cur.tasks,
              existingOccurrences: movedOccs,
              settings: cur.settings!,
              effectiveFrom,
            }),
          );
          const taskLabel = getTaskDisplayLabel(cur.tasks, latestOcc.taskId);
          const diff = recordRebalanceDiff({
            title: `Moved ${taskLabel} to ${formatShortDate(targetDate)} & rebalanced`,
            effectiveFrom,
            prevOccurrences: movedOccs,
            nextOccurrences: res.occurrences,
            tasks: cur.tasks,
          });
          commitWithReplays(
            {
              type: 'APPLY_MUTATION',
              payload: {
                occurrences: res.occurrences,
                ...makeUndoMeta(`Move ${taskLabel} & rebalance`),
              },
            },
            replayActions,
          );
          await saveOccurrenceDelta(prevOccs, res.occurrences);
          bumpChangeCounter();
          notifyOtherTabs(`move-rebalance:${latestOcc.taskId}`);
          showToast(
            `Moved ${taskLabel} to ${formatShortDate(targetDate)} and adjusted ${res.summary.movedCount} later tasks.`,
            'success',
            diff.changes.length > 0,
          );
        });
        return;
      }

      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const latestOcc = cur.occurrences.find((o) => o.occurrenceId === occ.occurrenceId);
      if (!latestOcc) return;
      ensurePersistentStorage();
      const taskLabel = getTaskDisplayLabel(cur.tasks, latestOcc.taskId);
      const patch = {
        scheduledDate: targetDate,
        isPinned: true,
        updatedAt: new Date().toISOString(),
      };
      commitOptimisticAction({
        type: 'PATCH_OCCURRENCE',
        occurrenceId: latestOcc.occurrenceId,
        patch,
        ...makeUndoMeta(`Move ${taskLabel} to ${targetDate}`),
      });
      showToast(
        `Moved ${taskLabel} to ${formatShortDate(targetDate)} (pinned).`,
        'success',
      );
      await enqueueOccurrenceWrite(
        { kind: 'patch', occurrenceId: latestOcc.occurrenceId, patch },
        `move:${latestOcc.occurrenceId}`,
      );
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      enqueueOccurrenceWrite,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitOptimisticAction,
      commitWithReplays,
      getTaskDisplayLabel,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleDropMove = React.useCallback(
    async (occurrenceId: string, targetDate: string) => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const occ = cur.occurrences.find((o) => o.occurrenceId === occurrenceId);
      if (!occ || occ.scheduledDate === targetDate) return;

      const validation = validateMove(
        occ,
        targetDate,
        cur.tasks,
        cur.occurrences,
        cur.settings,
        getTodayISO(),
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
        const taskLabel = getTaskDisplayLabel(cur.tasks, occ.taskId);
        showToast(
          `Moved ${taskLabel} to ${formatShortDate(targetDate)} (${validation.reasons[0]}).`,
          'warning',
        );
      }
    },
    [getTaskDisplayLabel, handleConfirmMove, showToast],
  );

  const handleConfirmSkip = React.useCallback(
    async (occ: TaskOccurrence, policy: SkipPolicy, note?: string) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        const latestOcc = cur.occurrences.find(
          (o) => o.occurrenceId === occ.occurrenceId,
        );
        if (!latestOcc) return;
        ensurePersistentStorage();
        const prevOccs = cur.occurrences;
        const nowIso = new Date().toISOString();
        const withSkip = prevOccs.map((o) =>
          o.occurrenceId === latestOcc.occurrenceId
            ? {
                ...o,
                status: 'skipped' as const,
                skippedAt: nowIso,
                updatedAt: nowIso,
                note: note !== undefined ? note || undefined : o.note,
              }
            : o,
        );

        const effectiveFrom = addDays(latestOcc.scheduledDate, 1);
        const { result: res, replayActions } = await runAsyncRebalance(() =>
          rebalanceScheduleAsync({
            tasks: cur.tasks,
            existingOccurrences: withSkip,
            settings: cur.settings!,
            effectiveFrom,
            forceRecoveryTaskId: policy === 'reschedule_soonest' ? latestOcc.taskId : undefined,
          }),
        );

        const taskLabel = getTaskDisplayLabel(cur.tasks, latestOcc.taskId);
        const diff = recordRebalanceDiff({
          title: `Skipped ${taskLabel} on ${formatShortDate(latestOcc.scheduledDate)}`,
          effectiveFrom,
          prevOccurrences: withSkip,
          nextOccurrences: res.occurrences,
          tasks: cur.tasks,
        });

        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              occurrences: res.occurrences,
              ...makeUndoMeta(`Skip ${taskLabel} on ${latestOcc.scheduledDate}`),
            },
          },
          replayActions,
        );
        await saveOccurrenceDelta(prevOccs, res.occurrences);
        bumpChangeCounter();
        notifyOtherTabs(`skip:${latestOcc.occurrenceId}`);
        showToast(
          `Skipped ${taskLabel} on ${formatShortDate(latestOcc.scheduledDate)} and adjusted ${res.summary.movedCount} later tasks.`,
          'info',
          diff.changes.length > 0,
        );
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitWithReplays,
      getTaskDisplayLabel,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleAddTask = React.useCallback(
    async (newTask: TaskDefinition) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const prevOccs = cur.occurrences;
        const nextTasks = [...cur.tasks, newTask];
        const nextClasses = cur.classes.some((c) => c.classCode === newTask.classCode)
          ? cur.classes
          : [
              ...cur.classes,
              {
                classCode: newTask.classCode,
                name: `Category ${newTask.classCode}`,
                colorHex: getDefaultClassColor(newTask.classCode),
                description: `Tasks prefixed with ${newTask.classCode}.`,
              },
            ];

        const effectiveFrom = maxISO(newTask.startDate, cur.settings.horizonStartDate);
        const { result: res, replayActions } = await runAsyncRebalance(() =>
          rebalanceScheduleAsync({
            tasks: nextTasks,
            existingOccurrences: prevOccs,
            settings: cur.settings!,
            effectiveFrom,
          }),
        );

        const diff = recordRebalanceDiff({
          title: `Added ${newTask.label} (${newTask.id})`,
          effectiveFrom,
          prevOccurrences: prevOccs,
          nextOccurrences: res.occurrences,
          tasks: nextTasks,
        });

        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              classes: nextClasses,
              tasks: nextTasks,
              occurrences: res.occurrences,
              ...makeUndoMeta(`Add ${newTask.label}`),
            },
          },
          replayActions,
        );
        await saveTaskAndDelta(newTask, nextClasses, prevOccs, res.occurrences);
        bumpChangeCounter();
        notifyOtherTabs(`add-task:${newTask.id}`);
        showToast(
          `Added ${newTask.label} from ${formatShortDate(effectiveFrom)} and adjusted ${res.summary.movedCount} upcoming tasks.`,
          'success',
          diff.changes.length > 0,
        );
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleSaveTask = React.useCallback(
    async (updated: TaskDefinition, shouldRebalance: boolean) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const stamped: TaskDefinition = {
          ...updated,
          updatedAt: new Date().toISOString(),
        };
        const prevOccs = cur.occurrences;
        const nextTasks = cur.tasks.map((t) => (t.id === stamped.id ? stamped : t));
        const nextClasses = cur.classes.some((c) => c.classCode === stamped.classCode)
          ? cur.classes
          : [
              ...cur.classes,
              {
                classCode: updated.classCode,
                name: `Category ${updated.classCode}`,
                colorHex: getDefaultClassColor(updated.classCode),
                description: `Tasks in Category ${updated.classCode}.`,
              },
            ];

        let nextOccs = prevOccs;
        let hasDiff = false;
        let replayActions: StoreAction[] = [];
        if (shouldRebalance) {
          const effectiveFrom = maxISO(getTodayISO(), cur.settings.horizonStartDate);
          const rebalanced = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: nextTasks,
              existingOccurrences: prevOccs,
              settings: cur.settings!,
              effectiveFrom,
            }),
          );
          nextOccs = rebalanced.result.occurrences;
          replayActions = rebalanced.replayActions;
          const diff = recordRebalanceDiff({
            title: `Updated ${updated.label} (${updated.id})`,
            effectiveFrom,
            prevOccurrences: prevOccs,
            nextOccurrences: nextOccs,
            tasks: nextTasks,
          });
          hasDiff = diff.changes.length > 0;
        }

        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              classes: nextClasses,
              tasks: nextTasks,
              occurrences: nextOccs,
              ...makeUndoMeta(`Edit ${updated.label}`),
            },
          },
          replayActions,
        );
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
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleDeleteTask = React.useCallback(
    async (taskId: string) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const prevOccs = cur.occurrences;
        const target = cur.tasks.find((t) => t.id === taskId);
        const taskName = target?.label ?? taskId;
        const nextTasks = cur.tasks.filter((t) => t.id !== taskId);
        const effectiveFrom = maxISO(getTodayISO(), cur.settings.horizonStartDate);
        const remainingOccs = prevOccs.filter(
          (o) => o.taskId !== taskId || o.status === 'completed' || o.status === 'skipped',
        );
        const { result: res, replayActions } = await runAsyncRebalance(() =>
          rebalanceScheduleAsync({
            tasks: nextTasks,
            existingOccurrences: remainingOccs,
            settings: cur.settings!,
            effectiveFrom,
          }),
        );

        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              tasks: nextTasks,
              occurrences: res.occurrences,
              ...makeUndoMeta(`Delete ${taskName}`),
            },
          },
          replayActions,
        );
        await deleteTaskAndDelta(taskId, prevOccs, res.occurrences);
        bumpChangeCounter();
        notifyOtherTabs(`delete-task:${taskId}`);
        showToast(`Removed "${taskName}" and rebalanced remaining tasks.`, 'info');
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleSaveClasses = React.useCallback(
    async (updatedClasses: ClassMetadata[]) => {
      await enqueueMutation(async () => {
        if (!liveStateRef.current.settings) return;
        ensurePersistentStorage();
        const sanitizedClasses = updatedClasses.map((cls) => ({
          ...cls,
          name: sanitizeDisplayText(cls.name) || `Category ${cls.classCode}`,
          description: sanitizeDisplayText(cls.description, { multiline: true }),
        }));
        commitAction({
          type: 'APPLY_MUTATION',
          payload: {
            classes: sanitizedClasses,
            ...makeUndoMeta('Update categories'),
          },
        });
        await saveClassesMetadata(sanitizedClasses);
        bumpChangeCounter();
        notifyOtherTabs('save-classes');
        showToast('Category names & colors saved.', 'success');
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      commitAction,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleCreateCategory = React.useCallback(
    async (input: {
      name: string;
      colorHex?: string;
      description?: string;
    }): Promise<ClassMetadata | null> => {
      const trimmedName = sanitizeDisplayText(input.name);
      if (!trimmedName) return null;

      return enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return null;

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
          description: sanitizeDisplayText(input.description ?? '', { multiline: true }),
        };
        const nextClasses = [...cur.classes, created];

        commitAction({
          type: 'APPLY_MUTATION',
          payload: {
            classes: nextClasses,
            ...makeUndoMeta(`Add category ${created.name}`),
          },
        });
        await saveClassesMetadata(nextClasses);
        bumpChangeCounter();
        notifyOtherTabs(`create-class:${created.classCode}`);
        showToast(`Added category "${created.name}".`, 'success');
        return created;
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      commitAction,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleDeleteCategory = React.useCallback(
    async (classCode: string, reassignToClassCode?: string) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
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
          commitAction({
            type: 'APPLY_MUTATION',
            payload: {
              classes: remainingClasses,
              tasks: nextTasks,
              ...makeUndoMeta(`Delete category ${target?.name ?? classCode}`),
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
        commitAction({
          type: 'APPLY_MUTATION',
          payload: {
            classes: remainingClasses,
            ...makeUndoMeta(`Delete category ${target?.name ?? classCode}`),
          },
        });
        await saveClassesMetadata(remainingClasses);
        bumpChangeCounter();
        notifyOtherTabs(`delete-class:${classCode}`);
        showToast(`Removed category "${target?.name ?? classCode}".`, 'info');
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      commitAction,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleRebalanceFromToday = React.useCallback(async () => {
    await enqueueMutation(async () => {
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      ensurePersistentStorage();
      const prevOccs = cur.occurrences;
      const effectiveFrom = maxISO(getTodayISO(), cur.settings.horizonStartDate);
      const { result: res, replayActions } = await runAsyncRebalance(() =>
        rebalanceScheduleAsync({
          tasks: cur.tasks,
          existingOccurrences: prevOccs,
          settings: cur.settings!,
          effectiveFrom,
        }),
      );
      const diff = recordRebalanceDiff({
        title: `Rebalanced schedule from ${formatShortDate(effectiveFrom)}`,
        effectiveFrom,
        prevOccurrences: prevOccs,
        nextOccurrences: res.occurrences,
        tasks: cur.tasks,
      });
      commitWithReplays(
        {
          type: 'APPLY_MUTATION',
          payload: {
            occurrences: res.occurrences,
            ...makeUndoMeta('Rebalance future schedule'),
          },
        },
        replayActions,
      );
      await saveOccurrenceDelta(prevOccs, res.occurrences);
      bumpChangeCounter();
      notifyOtherTabs('rebalance');
      showToast(
        `Rebalanced future schedule from ${formatShortDate(effectiveFrom)}: ${res.summary.movedCount} moved, ${res.summary.fourWeekOverlaps} 4-week overlaps.`,
        'success',
        diff.changes.length > 0,
      );
    });
  }, [
    ensurePersistentStorage,
    enqueueMutation,
    runAsyncRebalance,
    recordRebalanceDiff,
    commitWithReplays,
    makeUndoMeta,
    bumpChangeCounter,
    showToast,
  ]);

  const handleUpdateSettings = React.useCallback(
    async (nextSettings: ScheduleSettings, currentWeekStart?: string) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const prevOccs = cur.occurrences;
        const weekStartChanged = nextSettings.weekStartsOn !== cur.settings.weekStartsOn;
        const blackoutsChanged =
          JSON.stringify(nextSettings.blackoutWindows ?? []) !==
          JSON.stringify(cur.settings.blackoutWindows ?? []);
        let nextOccs = prevOccs;
        let hasDiff = false;
        let replayActions: StoreAction[] = [];
        if (weekStartChanged || blackoutsChanged) {
          const effectiveFrom = maxISO(getTodayISO(), nextSettings.horizonStartDate);
          const rebalanced = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: cur.tasks,
              existingOccurrences: prevOccs,
              settings: nextSettings,
              effectiveFrom,
            }),
          );
          nextOccs = rebalanced.result.occurrences;
          replayActions = rebalanced.replayActions;
          if (blackoutsChanged) {
            const diff = recordRebalanceDiff({
              title: 'Updated vacation / blackout windows',
              effectiveFrom,
              prevOccurrences: prevOccs,
              nextOccurrences: nextOccs,
              tasks: cur.tasks,
            });
            hasDiff = diff.changes.length > 0;
          }
          if (weekStartChanged) {
            callbacksRef.current.onSyncPeriodForSettings(
              getWeekStart(currentWeekStart || getTodayISO(), nextSettings.weekStartsOn),
            );
          }
        }
        commitWithReplays(
          {
            type: 'APPLY_MUTATION',
            payload: {
              occurrences: nextOccs,
              settings: nextSettings,
              ...makeUndoMeta('Update settings'),
            },
          },
          replayActions,
        );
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
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleExportJson = React.useCallback(async () => {
    const cur = liveStateRef.current;
    if (!cur.settings) return;
    const bundle = await createFullExportBundle({
      classes: cur.classes,
      tasks: cur.tasks,
      occurrences: cur.occurrences,
      settings: cur.settings,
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
  }, [markBackupCompleted, showToast]);

  const handleImportState = React.useCallback(
    async (
      incoming: LoadedAppState,
      mode: 'replace' | 'merge',
      sourceLabel = 'Sync import',
    ) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const targetState =
          mode === 'merge'
            ? mergeScheduleStates(
                {
                  classes: cur.classes,
                  tasks: cur.tasks,
                  occurrences: cur.occurrences,
                  settings: cur.settings,
                },
                incoming,
              )
            : incoming;

        commitAction({
          type: 'APPLY_MUTATION',
          payload: {
            classes: targetState.classes,
            tasks: targetState.tasks,
            occurrences: targetState.occurrences,
            settings: targetState.settings,
            ...makeUndoMeta(sourceLabel),
          },
        });
        await saveFullState(targetState);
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
      });
    },
    [ensurePersistentStorage, enqueueMutation, commitAction, makeUndoMeta, showToast],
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
    if (!liveStateRef.current.settings) return;
    try {
      const handle = await pickAutoBackupFile(`recurring-schedule-${getTodayISO()}.json`);
      await saveAutoBackupFileHandle(handle);
      autoBackupHandleRef.current = handle;
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const bundle = await createFullExportBundle({
        classes: cur.classes,
        tasks: cur.tasks,
        occurrences: cur.occurrences,
        settings: cur.settings,
      });
      await writeBundleToFileHandle(handle, bundle);
      await markBackupCompleted(bundle.exportedAt);
      commitAction({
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
  }, [commitAction, markBackupCompleted, showToast]);

  const handleReconnectAutoBackupFile = React.useCallback(async () => {
    const handle = autoBackupHandleRef.current;
    if (!handle || !liveStateRef.current.settings) return;
    try {
      const perm = await checkFileHandlePermission(handle, true);
      if (perm !== 'granted') {
        showToast('Write permission was not granted for the backup file.', 'warning');
        return;
      }
      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const bundle = await createFullExportBundle({
        classes: cur.classes,
        tasks: cur.tasks,
        occurrences: cur.occurrences,
        settings: cur.settings,
      });
      await writeBundleToFileHandle(handle, bundle);
      await markBackupCompleted(bundle.exportedAt);
      commitAction({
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
  }, [commitAction, markBackupCompleted, showToast]);

  const handleUnlinkAutoBackupFile = React.useCallback(async () => {
    await clearAutoBackupFileHandle();
    autoBackupHandleRef.current = null;
    commitAction({
      type: 'SET_AUTO_BACKUP',
      fileName: null,
      status: isFileAutoBackupSupported() ? 'unlinked' : 'unsupported',
    });
    showToast('Unlinked local auto-backup file.', 'info');
  }, [commitAction, showToast]);

  const handleApplyRoutinePack = React.useCallback(
    async (pack: SanitizedRoutinePack, mode: 'replace' | 'merge') => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        if (!cur.settings) return;
        ensurePersistentStorage();
        const today = maxISO(getTodayISO(), cur.settings.horizonStartDate);

        if (mode === 'merge') {
          const merged = mergeSanitizedRoutinePack(cur.classes, cur.tasks, pack, today);
          if (merged.addedTasks.length === 0) {
            showToast(`All tasks from "${pack.name}" are already in your schedule.`, 'info');
            return;
          }
          const prevOccs = cur.occurrences;
          const { result: res, replayActions } = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: merged.tasks,
              existingOccurrences: prevOccs,
              settings: cur.settings!,
              effectiveFrom: today,
            }),
          );
          const diff = recordRebalanceDiff({
            title: `Merged routine pack "${pack.name}"`,
            effectiveFrom: today,
            prevOccurrences: prevOccs,
            nextOccurrences: res.occurrences,
            tasks: merged.tasks,
          });
          const nextState: LoadedAppState = {
            classes: merged.classes,
            tasks: merged.tasks,
            occurrences: res.occurrences,
            settings: cur.settings,
          };
          commitWithReplays(
            {
              type: 'APPLY_MUTATION',
              payload: { ...nextState, ...makeUndoMeta(`Merge ${pack.name}`) },
            },
            replayActions,
          );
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
          ...cur.settings,
          horizonStartDate: today,
          horizonDays: Math.max(365, cur.settings.horizonDays),
          dailyCapacityPoints:
            pack.recommendedDailyPoints ?? cur.settings.dailyCapacityPoints,
          weeklyCapacityPoints:
            pack.recommendedWeeklyPoints ?? cur.settings.weeklyCapacityPoints,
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
        commitAction({
          type: 'APPLY_MUTATION',
          payload: { ...nextState, ...makeUndoMeta(`Load ${pack.name}`) },
        });
        await saveFullState(nextState);
        bumpChangeCounter();
        notifyOtherTabs('load-routine-pack');
        callbacksRef.current.onSyncPeriodForSettings(
          getWeekStart(today, nextSettings.weekStartsOn),
          getMonthStart(today),
        );
        showToast(`Loaded "${pack.name}" (${built.tasks.length} tasks).`, 'success');
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitAction,
      commitWithReplays,
      makeUndoMeta,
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
      const cur = liveStateRef.current;
      const target = cur.tasks.find((t) => t.id === patch.taskId);
      if (!target || !cur.settings) return;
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
    [handleSaveTask],
  );

  const handleResetSeed = React.useCallback(async () => {
    await enqueueMutation(async () => {
      clearPendingChangeCount();
      const fresh = await resetToSeedState(getTodayISO());
      commitAction({ type: 'RESET_ALL', payload: fresh });
      await resetChangesSinceBackup();
      clearPendingChangeCount();
      commitAction({ type: 'SET_CHANGES_SINCE_BACKUP', count: 0 });
      notifyOtherTabs('reset-seed');
      callbacksRef.current.onSyncPeriodForSettings(
        getWeekStart(fresh.settings.horizonStartDate, fresh.settings.weekStartsOn),
        getMonthStart(fresh.settings.horizonStartDate),
      );
      showToast(`Schedule reset to default ${fresh.tasks.length} seed tasks.`, 'info');
    });
  }, [clearPendingChangeCount, commitAction, enqueueMutation, showToast]);

  const hasExistingUserActivity = React.useMemo(
    () =>
      state.scheduleOccurrences.some(
        (o) => o.status === 'completed' || o.status === 'skipped',
      ) || state.tasks.some((t) => t.label !== `Task ${t.id}`),
    [state.scheduleOccurrences, state.tasks],
  );

  const setIsOnboardingOpen = React.useCallback(
    (open: boolean) => {
      commitAction({ type: 'SET_ONBOARDING_OPEN', open });
    },
    [commitAction],
  );

  const handleSkipOnboarding = React.useCallback(() => {
    commitAction({ type: 'SET_ONBOARDING_OPEN', open: false });
    void setOnboardingCompleted(true);
  }, [commitAction]);

  const handleApplyStarterPack = React.useCallback(
    async (
      packId: StarterPackId,
      mode: 'replace' | 'merge',
      overrideSettings?: ScheduleSettings,
    ) => {
      await enqueueMutation(async () => {
        const cur = liveStateRef.current;
        const baseSettings = overrideSettings ?? cur.settings;
        if (!baseSettings) return;
        ensurePersistentStorage();
        const today = maxISO(getTodayISO(), baseSettings.horizonStartDate);
        const pack = getStarterPack(packId);

        if (mode === 'merge') {
          const merged = mergeStarterPack(cur.classes, cur.tasks, packId, today);
          if (merged.addedTasks.length === 0) {
            showToast(`All tasks from "${pack.name}" are already in your schedule.`, 'info');
            return;
          }
          const prevOccs = cur.occurrences;
          const { result: res, replayActions } = await runAsyncRebalance(() =>
            rebalanceScheduleAsync({
              tasks: merged.tasks,
              existingOccurrences: prevOccs,
              settings: baseSettings,
              effectiveFrom: today,
            }),
          );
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
          commitWithReplays(
            {
              type: 'APPLY_MUTATION',
              payload: {
                ...nextState,
                ...makeUndoMeta(`Merge ${pack.name}`),
              },
            },
            replayActions,
          );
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
        commitAction({
          type: 'APPLY_MUTATION',
          payload: {
            ...nextState,
            ...makeUndoMeta(`Load ${pack.name}`),
          },
        });
        await saveFullState(nextState);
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
      });
    },
    [
      ensurePersistentStorage,
      enqueueMutation,
      runAsyncRebalance,
      recordRebalanceDiff,
      commitAction,
      commitWithReplays,
      makeUndoMeta,
      bumpChangeCounter,
      showToast,
    ],
  );

  const handleCompleteOnboarding = React.useCallback(
    async (result: OnboardingCompletionResult) => {
      commitAction({ type: 'SET_ONBOARDING_OPEN', open: false });
      await setOnboardingCompleted(true);
      ensurePersistentStorage();

      const cur = liveStateRef.current;
      if (!cur.settings) return;
      const nextSettings: ScheduleSettings = {
        ...cur.settings,
        weekStartsOn: result.weekStartsOn,
        dailyCapacityPoints: result.dailyCapacityPoints,
        weeklyCapacityPoints: result.weeklyCapacityPoints,
      };

      const settingsChanged =
        nextSettings.weekStartsOn !== cur.settings.weekStartsOn ||
        nextSettings.dailyCapacityPoints !== cur.settings.dailyCapacityPoints ||
        nextSettings.weeklyCapacityPoints !== cur.settings.weeklyCapacityPoints;

      const selectedPack: StarterPackId =
        result.starterPackId ??
        (result.workspaceMode === 'blank' ? 'blank' : 'classic');

      const hasActivity =
        cur.occurrences.some((o) => o.status === 'completed' || o.status === 'skipped') ||
        cur.tasks.some((t) => t.label !== `Task ${t.id}`);

      if (!hasActivity && selectedPack === 'blank') {
        await handleApplyStarterPack('blank', 'replace', nextSettings);
        callbacksRef.current.onOpenAddTask();
        return;
      }

      if (!hasActivity && selectedPack !== 'classic') {
        await handleApplyStarterPack(selectedPack, 'replace', nextSettings);
        return;
      }

      if (settingsChanged) {
        await handleUpdateSettings(nextSettings);
      }
      showToast("You're all set! Your 1-year schedule is ready.", 'success');
    },
    [
      commitAction,
      ensurePersistentStorage,
      handleApplyStarterPack,
      handleUpdateSettings,
      showToast,
    ],
  );

  return {
    ...state,
    toast,
    persistenceError,
    lastRebalanceDiff,
    hasExistingUserActivity,
    setIsOnboardingOpen,
    showToast,
    dismissPersistenceError,
    handleRetryPersist,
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
