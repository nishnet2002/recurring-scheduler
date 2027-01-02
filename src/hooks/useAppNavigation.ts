import React from 'react';
import type { TaskDefinition, TaskOccurrence } from '../types/schedule';
import {
  type AppRoute,
  parseRouteHash,
  serializeRouteHash,
} from '../utils/mobileRoute';
import {
  decodeSharePackFromString,
  type SanitizedRoutinePack,
} from '../utils/sharePack';
import { runDirectionalViewTransition } from '../utils/viewTransitions';
import { useIsMobile } from './useIsMobile';

interface UseAppNavigationArgs {
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  isOnboardingOpen: boolean;
  onImportPackError?: (message: string) => void;
}

export function useAppNavigation({
  tasks,
  occurrences,
  isOnboardingOpen,
  onImportPackError,
}: UseAppNavigationArgs) {
  const isMobile = useIsMobile();
  const [mobileRoute, setMobileRoute] = React.useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseRouteHash(window.location.hash) : { kind: 'home' },
  );
  const [incomingPack, setIncomingPack] = React.useState<SanitizedRoutinePack | null>(
    null,
  );
  const savedHomeScrollYRef = React.useRef(0);
  const isOnboardingOpenRef = React.useRef(isOnboardingOpen);
  const onImportPackErrorRef = React.useRef(onImportPackError);
  const pendingBackTransitionRef = React.useRef(false);
  const pendingBackTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    isOnboardingOpenRef.current = isOnboardingOpen;
  }, [isOnboardingOpen]);

  React.useEffect(() => {
    onImportPackErrorRef.current = onImportPackError;
  }, [onImportPackError]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const readPackFromHash = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#/import-pack')) return;
      const queryIdx = hash.indexOf('?');
      if (queryIdx === -1) return;
      const params = new URLSearchParams(hash.slice(queryIdx + 1));
      const encoded = params.get('pack');
      if (!encoded) return;
      try {
        const decoded = decodeSharePackFromString(encoded);
        setIncomingPack(decoded);
      } catch {
        onImportPackErrorRef.current?.('Could not read the shared routine pack link.');
        window.history.replaceState(window.history.state, '', '#/');
      }
    };
    readPackFromHash();
    window.addEventListener('hashchange', readPackFromHash);
    return () => window.removeEventListener('hashchange', readPackFromHash);
  }, []);

  const openImportPack = React.useCallback((pack: SanitizedRoutinePack) => {
    setIncomingPack(pack);
  }, []);

  const closeImportPack = React.useCallback(() => {
    setIncomingPack(null);
    if (
      typeof window !== 'undefined' &&
      window.location.hash.startsWith('#/import-pack')
    ) {
      window.history.replaceState(window.history.state, '', '#/');
    }
  }, []);

  const [isCatalogOpen, setIsCatalogOpen] = React.useState(false);
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);
  const [isAboutOpen, setIsAboutOpen] = React.useState(false);
  const [isPastDueOpen, setIsPastDueOpen] = React.useState(false);
  const [moveTarget, setMoveTarget] = React.useState<{
    occ: TaskOccurrence;
    targetDate?: string;
  } | null>(null);
  const [skipTarget, setSkipTarget] = React.useState<TaskOccurrence | null>(null);
  const [selectedTask, setSelectedTask] = React.useState<{
    taskId: string;
    occurrenceId?: string;
  } | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state?.rsApp) {
      window.history.replaceState(
        {
          rsApp: true,
          rsDepth: parseRouteHash(window.location.hash).kind === 'home' ? 0 : 1,
        },
        '',
        window.location.href,
      );
    }
    const handlePopState = () => {
      const wantsTransition = pendingBackTransitionRef.current;
      pendingBackTransitionRef.current = false;
      if (pendingBackTimerRef.current !== null) {
        window.clearTimeout(pendingBackTimerRef.current);
        pendingBackTimerRef.current = null;
      }
      const next = parseRouteHash(window.location.hash);
      if (wantsTransition) {
        runDirectionalViewTransition(
          'drill-out',
          () => {
            setMobileRoute(next);
          },
          () => {
            if (next.kind === 'home' && !isOnboardingOpenRef.current) {
              window.scrollTo({ top: savedHomeScrollYRef.current, behavior: 'auto' });
            }
          },
        );
      } else {
        setMobileRoute(next);
        if (next.kind === 'home' && !isOnboardingOpenRef.current) {
          const y = savedHomeScrollYRef.current;
          window.requestAnimationFrame(() => {
            if (!isOnboardingOpenRef.current) {
              window.scrollTo({ top: y, behavior: 'auto' });
            }
          });
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pendingBackTimerRef.current !== null) {
        window.clearTimeout(pendingBackTimerRef.current);
        pendingBackTimerRef.current = null;
      }
    };
  }, []);

  const pushMobileRoute = React.useCallback((next: AppRoute) => {
    if (typeof window === 'undefined') return;
    const current = parseRouteHash(window.location.hash);
    if (current.kind === 'home') {
      savedHomeScrollYRef.current = window.scrollY;
    }
    const currentDepth =
      typeof window.history.state?.rsDepth === 'number'
        ? window.history.state.rsDepth
        : 0;
    const hash = serializeRouteHash(next);
    window.history.pushState(
      { rsApp: true, rsDepth: currentDepth + 1 },
      '',
      hash,
    );
    runDirectionalViewTransition(
      'drill-in',
      () => {
        setMobileRoute(next);
      },
      () => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      },
    );
  }, []);

  const goMobileBack = React.useCallback(() => {
    if (typeof window === 'undefined') return;
    const state = window.history.state;
    if (state?.rsApp && typeof state.rsDepth === 'number' && state.rsDepth > 0) {
      pendingBackTransitionRef.current = true;
      if (pendingBackTimerRef.current !== null) {
        window.clearTimeout(pendingBackTimerRef.current);
      }
      pendingBackTimerRef.current = window.setTimeout(() => {
        pendingBackTransitionRef.current = false;
        pendingBackTimerRef.current = null;
      }, 300);
      window.history.back();
      return;
    }
    window.history.replaceState({ rsApp: true, rsDepth: 0 }, '', '#/');
    runDirectionalViewTransition(
      'drill-out',
      () => {
        setMobileRoute({ kind: 'home' });
      },
      () => {
        window.scrollTo({ top: savedHomeScrollYRef.current, behavior: 'auto' });
      },
    );
  }, []);

  const openCatalog = React.useCallback(() => {
    if (isMobile) {
      pushMobileRoute({ kind: 'catalog' });
    } else {
      setIsCatalogOpen(true);
    }
  }, [isMobile, pushMobileRoute]);

  const openAddTask = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'add' });
    else setIsAddOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openSettings = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'settings' });
    else setIsSettingsOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openAbout = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'about' });
    else setIsAboutOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openPastDue = React.useCallback(() => {
    if (isMobile) pushMobileRoute({ kind: 'catch-up' });
    else setIsPastDueOpen(true);
  }, [isMobile, pushMobileRoute]);

  const openTaskDetail = React.useCallback(
    (taskId: string, occurrenceId?: string) => {
      if (isMobile) pushMobileRoute({ kind: 'task', taskId, occurrenceId });
      else setSelectedTask({ taskId, occurrenceId });
    },
    [isMobile, pushMobileRoute],
  );

  const openMoveModal = React.useCallback(
    (occ: TaskOccurrence, targetDate?: string) => {
      if (isMobile) {
        pushMobileRoute({
          kind: 'move',
          occurrenceId: occ.occurrenceId,
          targetDate,
        });
      } else {
        setMoveTarget({ occ, targetDate });
      }
    },
    [isMobile, pushMobileRoute],
  );

  const openSkipModal = React.useCallback(
    (occ: TaskOccurrence) => {
      if (isMobile) {
        pushMobileRoute({ kind: 'skip', occurrenceId: occ.occurrenceId });
      } else {
        setSkipTarget(occ);
      }
    },
    [isMobile, pushMobileRoute],
  );

  const closeCatalog = React.useCallback(() => {
    if (isMobile) {
      goMobileBack();
    } else {
      setIsCatalogOpen(false);
    }
  }, [isMobile, goMobileBack]);

  const closeTaskDetail = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setSelectedTask(null);
  }, [isMobile, goMobileBack]);

  const closeAddTask = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setIsAddOpen(false);
  }, [isMobile, goMobileBack]);

  const closeMoveModal = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setMoveTarget(null);
  }, [isMobile, goMobileBack]);

  const closeSkipModal = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setSkipTarget(null);
  }, [isMobile, goMobileBack]);

  const closeSettings = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setIsSettingsOpen(false);
  }, [isMobile, goMobileBack]);

  const closeAbout = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setIsAboutOpen(false);
  }, [isMobile, goMobileBack]);

  const closePastDue = React.useCallback(() => {
    if (isMobile) goMobileBack();
    else setIsPastDueOpen(false);
  }, [isMobile, goMobileBack]);

  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const isMobilePageOpen = isMobile && mobileRoute.kind !== 'home';
  const hideForMobileOnboarding = isMobile && isOnboardingOpen;

  const activeTaskId = hideForMobileOnboarding
    ? null
    : isMobile
      ? mobileRoute.kind === 'task'
        ? mobileRoute.taskId
        : null
      : selectedTask?.taskId ?? null;
  const activeTaskOccurrenceId = hideForMobileOnboarding
    ? undefined
    : isMobile
      ? mobileRoute.kind === 'task'
        ? mobileRoute.occurrenceId
        : undefined
      : selectedTask?.occurrenceId;
  const activeTask = activeTaskId ? taskMap.get(activeTaskId) ?? null : null;
  const activeTaskOccurrence =
    activeTask && activeTaskOccurrenceId
      ? occurrences.find(
          (o) =>
            o.occurrenceId === activeTaskOccurrenceId && o.taskId === activeTask.id,
        ) ?? null
      : null;

  const activeMoveTarget = hideForMobileOnboarding
    ? null
    : isMobile
      ? mobileRoute.kind === 'move'
        ? (() => {
            const occ = occurrences.find(
              (o) => o.occurrenceId === mobileRoute.occurrenceId,
            );
            return occ ? { occ, targetDate: mobileRoute.targetDate } : null;
          })()
        : null
      : moveTarget;

  const activeSkipTarget = hideForMobileOnboarding
    ? null
    : isMobile
      ? mobileRoute.kind === 'skip'
        ? occurrences.find((o) => o.occurrenceId === mobileRoute.occurrenceId) ?? null
        : null
      : skipTarget;

  const skipTaskDef = activeSkipTarget
    ? taskMap.get(activeSkipTarget.taskId) ?? null
    : null;

  const catalogOpen =
    !hideForMobileOnboarding &&
    (isMobile ? mobileRoute.kind === 'catalog' : isCatalogOpen);
  const addOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'add' : isAddOpen);
  const settingsOpen =
    !hideForMobileOnboarding &&
    (isMobile ? mobileRoute.kind === 'settings' : isSettingsOpen);
  const aboutOpen =
    !hideForMobileOnboarding && (isMobile ? mobileRoute.kind === 'about' : isAboutOpen);
  const pastDueOpen =
    !hideForMobileOnboarding &&
    (isMobile ? mobileRoute.kind === 'catch-up' : isPastDueOpen);

  const hasResolvedMobilePage =
    !isMobile ||
    mobileRoute.kind === 'home' ||
    mobileRoute.kind === 'catalog' ||
    mobileRoute.kind === 'add' ||
    mobileRoute.kind === 'settings' ||
    mobileRoute.kind === 'about' ||
    mobileRoute.kind === 'catch-up' ||
    (mobileRoute.kind === 'task' && Boolean(activeTask)) ||
    (mobileRoute.kind === 'move' && Boolean(activeMoveTarget)) ||
    (mobileRoute.kind === 'skip' && Boolean(activeSkipTarget && skipTaskDef));

  const showHomeShell =
    (!isMobilePageOpen || !hasResolvedMobilePage) && !hideForMobileOnboarding;

  return {
    isMobile,
    showHomeShell,
    incomingPack,
    catalogOpen,
    addOpen,
    settingsOpen,
    aboutOpen,
    pastDueOpen,
    activeTask,
    activeTaskOccurrence,
    activeMoveTarget,
    activeSkipTarget,
    skipTaskDef,
    openCatalog,
    openAddTask,
    openSettings,
    openAbout,
    openPastDue,
    openTaskDetail,
    openMoveModal,
    openSkipModal,
    closeCatalog,
    closeTaskDetail,
    closeAddTask,
    closeMoveModal,
    closeSkipModal,
    closeSettings,
    closeAbout,
    closePastDue,
    openImportPack,
    closeImportPack,
  };
}
