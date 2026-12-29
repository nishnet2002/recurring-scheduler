/**
 * Two-lane FIFO persistence queue with bounded coalescing for bursty write events.
 *
 * - Coalesced lane (`enqueueCoalesced`): buffers rapid single-record mutations
 *   within a leading-edge bounded window (`windowMs`) and flushes them together
 *   in one atomic batch transaction.
 * - Immediate lane (`enqueueImmediate`): drains any buffered coalesced writes
 *   first (preserving strict FIFO order), then executes immediately.
 * - Lifecycle flush (`flush`): starts immediately and synchronously when the
 *   queue is idle so `visibilitychange` / `beforeunload` / capture-phase
 *   `pagehide` hooks open IndexedDB transactions before `db.close()`.
 */
export interface WriteCoalescer<TOp> {
  enqueueCoalesced: (op: TOp, reason: string) => Promise<void>;
  enqueueImmediate: <T>(task: () => Promise<T>) => Promise<T>;
  flush: () => Promise<void>;
  hasPending: () => boolean;
  dispose: () => void;
}

export function createWriteCoalescer<TOp>(options: {
  flushBatch: (ops: TOp[], reasons: string[]) => Promise<void>;
  windowMs?: number;
  onBackgroundError?: (err: unknown) => void;
}): WriteCoalescer<TOp> {
  const windowMs = options.windowMs ?? 120;
  let queueTail: Promise<void> = Promise.resolve();
  let inFlightCount = 0;
  let pendingOps: TOp[] = [];
  let pendingReasons: string[] = [];
  let pendingWaiters: Array<{
    resolve: () => void;
    reject: (err: unknown) => void;
  }> = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleOnQueue = <T,>(
    fn: () => Promise<T>,
    startSynchronouslyIfIdle: boolean,
  ): Promise<T> => {
    const isIdle = inFlightCount === 0;
    inFlightCount += 1;

    const run = async (): Promise<T> => {
      try {
        return await fn();
      } finally {
        inFlightCount -= 1;
      }
    };

    const resultPromise =
      startSynchronouslyIfIdle && isIdle ? run() : queueTail.then(run, run);

    queueTail = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  };

  const flush = (): Promise<void> => {
    if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (pendingOps.length === 0) {
      return queueTail;
    }

    const batchOps = pendingOps;
    const batchReasons = pendingReasons;
    const batchWaiters = pendingWaiters;
    pendingOps = [];
    pendingReasons = [];
    pendingWaiters = [];

    return scheduleOnQueue(async () => {
      try {
        await options.flushBatch(batchOps, batchReasons);
        for (const waiter of batchWaiters) waiter.resolve();
      } catch (err) {
        for (const waiter of batchWaiters) waiter.reject(err);
        throw err;
      }
    }, true);
  };

  const enqueueCoalesced = (op: TOp, reason: string): Promise<void> => {
    pendingOps.push(op);
    pendingReasons.push(reason);
    const waiterPromise = new Promise<void>((resolve, reject) => {
      pendingWaiters.push({ resolve, reject });
    });
    // Leading-edge bounded window: the first write opens the window and
    // subsequent writes within windowMs join the same batch without starving.
    if (flushTimer === null) {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        void flush().catch((err) => {
          options.onBackgroundError?.(err);
        });
      }, windowMs);
    }
    return waiterPromise;
  };

  const enqueueImmediate = <T,>(task: () => Promise<T>): Promise<T> => {
    if (pendingOps.length > 0) {
      void flush().catch(() => {});
    }
    return scheduleOnQueue(task, false);
  };

  const hasPending = (): boolean => pendingOps.length > 0 || inFlightCount > 0;

  const dispose = (): void => {
    if (pendingOps.length > 0) {
      void flush().catch((err) => {
        options.onBackgroundError?.(err);
      });
    } else if (flushTimer !== null) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  };

  return {
    enqueueCoalesced,
    enqueueImmediate,
    flush,
    hasPending,
    dispose,
  };
}
