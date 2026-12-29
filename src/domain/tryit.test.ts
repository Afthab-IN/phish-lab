import { describe, expect, it } from 'vitest';
import { EMPTY_OUTCOME, POINTS, scoreAttempt, scoreEmail, type EmailOutcome } from './tryit';
import { INBOX, itemId } from '../data/inbox';

const o = (p: Partial<EmailOutcome>): EmailOutcome => ({ ...EMPTY_OUTCOME, opened: true, ...p });

describe('scoreEmail', () => {
  it('rewards reporting a lure most', () => {
    expect(scoreEmail(true, o({ reported: true }))).toEqual({
      points: POINTS.lureReported,
      max: 3,
      verdict: 'caught',
    });
  });

  it('gives partial credit for deleting a lure and none for ignoring it', () => {
    expect(scoreEmail(true, o({ deleted: true })).verdict).toBe('avoided');
    expect(scoreEmail(true, o({})).points).toBe(0);
  });

  it('penalises clicks and submissions, with a point back for reporting afterwards', () => {
    expect(scoreEmail(true, o({ clicked: true })).points).toBe(-2);
    expect(scoreEmail(true, o({ clicked: true, submitted: true })).points).toBe(-3);
    expect(scoreEmail(true, o({ clicked: true, submitted: true, reported: true }))).toMatchObject({
      points: -2,
      verdict: 'recovered',
    });
  });

  it('never punishes reporting a genuine email', () => {
    expect(scoreEmail(false, o({ reported: true }))).toMatchObject({ points: 0, verdict: 'false-alarm' });
    expect(scoreEmail(false, o({}))).toMatchObject({ points: 1, verdict: 'trusted' });
  });
});

describe('scoreAttempt', () => {
  const emails = INBOX.map((it) => ({ id: itemId(it), isLure: it.kind === 'lure' }));

  it('the inbox has both genuine mail and lures', () => {
    expect(emails.filter((e) => e.isLure).length).toBe(3);
    expect(emails.filter((e) => !e.isLure).length).toBe(3);
  });

  it('a perfect run scores 100 and rates Sharp eye', () => {
    const outcomes = Object.fromEntries(emails.map((e) => [e.id, o(e.isLure ? { reported: true } : {})]));
    const s = scoreAttempt(emails, outcomes);
    expect(s).toMatchObject({ percent: 100, caught: 3, fellFor: 0, falseAlarms: 0, rating: 'Sharp eye' });
    expect(s.points).toBe(s.max);
  });

  it('falling for everything clamps at 0 percent', () => {
    const outcomes = Object.fromEntries(
      emails.map((e) => [e.id, o(e.isLure ? { clicked: true, submitted: true } : { reported: true })]),
    );
    const s = scoreAttempt(emails, outcomes);
    expect(s.points).toBeLessThan(0);
    expect(s.percent).toBe(0);
    expect(s.rating).toBe('Needs the lesson');
    expect(s.fellFor).toBe(3);
    expect(s.falseAlarms).toBe(3);
  });

  it('treats untouched emails as unopened', () => {
    const s = scoreAttempt(emails, {});
    expect(s.caught).toBe(0);
    expect(s.points).toBe(3); // three genuine emails kept
  });
});
