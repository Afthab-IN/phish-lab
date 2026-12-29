import { describe, expect, it } from 'vitest';
import { computeRiskScore, normalise, RISK_COMPONENTS, riskBand, type RiskInputs } from './risk';

const perfect: RiskInputs = {
  clickRate: 0,
  submitRate: 0,
  repeatClickerRate: 0,
  trainingCompletion: 1,
  reportRate: 0.6,
};
const worst: RiskInputs = {
  clickRate: 1,
  submitRate: 1,
  repeatClickerRate: 1,
  trainingCompletion: 0,
  reportRate: 0,
};

describe('human risk score', () => {
  it('weights sum to exactly 1, so the score tops out at 100', () => {
    const total = RISK_COMPONENTS.reduce((s, c) => s + c.weight, 0);
    expect(total).toBeCloseTo(1, 10);
  });

  it('is 0 at best practice and 100 at worst', () => {
    expect(computeRiskScore(perfect).score).toBe(0);
    expect(computeRiskScore(worst).score).toBe(100);
  });

  it('matches a hand calculation', () => {
    // click 0.2/0.4 = .5 x 35 = 17.5; submit .05/.2 = .25 x 30 = 7.5; repeat .03/.15 = .2 x 15 = 3;
    // untrained 1 - .8 = .2 x 10 = 2; reporting 1 - .3/.6 = .5 x 10 = 5. Total 35.
    const r = computeRiskScore({
      clickRate: 0.2,
      submitRate: 0.05,
      repeatClickerRate: 0.03,
      trainingCompletion: 0.8,
      reportRate: 0.3,
    });
    expect(r.score).toBe(35);
    expect(r.band).toBe('Moderate');
    expect(r.components.map((c) => Math.round(c.points * 10) / 10)).toEqual([17.5, 7.5, 3, 2, 5]);
  });

  it('components add up to the score', () => {
    const r = computeRiskScore({
      clickRate: 0.13,
      submitRate: 0.06,
      repeatClickerRate: 0.07,
      trainingCompletion: 0.9,
      reportRate: 0.35,
    });
    const sum = r.components.reduce((s, c) => s + c.points, 0);
    expect(r.score).toBeCloseTo(sum, 1);
  });

  it('is monotonic: more clicks never lowers risk, more reports never raises it', () => {
    let prev = -1;
    for (let c = 0; c <= 0.6; c += 0.05) {
      const s = computeRiskScore({ ...perfect, clickRate: c }).score;
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
    prev = 101;
    for (let r = 0; r <= 1; r += 0.05) {
      const s = computeRiskScore({ ...worst, reportRate: r }).score;
      expect(s).toBeLessThanOrEqual(prev);
      prev = s;
    }
  });

  it('caps each input at its ceiling and survives bad input', () => {
    const click = RISK_COMPONENTS.find((c) => c.key === 'click')!;
    expect(normalise(click, 0.4)).toBe(1);
    expect(normalise(click, 0.9)).toBe(1);
    expect(normalise(click, -1)).toBe(0);
    expect(normalise(click, Number.NaN)).toBe(0);
    const r = computeRiskScore({ ...perfect, clickRate: Number.POSITIVE_INFINITY });
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });

  it('bands at 25, 45 and 65', () => {
    expect(riskBand(0)).toBe('Low');
    expect(riskBand(24.9)).toBe('Low');
    expect(riskBand(25)).toBe('Moderate');
    expect(riskBand(45)).toBe('Elevated');
    expect(riskBand(65)).toBe('High');
    expect(riskBand(100)).toBe('High');
  });
});
