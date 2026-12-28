import { describe, expect, it } from 'vitest';
import { msUntilNextLocalMidnight } from '../useTodayIso';

describe('msUntilNextLocalMidnight', () => {
  it('computes milliseconds remaining until the next local midnight plus buffer', () => {
    const at2300 = new Date(2026, 11, 28, 23, 0, 0, 0);
    const ms = msUntilNextLocalMidnight(at2300);
    expect(ms).toBe(60 * 60 * 1000 + 50);
  });

  it('clamps to at least 1000ms right before midnight to avoid tight timer loops', () => {
    const justBeforeMidnight = new Date(2026, 11, 28, 23, 59, 59, 980);
    expect(msUntilNextLocalMidnight(justBeforeMidnight)).toBe(1000);
  });

  it('returns ~24 hours immediately after midnight', () => {
    const afterMidnight = new Date(2026, 11, 28, 0, 0, 1, 0);
    const ms = msUntilNextLocalMidnight(afterMidnight);
    expect(ms).toBe(24 * 60 * 60 * 1000 - 1000 + 50);
  });
});
