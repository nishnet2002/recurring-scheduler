import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  createSeedClasses,
  createSeedSettings,
  createSeedTasks,
} from '../../data/seedData';
import {
  RecurringSchedulerDB,
  applyChecklistItemToggle,
  applyOccurrenceWriteBatch,
  initializeOrLoadState,
  patchOccurrenceRecord,
  toggleOccurrenceChecklistItem,
} from '../../db/database';
import type { TaskOccurrence } from '../../types/schedule';
import {
  INITIAL_STORE,
  storeReducer,
  type ScheduleStoreState,
  type StoreAction,
} from '../useScheduleStore';

function createHydratedState(occurrences: TaskOccurrence[]): ScheduleStoreState {
  const start = '2026-12-28';
  return storeReducer(INITIAL_STORE, {
    type: 'HYDRATE',
    payload: {
      classes: createSeedClasses(),
      tasks: createSeedTasks(start),
      occurrences,
      settings: createSeedSettings(start),
      lastBackupAt: null,
      storageDurability: 'best-effort',
    },
  });
}

describe('Store and IndexedDB concurrency (rapid checklist & occurrence mutations)', () => {
  it('applies rapid back-to-back TOGGLE_CHECKLIST_ITEM dispatches without losing updates within or across tasks', () => {
    const occA: TaskOccurrence = {
      occurrenceId: 'occ-a',
      taskId: '1A1',
      scheduledDate: '2026-12-29',
      originalDate: '2026-12-29',
      status: 'pending',
      isPinned: false,
    };
    const occB: TaskOccurrence = {
      occurrenceId: 'occ-b',
      taskId: '2A',
      scheduledDate: '2026-12-29',
      originalDate: '2026-12-29',
      status: 'pending',
      isPinned: false,
    };

    const actions: StoreAction[] = [
      {
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: 'occ-a',
        itemId: 'step-1',
        updatedAt: '2026-12-29T10:00:00.001Z',
      },
      {
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: 'occ-a',
        itemId: 'step-2',
        updatedAt: '2026-12-29T10:00:00.002Z',
      },
      {
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: 'occ-b',
        itemId: 'other-1',
        updatedAt: '2026-12-29T10:00:00.003Z',
      },
      {
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: 'occ-a',
        itemId: 'step-3',
        updatedAt: '2026-12-29T10:00:00.004Z',
      },
      {
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: 'occ-a',
        itemId: 'step-2',
        updatedAt: '2026-12-29T10:00:00.005Z',
      },
    ];

    const finalState = actions.reduce(storeReducer, createHydratedState([occA, occB]));

    expect(
      finalState.occurrences.find((o) => o.occurrenceId === 'occ-a')?.completedChecklistIds,
    ).toEqual(['step-1', 'step-3']);
    expect(
      finalState.occurrences.find((o) => o.occurrenceId === 'occ-b')?.completedChecklistIds,
    ).toEqual(['other-1']);
  });

  it('preserves checklist progress when PATCH_OCCURRENCE updates status, pin, note, or scheduledDate', () => {
    const occ: TaskOccurrence = {
      occurrenceId: 'occ-1',
      taskId: '1A1',
      scheduledDate: '2026-12-29',
      originalDate: '2026-12-29',
      status: 'pending',
      isPinned: false,
    };

    const actions: StoreAction[] = [
      {
        type: 'TOGGLE_CHECKLIST_ITEM',
        occurrenceId: 'occ-1',
        itemId: 'step-1',
        updatedAt: '2026-12-29T10:00:00.001Z',
      },
      {
        type: 'PATCH_OCCURRENCE',
        occurrenceId: 'occ-1',
        patch: {
          status: 'completed',
          completedAt: '2026-12-29T10:00:00.002Z',
          updatedAt: '2026-12-29T10:00:00.002Z',
        },
        undoLabel: 'Complete 1A1',
        undoId: 'u-1',
        undoTimestamp: '2026-12-29T10:00:00.002Z',
      },
      {
        type: 'PATCH_OCCURRENCE',
        occurrenceId: 'occ-1',
        patch: {
          isPinned: true,
          updatedAt: '2026-12-29T10:00:00.003Z',
        },
        undoLabel: 'Pin 1A1',
        undoId: 'u-2',
        undoTimestamp: '2026-12-29T10:00:00.003Z',
      },
      {
        type: 'PATCH_OCCURRENCE',
        occurrenceId: 'occ-1',
        patch: {
          note: 'Checked all steps',
          updatedAt: '2026-12-29T10:00:00.004Z',
        },
        undoLabel: 'Add note on 1A1',
        undoId: 'u-3',
        undoTimestamp: '2026-12-29T10:00:00.004Z',
      },
    ];

    const finalState = actions.reduce(storeReducer, createHydratedState([occ]));
    const updated = finalState.occurrences[0];

    expect(updated.completedChecklistIds).toEqual(['step-1']);
    expect(updated.status).toBe('completed');
    expect(updated.isPinned).toBe(true);
    expect(updated.note).toBe('Checked all steps');
    expect(finalState.undoStack.map((u) => u.label)).toEqual([
      'Add note on 1A1',
      'Pin 1A1',
      'Complete 1A1',
    ]);
  });

  it('keeps storeReducer pure under StrictMode double-invocation and never mutates input arrays', () => {
    const initialIds = ['step-1'];
    const occ: TaskOccurrence = {
      occurrenceId: 'occ-pure',
      taskId: '1A1',
      scheduledDate: '2026-12-29',
      originalDate: '2026-12-29',
      status: 'pending',
      isPinned: false,
      completedChecklistIds: initialIds,
    };
    const state = createHydratedState([occ]);
    const action: StoreAction = {
      type: 'TOGGLE_CHECKLIST_ITEM',
      occurrenceId: 'occ-pure',
      itemId: 'step-2',
      updatedAt: '2026-12-29T10:00:00.000Z',
    };

    const run1 = storeReducer(state, action);
    const run2 = storeReducer(state, action);

    expect(run1).toEqual(run2);
    expect(run1.scheduleOccurrences).toBe(state.scheduleOccurrences);
    expect(initialIds).toEqual(['step-1']);
    expect(
      applyChecklistItemToggle(occ, 'step-1', '2026-12-29T10:00:00.000Z')
        .completedChecklistIds,
    ).toBeUndefined();

    const patched = storeReducer(run1, {
      type: 'PATCH_OCCURRENCE',
      occurrenceId: 'occ-pure',
      patch: {
        status: 'completed',
        completedAt: '2026-12-29T10:00:01.000Z',
        updatedAt: '2026-12-29T10:00:01.000Z',
      },
    });
    expect(patched.scheduleOccurrences).toBe(patched.occurrences);
    expect(patched.scheduleOccurrences).not.toBe(state.scheduleOccurrences);
  });

  it('persists rapid concurrent checklist toggles atomically in IndexedDB without losing checks', async () => {
    const testDb = new RecurringSchedulerDB(`test_checklist_race_${Date.now()}_${Math.random()}`);
    const initial = await initializeOrLoadState(testDb);
    const occId = initial.occurrences[0].occurrenceId;

    // Fire 6 rapid concurrent checklist toggles for the same occurrence
    await Promise.all([
      toggleOccurrenceChecklistItem(occId, 'step-1', '2026-12-29T10:00:00.001Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-2', '2026-12-29T10:00:00.002Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-3', '2026-12-29T10:00:00.003Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-4', '2026-12-29T10:00:00.004Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-5', '2026-12-29T10:00:00.005Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-6', '2026-12-29T10:00:00.006Z', testDb),
    ]);

    const stored = await testDb.occurrences.get(occId);
    expect(stored?.completedChecklistIds?.slice().sort()).toEqual([
      'step-1',
      'step-2',
      'step-3',
      'step-4',
      'step-5',
      'step-6',
    ]);

    // Rapidly uncheck two steps and check one new step concurrently
    await Promise.all([
      toggleOccurrenceChecklistItem(occId, 'step-2', '2026-12-29T10:00:01.001Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-5', '2026-12-29T10:00:01.002Z', testDb),
      toggleOccurrenceChecklistItem(occId, 'step-7', '2026-12-29T10:00:01.003Z', testDb),
    ]);

    const afterSecondBurst = await testDb.occurrences.get(occId);
    expect(afterSecondBurst?.completedChecklistIds?.slice().sort()).toEqual([
      'step-1',
      'step-3',
      'step-4',
      'step-6',
      'step-7',
    ]);

    await testDb.delete();
  });

  it('preserves checklist state across concurrent patchOccurrenceRecord writes and never resurrects deleted rows', async () => {
    const testDb = new RecurringSchedulerDB(`test_patch_race_${Date.now()}_${Math.random()}`);
    const initial = await initializeOrLoadState(testDb);
    const occId = initial.occurrences[0].occurrenceId;

    await Promise.all([
      toggleOccurrenceChecklistItem(occId, 'step-a', '2026-12-29T11:00:00.001Z', testDb),
      patchOccurrenceRecord(
        occId,
        {
          status: 'completed',
          completedAt: '2026-12-29T11:00:00.002Z',
          updatedAt: '2026-12-29T11:00:00.002Z',
        },
        testDb,
      ),
      patchOccurrenceRecord(
        occId,
        {
          isPinned: true,
          updatedAt: '2026-12-29T11:00:00.003Z',
        },
        testDb,
      ),
      patchOccurrenceRecord(
        occId,
        {
          note: 'Finished swiftly',
          updatedAt: '2026-12-29T11:00:00.004Z',
        },
        testDb,
      ),
      toggleOccurrenceChecklistItem(occId, 'step-b', '2026-12-29T11:00:00.005Z', testDb),
    ]);

    const stored = await testDb.occurrences.get(occId);
    expect(stored?.completedChecklistIds?.slice().sort()).toEqual(['step-a', 'step-b']);
    expect(stored?.status).toBe('completed');
    expect(stored?.isPinned).toBe(true);
    expect(stored?.note).toBe('Finished swiftly');

    // Deleting the occurrence should prevent stale toggles/patches from resurrecting it
    await testDb.occurrences.delete(occId);
    const toggleRes = await toggleOccurrenceChecklistItem(
      occId,
      'step-c',
      '2026-12-29T11:00:01.000Z',
      testDb,
    );
    const patchRes = await patchOccurrenceRecord(
      occId,
      { isPinned: false, updatedAt: '2026-12-29T11:00:01.001Z' },
      testDb,
    );
    expect(toggleRes.occurrence).toBeNull();
    expect(patchRes).toBeNull();
    expect(await testDb.occurrences.get(occId)).toBeUndefined();

    await testDb.delete();
  });

  it('increments changesSinceBackup atomically inside toggleOccurrenceChecklistItem transactions', async () => {
    const testDb = new RecurringSchedulerDB(`test_checklist_counter_${Date.now()}_${Math.random()}`);
    const initial = await initializeOrLoadState(testDb);
    const occId = initial.occurrences[0].occurrenceId;

    await Promise.all([
      toggleOccurrenceChecklistItem(occId, 's1', '2026-12-29T12:00:00.001Z', testDb, {
        incrementChanges: true,
      }),
      toggleOccurrenceChecklistItem(occId, 's2', '2026-12-29T12:00:00.002Z', testDb, {
        incrementChanges: true,
      }),
      toggleOccurrenceChecklistItem(occId, 's3', '2026-12-29T12:00:00.003Z', testDb, {
        incrementChanges: true,
      }),
    ]);

    const stored = await testDb.occurrences.get(occId);
    const counter = await testDb.meta.get('changesSinceBackup');
    expect(stored?.completedChecklistIds?.slice().sort()).toEqual(['s1', 's2', 's3']);
    expect(counter?.value).toBe(3);

    await testDb.delete();
  });

  it('applies mixed checklist toggles and field patches across occurrences in one atomic batch without resurrecting deleted rows', async () => {
    const testDb = new RecurringSchedulerDB(`test_write_batch_${Date.now()}_${Math.random()}`);
    const initial = await initializeOrLoadState(testDb);
    const occAId = initial.occurrences[0].occurrenceId;
    const occBId = initial.occurrences[1].occurrenceId;
    const deletedId = initial.occurrences[2].occurrenceId;
    await testDb.occurrences.delete(deletedId);

    const res = await applyOccurrenceWriteBatch(
      [
        {
          kind: 'toggle-checklist',
          occurrenceId: occAId,
          itemId: 's1',
          updatedAt: '2026-12-29T13:00:00.001Z',
        },
        {
          kind: 'toggle-checklist',
          occurrenceId: occAId,
          itemId: 's2',
          updatedAt: '2026-12-29T13:00:00.002Z',
        },
        {
          kind: 'toggle-checklist',
          occurrenceId: occAId,
          itemId: 's1',
          updatedAt: '2026-12-29T13:00:00.003Z',
        },
        {
          kind: 'patch',
          occurrenceId: occAId,
          patch: {
            status: 'completed',
            completedAt: '2026-12-29T13:00:00.004Z',
            updatedAt: '2026-12-29T13:00:00.004Z',
          },
        },
        {
          kind: 'patch',
          occurrenceId: occBId,
          patch: {
            isPinned: true,
            note: 'Batched note',
            updatedAt: '2026-12-29T13:00:00.005Z',
          },
        },
        {
          kind: 'toggle-checklist',
          occurrenceId: deletedId,
          itemId: 'ghost',
          updatedAt: '2026-12-29T13:00:00.006Z',
        },
      ],
      testDb,
      { incrementChanges: true },
    );

    expect(res.appliedCount).toBe(5);
    expect(res.changesSinceBackup).toBe(5);

    const storedA = await testDb.occurrences.get(occAId);
    const storedB = await testDb.occurrences.get(occBId);
    const storedDeleted = await testDb.occurrences.get(deletedId);
    const counter = await testDb.meta.get('changesSinceBackup');

    expect(storedA?.completedChecklistIds).toEqual(['s2']);
    expect(storedA?.status).toBe('completed');
    expect(storedB?.isPinned).toBe(true);
    expect(storedB?.note).toBe('Batched note');
    expect(storedDeleted).toBeUndefined();
    expect(counter?.value).toBe(5);

    await testDb.delete();
  });
});
