import React from 'react';
import type { OnboardingCompletionResult } from '../components/OnboardingModal';
import { getDefaultClassColor } from '../data/seedData';
import {
  buildStarterPackContent,
  getStarterPack,
  mergeStarterPack,
  type StarterPackId,
} from '../data/starterPacks';
import {
  archiveOccurrencesBefore,
  createFullExportBundle,
  deleteTaskAndDelta,
  getLastBackupAt,
  getOnboardingCompleted,
  initializeOrLoadState,
  parseAndMigrateImportBundle,
  resetToSeedState,
  saveClassesMetadata,
  saveFullState,
  saveOccurrenceDelta,
  saveTaskAndDelta,
  setLastBackupAt,
  setOnboardingCompleted,
  updateOccurrenceRecord,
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
  computeRebalanceDiff,
  type RebalanceDiffReport,
} from '../utils/rebalanceDiff';
import {
  getStorageDurability,
  requestPersistentStorage,
  type StorageDurabilityStatus,
} from '../utils/storagePersistence';
import { notifyOtherTabs, subscribeToTabSync } from '../utils/tabSync';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning';
  hasDiff?: boolean;
}

interface ScheduleStoreState {
  loading: boolean;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  settings: ScheduleSettings | null;
  undoStack: ScheduleSnapshot[];
  lastBackupAt: string | null;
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
        storageDurability: StorageDurabilityStatus;
        openOnboarding?: boolean;
      };
    }
  | { type: 'LOAD_FAILED' }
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
  | { type: 'SET_STORAGE_DURABILITY'; status: StorageDurabilityStatus };

function storeReducer(state: ScheduleStoreState, action: StoreAction): ScheduleStoreState {
  switch (action.type) {
    case 'HYDRATE':
      return {
        ...state,
        loading: false,
        classes: action.payload.classes,
        tasks: action.payload.tasks,
        occurrences: action.payload.occurrences,
        settings: action.payload.settings,
        lastBackupAt: action.payload.lastBackupAt,
        storageDurability: action.payload.storageDurability,
        isOnboardingOpen:
          action.payload.openOnboarding !== undefined
            ? action.payload.openOnboarding
            : state.isOnboardingOpen,
      };
    case 'LOAD_FAILED':
      return { ...state, loading: false };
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
    case 'SET_STORAGE_DURABILITY':
      return { ...state, storageDurability: action.status };
  }
}

const INITIAL_STORE: ScheduleStoreState = {
  loading: true,
  classes: [],
  tasks: [],
  occurrences: [],
  settings: null,
  undoStack: [],
  lastBackupAt: null,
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
  const callbacksRef = React.useRef(callbacks);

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

  // Initial load + rolling 365-day horizon auto-extension + historical archiving
  React.useEffect(() => {
    let mounted = true;
    Promise.all([
      initializeOrLoadState(),
      getOnboardingCompleted(),
      getLastBackupAt(),
      getStorageDurability(),
    ])
      .then(async ([loaded, onboardingDone, lastBackupAt, storageDurability]) => {
        if (!mounted) return;
        const today = getTodayISO();

        // Automatically extend the horizon out to today + 365d when < 300d remain
        let finalOccurrences = loaded.occurrences;
        let finalSettings = loaded.settings;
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

        // Archive completed/skipped items older than 365 days into Dexie v2 archive table
        const archiveCutoff = addDays(today, -365);
        const archivedCount = await archiveOccurrencesBefore(archiveCutoff);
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
        dispatch({
          type: 'HYDRATE',
          payload: {
            classes: loaded.classes,
            tasks: loaded.tasks,
            occurrences: finalOccurrences,
            settings: finalSettings,
            lastBackupAt,
            storageDurability,
            openOnboarding: !onboardingDone,
          },
        });

        const anchor = maxISO(today, finalSettings.horizonStartDate);
        callbacksRef.current.onInitialPeriod(
          getWeekStart(anchor, finalSettings.weekStartsOn),
          getMonthStart(anchor),
        );
      })
      .catch((err) => {
        console.error('Failed to load schedule from IndexedDB:', err);
        if (mounted) dispatch({ type: 'LOAD_FAILED' });
      });

    return () => {
      mounted = false;
    };
  }, []);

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
      const nextStatus: OccurrenceStatus =
        occ.status === 'completed' ? 'pending' : 'completed';
      const updatedOcc: TaskOccurrence = {
        ...occ,
        status: nextStatus,
        completedAt:
          nextStatus === 'completed' ? new Date().toISOString() : undefined,
      };
      const nextOccs = state.occurrences.map((o) =>
        o.occurrenceId === occ.occurrenceId ? updatedOcc : o,
      );
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: nextOccs,
          undoLabel:
            nextStatus === 'completed'
              ? `Complete ${occ.taskId}`
              : `Reopen ${occ.taskId}`,
        },
      });
      await updateOccurrenceRecord(updatedOcc);
      notifyOtherTabs(`toggle-complete:${occ.occurrenceId}`);
      showToast(
        nextStatus === 'completed'
          ? `${occ.taskId} marked done and saved in this browser.`
          : `${occ.taskId} reopened.`,
        nextStatus === 'completed' ? 'success' : 'info',
      );
    },
    [state.settings, state.occurrences, ensurePersistentStorage, showToast],
  );

  const handleTogglePin = React.useCallback(
    async (occ: TaskOccurrence) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const updatedOcc: TaskOccurrence = { ...occ, isPinned: !occ.isPinned };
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
      notifyOtherTabs(`toggle-pin:${occ.occurrenceId}`);
    },
    [state.settings, state.occurrences, ensurePersistentStorage],
  );

  const handleUpdateOccurrenceNote = React.useCallback(
    async (occ: TaskOccurrence, note: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const cleaned = note.trim();
      const updatedOcc: TaskOccurrence = {
        ...occ,
        note: cleaned || undefined,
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
      notifyOtherTabs(`note:${occ.occurrenceId}`);
      showToast(cleaned ? 'Saved occurrence note.' : 'Cleared occurrence note.', 'success');
    },
    [state.settings, state.occurrences, ensurePersistentStorage, showToast],
  );

  const handleBulkMarkDone = React.useCallback(
    async (selected: TaskOccurrence[]) => {
      if (!state.settings || selected.length === 0) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const targetIds = new Set(selected.map((o) => o.occurrenceId));
      const nowIso = new Date().toISOString();
      const nextOccs = prevOccs.map((o) =>
        targetIds.has(o.occurrenceId)
          ? { ...o, status: 'completed' as const, completedAt: nowIso }
          : o,
      );
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          occurrences: nextOccs,
          undoLabel: `Complete ${selected.length} past-due tasks`,
        },
      });
      await saveOccurrenceDelta(prevOccs, nextOccs);
      notifyOtherTabs(`bulk-done:${selected.length}`);
      showToast(
        `Marked ${selected.length} past-due ${selected.length === 1 ? 'task' : 'tasks'} done.`,
        'success',
      );
    },
    [state.settings, state.occurrences, ensurePersistentStorage, showToast],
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
          ? { ...o, status: 'skipped' as const, skippedAt: nowIso }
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
      const withSkip = prevOccs.map((o) =>
        o.occurrenceId === occ.occurrenceId
          ? {
              ...o,
              status: 'skipped' as const,
              skippedAt: new Date().toISOString(),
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
      showToast,
    ],
  );

  const handleSaveTask = React.useCallback(
    async (updated: TaskDefinition, shouldRebalance: boolean) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const nextTasks = state.tasks.map((t) => (t.id === updated.id ? updated : t));
      const nextClasses = state.classes.some((c) => c.classCode === updated.classCode)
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
      await saveTaskAndDelta(updated, nextClasses, prevOccs, nextOccs);
      notifyOtherTabs(`edit-task:${updated.id}`);
      showToast(
        shouldRebalance
          ? `Updated ${updated.label} and adjusted the upcoming schedule.`
          : `Updated ${updated.label}.`,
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
      showToast,
    ],
  );

  const handleDeleteTask = React.useCallback(
    async (taskId: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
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
          undoLabel: `Delete ${taskId}`,
        },
      });
      await deleteTaskAndDelta(taskId, prevOccs, res.occurrences);
      notifyOtherTabs(`delete-task:${taskId}`);
      showToast(`Removed ${taskId} and rebalanced remaining tasks.`, 'info');
    },
    [state.settings, state.tasks, state.occurrences, ensurePersistentStorage, showToast],
  );

  const handleSaveClasses = React.useCallback(
    async (updatedClasses: ClassMetadata[]) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      dispatch({
        type: 'APPLY_MUTATION',
        payload: {
          classes: updatedClasses,
          undoLabel: 'Update class metadata',
        },
      });
      await saveClassesMetadata(updatedClasses);
      notifyOtherTabs('save-classes');
      showToast('Category names & colors saved.', 'success');
    },
    [state.settings, ensurePersistentStorage, showToast],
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
    showToast,
  ]);

  const handleUpdateSettings = React.useCallback(
    async (nextSettings: ScheduleSettings, currentWeekStart?: string) => {
      if (!state.settings) return;
      ensurePersistentStorage();
      const prevOccs = state.occurrences;
      const weekStartChanged = nextSettings.weekStartsOn !== state.settings.weekStartsOn;
      let nextOccs = prevOccs;
      if (weekStartChanged) {
        const effectiveFrom = maxISO(getTodayISO(), nextSettings.horizonStartDate);
        const res = await rebalanceScheduleAsync({
          tasks: state.tasks,
          existingOccurrences: prevOccs,
          settings: nextSettings,
          effectiveFrom,
        });
        nextOccs = res.occurrences;
        callbacksRef.current.onSyncPeriodForSettings(
          getWeekStart(currentWeekStart || getTodayISO(), nextSettings.weekStartsOn),
        );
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
      notifyOtherTabs('update-settings');
      showToast('Settings saved.', 'success');
    },
    [state.settings, state.tasks, state.occurrences, ensurePersistentStorage, showToast],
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
    await setLastBackupAt(bundle.exportedAt);
    dispatch({ type: 'SET_LAST_BACKUP_AT', iso: bundle.exportedAt });
    notifyOtherTabs('export-backup');
    showToast('Exported schedule JSON backup.', 'success');
  }, [state.classes, state.tasks, state.occurrences, state.settings, showToast]);

  const handleImportJson = React.useCallback(
    async (file: File) => {
      try {
        ensurePersistentStorage();
        const text = await file.text();
        const { state: parsed, fromVersion, toVersion, migrated } =
          parseAndMigrateImportBundle(JSON.parse(text));
        dispatch({
          type: 'APPLY_MUTATION',
          payload: {
            classes: parsed.classes,
            tasks: parsed.tasks,
            occurrences: parsed.occurrences,
            settings: parsed.settings,
            undoLabel: 'Import JSON backup',
          },
        });
        await saveFullState(parsed, undefined, { clearArchive: true });
        notifyOtherTabs('import-backup');
        const start = parsed.settings.horizonStartDate;
        callbacksRef.current.onSyncPeriodForSettings(
          getWeekStart(start, parsed.settings.weekStartsOn),
          getMonthStart(start),
        );
        const migrationNote = migrated
          ? ` (migrated schema v${fromVersion} → v${toVersion})`
          : '';
        showToast(
          `Imported ${parsed.tasks.length} tasks and schedule backup${migrationNote}.`,
          'success',
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Failed to import JSON backup.',
          'warning',
        );
      }
    },
    [ensurePersistentStorage, showToast],
  );

  const handleResetSeed = React.useCallback(async () => {
    const fresh = await resetToSeedState(getTodayISO());
    dispatch({ type: 'RESET_ALL', payload: fresh });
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
    handleUndo,
    handleToggleComplete,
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
    handleRebalanceFromToday,
    handleUpdateSettings,
    handleApplyStarterPack,
    handleExportJson,
    handleImportJson,
    handleResetSeed,
    handleSkipOnboarding,
    handleCompleteOnboarding,
  };
}
