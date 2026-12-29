import { describe, expect, it } from 'vitest';
import {
  BOUNDS,
  DEPT_PROFILE,
  DIFFICULTY_MULTIPLIER,
  hourMultiplier,
  MAX_ROUNDS,
  personalSusceptibility,
  recipientOdds,
  type RecipientContext,
} from './behavior';
import { DEPARTMENTS } from './org';
import type { Difficulty } from './lures';

const base: RecipientContext = {
  department: 'Front Desk',
  difficulty: 3,
  sendHour: 10,
  priorClicks: 0,
  trainingsCompleted: 0,
  programRound: 0,
};

describe('behavioural model', () => {
  it('has a profile for every department', () => {
    for (const d of DEPARTMENTS) expect(DEPT_PROFILE[d]).toBeDefined();
  });

  it('keeps every probability inside its bounds across the whole input space', () => {
    const difficulties: Difficulty[] = [1, 2, 3, 4, 5];
    for (const department of DEPARTMENTS)
      for (const difficulty of difficulties)
        for (const sendHour of [0, 6, 8, 12, 16, 20, 23])
          for (const priorClicks of [0, 1, 3, 10])
            for (const trainingsCompleted of [0, 1, 5])
              for (const programRound of [0, 2, 10])
                for (const susceptibility of [0.3, 1, 3]) {
                  const o = recipientOdds({
                    department,
                    difficulty,
                    sendHour,
                    priorClicks,
                    trainingsCompleted,
                    programRound,
                    susceptibility,
                  });
                  expect(o.open).toBeGreaterThanOrEqual(BOUNDS.open[0]);
                  expect(o.open).toBeLessThanOrEqual(BOUNDS.open[1]);
                  expect(o.clickGivenOpen).toBeGreaterThanOrEqual(BOUNDS.clickGivenOpen[0]);
                  expect(o.clickGivenOpen).toBeLessThanOrEqual(BOUNDS.clickGivenOpen[1]);
                  expect(o.submitGivenClick).toBeGreaterThanOrEqual(BOUNDS.submitGivenClick[0]);
                  expect(o.submitGivenClick).toBeLessThanOrEqual(BOUNDS.submitGivenClick[1]);
                  expect(o.reportGivenOpen).toBeGreaterThanOrEqual(BOUNDS.reportGivenOpen[0]);
                  expect(o.reportGivenOpen).toBeLessThanOrEqual(BOUNDS.reportGivenOpen[1]);
                  expect(Number.isFinite(o.click)).toBe(true);
                }
  });

  it('harder lures get more clicks', () => {
    expect(DIFFICULTY_MULTIPLIER[5]).toBeGreaterThan(DIFFICULTY_MULTIPLIER[1]);
    expect(recipientOdds({ ...base, difficulty: 5 }).click).toBeGreaterThan(
      recipientOdds({ ...base, difficulty: 1 }).click,
    );
  });

  it('repeat clickers are more likely to click again', () => {
    expect(recipientOdds({ ...base, priorClicks: 2 }).click).toBeGreaterThan(recipientOdds(base).click);
  });

  it('training lowers clicks and raises reporting', () => {
    const trained = recipientOdds({ ...base, trainingsCompleted: 1 });
    const untrained = recipientOdds(base);
    expect(trained.click).toBeLessThan(untrained.click);
    expect(trained.reportGivenOpen).toBeGreaterThan(untrained.reportGivenOpen);
  });

  it('program maturity improves outcomes, then stops at MAX_ROUNDS', () => {
    expect(recipientOdds({ ...base, programRound: 2 }).click).toBeLessThan(recipientOdds(base).click);
    expect(recipientOdds({ ...base, programRound: MAX_ROUNDS + 5 })).toEqual(
      recipientOdds({ ...base, programRound: MAX_ROUNDS }),
    );
  });

  it('IT clicks far less and reports far more than Front Desk', () => {
    const it_ = recipientOdds({ ...base, department: 'IT' });
    const fd = recipientOdds(base);
    expect(it_.click).toBeLessThan(fd.click / 2);
    expect(it_.reportGivenOpen).toBeGreaterThan(fd.reportGivenOpen * 2);
  });

  it('time of day matters: the end of day rush beats mid morning', () => {
    expect(hourMultiplier(16)).toBeGreaterThan(hourMultiplier(10));
    for (let h = 0; h < 24; h++) expect(hourMultiplier(h)).toBeGreaterThan(0);
  });

  it('personal susceptibility is stable per person and clamped', () => {
    expect(personalSusceptibility('s-001')).toBe(personalSusceptibility('s-001'));
    const values = Array.from({ length: 500 }, (_, i) => personalSusceptibility(`s-${i}`));
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0.3);
      expect(v).toBeLessThanOrEqual(3);
    }
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean).toBeGreaterThan(0.85);
    expect(mean).toBeLessThan(1.25);
  });
});
