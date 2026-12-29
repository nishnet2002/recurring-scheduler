import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWriteCoalescer } from '../writeCoalescer';

describe('createWriteCoalescer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('coalesces multiple rapid writes within the window into a single batch in FIFO order', async () => {
    vi.useFakeTimers();
    const batches: Array<{ ops: string[]; reasons: string[] }> = [];
    const coalescer = createWriteCoalescer<string>({
      windowMs: 120,
      flushBatch: async (ops, reasons) => {
        batches.push({ ops: [...ops], reasons: [...reasons] });
      },
    });

    const p1 = coalescer.enqueueCoalesced('op-1', 'checklist:1');
    vi.advanceTimersByTime(40);
    const p2 = coalescer.enqueueCoalesced('op-2', 'checklist:1');
    vi.advanceTimersByTime(40);
    const p3 = coalescer.enqueueCoalesced('op-3', 'toggle-pin:1');

    expect(batches).toHaveLength(0);
    expect(coalescer.hasPending()).toBe(true);

    // Leading-edge 120ms window expires at t=120ms (40ms left)
    await vi.advanceTimersByTimeAsync(40);
    await Promise.all([p1, p2, p3]);

    expect(batches).toEqual([
      {
        ops: ['op-1', 'op-2', 'op-3'],
        reasons: ['checklist:1', 'checklist:1', 'toggle-pin:1'],
      },
    ]);
    expect(coalescer.hasPending()).toBe(false);
  });

  it('flushes buffered writes before executing an immediate-lane task', async () => {
    vi.useFakeTimers();
    const log: string[] = [];
    const coalescer = createWriteCoalescer<string>({
      windowMs: 120,
      flushBatch: async (ops) => {
        log.push(`batch:${ops.join(',')}`);
      },
    });

    const p1 = coalescer.enqueueCoalesced('c1', 'checklist:1');
    const p2 = coalescer.enqueueCoalesced('c2', 'checklist:1');

    // Immediate task arrives before the 120ms timer expires
    const res = await coalescer.enqueueImmediate(async () => {
      log.push('immediate:rebalance');
      return 'done';
    });
    await Promise.all([p1, p2]);

    expect(res).toBe('done');
    expect(log).toEqual(['batch:c1,c2', 'immediate:rebalance']);
  });

  it('starts flushBatch synchronously when idle so pagehide/beforeunload can open an IDB transaction immediately', async () => {
    vi.useFakeTimers();
    let startedSync = false;
    const coalescer = createWriteCoalescer<string>({
      windowMs: 120,
      flushBatch: async () => {
        startedSync = true;
      },
    });

    const p = coalescer.enqueueCoalesced('op-1', 'checklist:1');
    const flushPromise = coalescer.flush();
    expect(startedSync).toBe(true);
    await Promise.all([p, flushPromise]);
  });

  it('isolates batch errors without poisoning subsequent coalesced or immediate writes', async () => {
    vi.useFakeTimers();
    let attempt = 0;
    const succeededOps: string[] = [];
    const coalescer = createWriteCoalescer<string>({
      windowMs: 50,
      flushBatch: async (ops) => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error('transient IDB failure');
        }
        succeededOps.push(...ops);
      },
    });

    const failing = coalescer.enqueueCoalesced('bad-op', 'checklist:1');
    const flush1 = coalescer.flush();
    await expect(failing).rejects.toThrow('transient IDB failure');
    await expect(flush1).rejects.toThrow('transient IDB failure');

    const recovered = coalescer.enqueueCoalesced('good-op', 'checklist:2');
    const immediateVal = await coalescer.enqueueImmediate(async () => 42);
    await recovered;

    expect(succeededOps).toEqual(['good-op']);
    expect(immediateVal).toBe(42);
  });

  it('flushes buffered writes on dispose instead of dropping them', async () => {
    vi.useFakeTimers();
    const flushed: string[] = [];
    const coalescer = createWriteCoalescer<string>({
      windowMs: 120,
      flushBatch: async (ops) => {
        flushed.push(...ops);
      },
    });

    const p = coalescer.enqueueCoalesced('last-click', 'checklist:9');
    coalescer.dispose();
    await p;
    expect(flushed).toEqual(['last-click']);
  });
});
