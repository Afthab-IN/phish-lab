/**
 * Human risk score. Deliberately simple so it can be printed on one line and checked by hand.
 *
 *   score = 100 x sum(weight_i x normalised_i)
 *
 * Each input is normalised to 0..1 against a ceiling ("as bad as we would expect a program with
 * no training to be"), so 0 means best observed practice and 100 means every input at or past
 * its ceiling. Weights sum to 1.
 */

export interface RiskInputs {
  /** Clicked / delivered for the campaign or period. */
  clickRate: number;
  /** Submitted credentials or opened file / delivered. */
  submitRate: number;
  /** Clickers this period who also clicked in an earlier period / delivered. */
  repeatClickerRate: number;
  /** Completed / assigned micro lessons. 1 when nothing has been assigned yet. */
  trainingCompletion: number;
  /** Reported / delivered. */
  reportRate: number;
}

export type RiskKey = 'click' | 'submit' | 'repeat' | 'untrained' | 'unreported';

export interface RiskComponentSpec {
  key: RiskKey;
  label: string;
  weight: number;
  /** The raw value at or above which this component counts as fully bad. */
  ceiling: number;
  /** For reporting, higher raw values are better, so the normalisation is inverted. */
  inverted: boolean;
  explain: string;
}

export const RISK_COMPONENTS: readonly RiskComponentSpec[] = [
  {
    key: 'click',
    label: 'Click rate',
    weight: 0.35,
    ceiling: 0.4,
    inverted: false,
    explain: 'clicked / delivered, scaled to a 40% ceiling',
  },
  {
    key: 'submit',
    label: 'Submission rate',
    weight: 0.3,
    ceiling: 0.2,
    inverted: false,
    explain: 'submitted / delivered, scaled to a 20% ceiling',
  },
  {
    key: 'repeat',
    label: 'Repeat clickers',
    weight: 0.15,
    ceiling: 0.15,
    inverted: false,
    explain: 'repeat clickers / delivered, scaled to a 15% ceiling',
  },
  {
    key: 'untrained',
    label: 'Training not done',
    weight: 0.1,
    ceiling: 1,
    inverted: false,
    explain: '1 minus completed / assigned lessons',
  },
  {
    key: 'unreported',
    label: 'Reporting gap',
    weight: 0.1,
    ceiling: 0.6,
    inverted: true,
    explain: '1 minus reported / delivered, against a 60% target',
  },
];

export interface RiskComponent extends RiskComponentSpec {
  raw: number;
  normalised: number;
  points: number;
}

export type RiskBand = 'Low' | 'Moderate' | 'Elevated' | 'High';

export interface RiskScore {
  score: number;
  band: RiskBand;
  components: RiskComponent[];
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function normalise(spec: RiskComponentSpec, raw: number): number {
  const scaled = clamp01(clamp01(raw) / spec.ceiling);
  return spec.inverted ? 1 - scaled : scaled;
}

export function riskBand(score: number): RiskBand {
  if (score < 25) return 'Low';
  if (score < 45) return 'Moderate';
  if (score < 65) return 'Elevated';
  return 'High';
}

export function computeRiskScore(inputs: RiskInputs): RiskScore {
  const raw: Record<RiskKey, number> = {
    click: inputs.clickRate,
    submit: inputs.submitRate,
    repeat: inputs.repeatClickerRate,
    untrained: 1 - clamp01(inputs.trainingCompletion),
    unreported: inputs.reportRate,
  };
  const components = RISK_COMPONENTS.map((spec) => {
    const normalised = normalise(spec, raw[spec.key]);
    return { ...spec, raw: raw[spec.key], normalised, points: 100 * spec.weight * normalised };
  });
  const score = Math.round(components.reduce((sum, c) => sum + c.points, 0) * 10) / 10;
  return { score, band: riskBand(score), components };
}
