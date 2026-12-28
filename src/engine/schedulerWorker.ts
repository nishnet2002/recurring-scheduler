import {
  rebalanceSchedule,
  type RebalanceOptions,
  type RebalanceResult,
} from './scheduler';

interface WorkerRequest {
  id: number;
  options: RebalanceOptions;
}

interface WorkerResponse {
  id: number;
  result?: RebalanceResult;
  error?: string;
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { id, options } = event.data;
  try {
    const result = rebalanceSchedule(options);
    const response: WorkerResponse = { id, result };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponse = {
      id,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
});
