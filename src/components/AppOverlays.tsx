import React from 'react';
import type { useAppNavigation } from '../hooks/useAppNavigation';
import type { useScheduleStore } from '../hooks/useScheduleStore';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import type { TaskAttention } from '../utils/taskAttention';

const AboutModal = React.lazy(() =>
  import('./AboutModal').then((m) => ({ default: m.AboutModal })),
);
const AddTaskModal = React.lazy(() =>
  import('./AddTaskModal').then((m) => ({ default: m.AddTaskModal })),
);
const KeyboardShortcutsModal = React.lazy(() =>
  import('./KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  })),
);
const MoveOccurrenceModal = React.lazy(() =>
  import('./MoveOccurrenceModal').then((m) => ({
    default: m.MoveOccurrenceModal,
  })),
);
const OnboardingModal = React.lazy(() =>
  import('./OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);
const PastDueModal = React.lazy(() =>
  import('./PastDueModal').then((m) => ({ default: m.PastDueModal })),
);
const RebalanceDiffModal = React.lazy(() =>
  import('./RebalanceDiffModal').then((m) => ({
    default: m.RebalanceDiffModal,
  })),
);
const SettingsBackupModal = React.lazy(() =>
  import('./SettingsBackupModal').then((m) => ({
    default: m.SettingsBackupModal,
  })),
);
const SharePackImportModal = React.lazy(() =>
  import('./SharePackImportModal').then((m) => ({
    default: m.SharePackImportModal,
  })),
);
const SkipConfirmModal = React.lazy(() =>
  import('./SkipConfirmModal').then((m) => ({ default: m.SkipConfirmModal })),
);
const TaskCatalogDrawer = React.lazy(() =>
  import('./TaskCatalogDrawer').then((m) => ({ default: m.TaskCatalogDrawer })),
);
const TaskDetailDrawer = React.lazy(() =>
  import('./TaskDetailDrawer').then((m) => ({ default: m.TaskDetailDrawer })),
);

const OverlayFallback: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--rs-backdrop)] p-4"
  >
    <div className="rs-panel flex items-center gap-2.5 rounded-xl px-4 py-3 text-xs font-medium text-[var(--rs-ink-secondary)]">
      <span
        aria-hidden="true"
        className="h-4 w-4 rounded-full border-2 border-[var(--rs-border-strong)] border-t-[var(--rs-accent)] motion-safe:animate-spin"
      />
      <span>Loading…</span>
    </div>
  </div>
);

interface AppOverlaysProps {
  nav: ReturnType<typeof useAppNavigation>;
  store: ReturnType<typeof useScheduleStore>;
  settings: ScheduleSettings;
  classes: ClassMetadata[];
  tasks: TaskDefinition[];
  occurrences: TaskOccurrence[];
  overdueOccurrences: TaskOccurrence[];
  atRiskTasks: Array<{ task: TaskDefinition; attention: TaskAttention }>;
  taskAttentionMap: Map<string, TaskAttention>;
  todayIso: string;
  selectedWeekStart: string;
  undoCount: number;
  isShortcutsOpen: boolean;
  onCloseShortcuts: () => void;
  isRebalanceDiffOpen: boolean;
  onCloseRebalanceDiff: () => void;
}

export const AppOverlays: React.FC<AppOverlaysProps> = ({
  nav,
  store,
  settings,
  classes,
  tasks,
  occurrences,
  overdueOccurrences,
  atRiskTasks,
  taskAttentionMap,
  todayIso,
  selectedWeekStart,
  undoCount,
  isShortcutsOpen,
  onCloseShortcuts,
  isRebalanceDiffOpen,
  onCloseRebalanceDiff,
}) => (
  <>
    {nav.catalogOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <TaskCatalogDrawer
          isOpen={nav.catalogOpen}
          onClose={nav.closeCatalog}
          tasks={tasks}
          classes={classes}
          onSaveClasses={store.handleSaveClasses}
          onCreateCategory={store.handleCreateCategory}
          onDeleteCategory={store.handleDeleteCategory}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.activeTask && (
      <React.Suspense fallback={<OverlayFallback />}>
        <TaskDetailDrawer
          task={nav.activeTask}
          focusedOccurrence={nav.activeTaskOccurrence}
          tasks={tasks}
          classes={classes}
          classMeta={classes.find((c) => c.classCode === nav.activeTask?.classCode)}
          occurrences={occurrences}
          todayIso={todayIso}
          attention={taskAttentionMap.get(nav.activeTask.id)}
          onClose={nav.closeTaskDetail}
          onToggleComplete={store.handleToggleComplete}
          onToggleChecklistItem={store.handleToggleChecklistItem}
          onOpenMoveModal={(occ) => nav.openMoveModal(occ)}
          onRequestSkip={nav.openSkipModal}
          onTogglePin={store.handleTogglePin}
          onUpdateOccurrenceNote={store.handleUpdateOccurrenceNote}
          onSaveTask={store.handleSaveTask}
          onDeleteTask={store.handleDeleteTask}
          onCreateCategory={store.handleCreateCategory}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.addOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <AddTaskModal
          isOpen={nav.addOpen}
          onClose={nav.closeAddTask}
          existingTasks={tasks}
          classes={classes}
          horizonStartDate={settings.horizonStartDate}
          onAddTask={store.handleAddTask}
          onCreateCategory={store.handleCreateCategory}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.activeMoveTarget && (
      <React.Suspense fallback={<OverlayFallback />}>
        <MoveOccurrenceModal
          occurrence={nav.activeMoveTarget.occ}
          initialTargetDate={nav.activeMoveTarget.targetDate ?? null}
          onClose={nav.closeMoveModal}
          tasks={tasks}
          allOccurrences={occurrences}
          settings={settings}
          todayIso={todayIso}
          onConfirmMove={store.handleConfirmMove}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.activeSkipTarget && nav.skipTaskDef && (
      <React.Suspense fallback={<OverlayFallback />}>
        <SkipConfirmModal
          occurrence={nav.activeSkipTarget}
          task={nav.skipTaskDef}
          onClose={nav.closeSkipModal}
          onConfirmSkip={store.handleConfirmSkip}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.settingsOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <SettingsBackupModal
          isOpen={nav.settingsOpen}
          onClose={nav.closeSettings}
          settings={settings}
          onUpdateSettings={(next) =>
            store.handleUpdateSettings(next, selectedWeekStart)
          }
          onApplyStarterPack={(packId, mode) =>
            void store.handleApplyStarterPack(packId, mode)
          }
          onExportJson={store.handleExportJson}
          onImportJson={store.handleImportJson}
          onResetSeed={store.handleResetSeed}
          onOpenAbout={nav.openAbout}
          lastBackupAt={store.lastBackupAt}
          storageDurability={store.storageDurability}
          classes={classes}
          tasks={tasks}
          occurrences={occurrences}
          todayIso={todayIso}
          overdueCount={overdueOccurrences.length}
          changesSinceBackup={store.changesSinceBackup}
          autoBackupFileName={store.autoBackupFileName}
          autoBackupStatus={store.autoBackupStatus}
          onImportState={(incoming, mode, sourceLabel) =>
            void store.handleImportState(incoming, mode, sourceLabel)
          }
          onMarkBackupCompleted={(iso) => void store.markBackupCompleted(iso)}
          onLinkAutoBackupFile={() => void store.handleLinkAutoBackupFile()}
          onReconnectAutoBackupFile={() => void store.handleReconnectAutoBackupFile()}
          onUnlinkAutoBackupFile={() => void store.handleUnlinkAutoBackupFile()}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.incomingPack && (
      <React.Suspense fallback={<OverlayFallback />}>
        <SharePackImportModal
          pack={nav.incomingPack}
          onClose={nav.closeImportPack}
          onApply={(pack, mode) => {
            void store.handleApplyRoutinePack(pack, mode);
            nav.closeImportPack();
          }}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.aboutOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <AboutModal
          isOpen={nav.aboutOpen}
          onClose={nav.closeAbout}
          onReplayTour={() => store.setIsOnboardingOpen(true)}
          onOpenSettings={nav.openSettings}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {store.isOnboardingOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <OnboardingModal
          isOpen={store.isOnboardingOpen}
          settings={settings}
          hasExistingUserActivity={store.hasExistingUserActivity}
          onSkip={store.handleSkipOnboarding}
          onComplete={store.handleCompleteOnboarding}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {isShortcutsOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <KeyboardShortcutsModal
          isOpen={isShortcutsOpen}
          onClose={onCloseShortcuts}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {isRebalanceDiffOpen && store.lastRebalanceDiff && (
      <React.Suspense fallback={<OverlayFallback />}>
        <RebalanceDiffModal
          isOpen={isRebalanceDiffOpen}
          report={store.lastRebalanceDiff}
          classes={classes}
          canUndo={undoCount > 0}
          onUndo={store.handleUndo}
          onClose={onCloseRebalanceDiff}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}

    {nav.pastDueOpen && (
      <React.Suspense fallback={<OverlayFallback />}>
        <PastDueModal
          isOpen={nav.pastDueOpen}
          onClose={nav.closePastDue}
          overdueOccurrences={overdueOccurrences}
          atRiskTasks={atRiskTasks}
          tasks={tasks}
          classes={classes}
          todayIso={todayIso}
          onMarkDone={store.handleToggleComplete}
          onBulkMarkDone={store.handleBulkMarkDone}
          onBulkSkipAll={store.handleBulkSkipAll}
          onMoveToDate={(occ, suggestedDate) => nav.openMoveModal(occ, suggestedDate)}
          onRequestSkip={nav.openSkipModal}
          asPage={nav.isMobile}
        />
      </React.Suspense>
    )}
  </>
);
