import { describe, expect, it } from 'vitest';
import { addMonths, getMonthDates, getMonthStart } from '../dates';

describe('month date helpers', () => {
  it('gets the first day of a month from any date', () => {
    expect(getMonthStart('2024-02-29')).toBe('2024-02-01');
  });

  it('returns all dates in a leap-year month', () => {
    const dates = getMonthDates('2024-02-01');

    expect(dates).toHaveLength(29);
    expect(dates[0]).toBe('2024-02-01');
    expect(dates[28]).toBe('2024-02-29');
  });

  it('moves between month starts across year boundaries', () => {
    expect(addMonths('2024-12-01', 1)).toBe('2025-01-01');
    expect(addMonths('2025-01-01', -1)).toBe('2024-12-01');
  });
});
