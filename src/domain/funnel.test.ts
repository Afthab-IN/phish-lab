import { describe, expect, it } from 'vitest';
import { computeFunnel, cumulativeSeries, formatDuration, median, pct, rate } from './funnel';
import type { SimEvent, SimResult } from './simulate';

const ev = (t: number, staffId: string, type: SimEvent['type']): SimEvent => ({ t, staffId, type });

// Five recipients with a known story.
const result: SimResult = {
  recipients: ['a', 'b', 'c', 'd', 'e'],
  excludedCount: 0,
  durationMinutes: 300,
  events: [
    ev(0, 'a', 'delivered'),
    ev(0, 'b', 'delivered'),
    ev(0, 'c', 'delivered'),
    ev(0, 'd', 'delivered'),
    ev(0, 'e', 'delivered'),
    ev(5, 'a', 'opened'),
    ev(8, 'a', 'clicked'),
    ev(9, 'a', 'submitted'),
    ev(10, 'b', 'opened'),
    ev(14, 'b', 'reported'),
    ev(20, 'c', 'opened'),
    ev(30, 'c', 'clicked'),
    ev(60, 'c', 'reported'),
    ev(100, 'd', 'opened'),
  ],
};

describe('computeFunnel', () => {
  const f = computeFunnel(result);

  it('counts each stage once per person', () => {
    expect(f).toMatchObject({
      sent: 5,
      opened: 4,
      clicked: 2,
      submitted: 1,
      reported: 2,
      reportedAfterClick: 1,
    });
  });

  it('computes rates against delivered', () => {
    expect(f.openRate).toBeCloseTo(0.8);
    expect(f.clickRate).toBeCloseTo(0.4);
    expect(f.submitRate).toBeCloseTo(0.2);
    expect(f.reportRate).toBeCloseTo(0.4);
    expect(f.clickToSubmit).toBeCloseTo(0.5);
  });

  it('finds the first click and first report', () => {
    expect(f.timeToFirstClick).toBe(8);
    expect(f.timeToFirstReport).toBe(14);
    expect(f.clicksBeforeFirstReport).toBe(1);
  });

  it('computes median open to click and open to report', () => {
    expect(f.medianOpenToClick).toBe((3 + 10) / 2);
    expect(f.medianOpenToReport).toBe((4 + 40) / 2);
  });

  it('keeps the funnel monotonic', () => {
    expect(f.opened).toBeLessThanOrEqual(f.sent);
    expect(f.clicked).toBeLessThanOrEqual(f.opened);
    expect(f.submitted).toBeLessThanOrEqual(f.clicked);
  });

  it('ignores duplicate events for the same person', () => {
    const dup = computeFunnel({ ...result, events: [...result.events, ev(200, 'a', 'clicked')] });
    expect(dup.clicked).toBe(2);
    expect(dup.timeToFirstClick).toBe(8);
  });

  it('handles an empty campaign without dividing by zero', () => {
    const empty = computeFunnel({ recipients: [], excludedCount: 0, durationMinutes: 0, events: [] });
    expect(empty.clickRate).toBe(0);
    expect(empty.timeToFirstClick).toBeNull();
    expect(empty.medianOpenToClick).toBeNull();
  });
});

describe('helpers', () => {
  it('rate and median', () => {
    expect(rate(1, 0)).toBe(0);
    expect(rate(1, 4)).toBe(0.25);
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  it('cumulativeSeries is non decreasing and ends at the total', () => {
    const series = cumulativeSeries(result, 'clicked', 10, 300);
    for (let i = 1; i < series.length; i++) expect(series[i]!.n).toBeGreaterThanOrEqual(series[i - 1]!.n);
    expect(series[0]).toEqual({ t: 0, n: 0 });
    expect(series.at(-1)!.n).toBe(2);
  });

  it('formatDuration rounds cleanly', () => {
    expect(formatDuration(null)).toBe('never');
    expect(formatDuration(0.5)).toBe('30 s');
    expect(formatDuration(42)).toBe('42 min');
    expect(formatDuration(59.7)).toBe('1 h');
    expect(formatDuration(125)).toBe('2 h 05 min');
    expect(formatDuration(27 * 60)).toBe('1 d 3 h');
  });

  it('pct', () => {
    expect(pct(0.1234)).toBe('12.3%');
    expect(pct(0.5, 0)).toBe('50%');
  });
});
