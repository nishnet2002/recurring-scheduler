import {
  rebalanceSchedule,
  type RebalanceOptions,
  type RebalanceResult,
} from './scheduler';

export const WORKER_TASK_THRESHOLD = 30;

interface WorkerResponse {
  id: number;
  result?: RebalanceResult;
  error?: string;
}

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const pending = new Map<
  number,
  { resolve: (res: RebalanceResult) => void; reject: (err: Error) => void }
>();

function getOrCreateWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (sharedWorker) return sharedWorker;
  try {
    const worker = new Worker(new URL('./schedulerWorker.ts', import.meta.url), {
      type: 'module',
    });
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const { id, result, error } = event.data;
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (error || !result) {
        entry.reject(new Error(error || 'Scheduler worker failed.'));
      } else {
        entry.resolve(result);
      }
    });
    worker.addEventListener('error', (event) => {
      const err = new Error(event.message || 'Scheduler worker crashed.');
      for (const entry of pending.values()) {
        entry.reject(err);
      }
      pending.clear();
      sharedWorker = null;
    });
    sharedWorker = worker;
    return sharedWorker;
  } catch {
    return null;
  }
}

export function shouldUseWorker(tasks: RebalanceOptions['tasks']): boolean {
  let activeCount = 0;
  for (const t of tasks) {
    if (t.isActive) activeCount++;
  }
  return activeCount > WORKER_TASK_THRESHOLD;
}

/**
 * Runs rebalanceSchedule off the main thread in a Web Worker whenever active tasks
 * exceed WORKER_TASK_THRESHOLD (30), with automatic synchronous fallback.
 */
export async function rebalanceScheduleAsync(
  options: RebalanceOptions,
): Promise<RebalanceResult> {
  if (!shouldUseWorker(options.tasks)) {
    return rebalanceSchedule(options);
  }

  const worker = getOrCreateWorker();
  if (!worker) {
    return rebalanceSchedule(options);
  }

  return new Promise<RebalanceResult>((resolve) => {
    const id = nextRequestId++;
    pending.set(id, {
      resolve,
      reject: () => {
        // Fallback synchronously if worker throws
        resolve(rebalanceSchedule(options));
      },
    });
    worker.postMessage({ id, options });
  });
}
