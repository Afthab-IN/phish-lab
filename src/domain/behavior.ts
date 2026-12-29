import type { Department } from './org';
import type { Difficulty } from './lures';
import { clamp, rngFor } from './prng';

/**
 * The behavioural model. Each recipient gets four probabilities (open, click given open, submit
 * given click, report given open) built from a department baseline and a handful of multipliers.
 * The numbers are illustrative but follow the shape published in industry phishing benchmarks:
 * front-line roles under time pressure click more, IT reports most, training lowers clicking
 * and raises reporting, and repeat clickers are the stickiest risk.
 */

export interface DeptProfile {
  /** Baseline probability a recipient clicks a moderate (difficulty 3) lure. */
  click: number;
  /** Probability the message is opened at all. */
  open: number;
  /** Baseline probability an opener reports the message. */
  report: number;
  /** Mean minutes between delivery and opening. Clinical staff are with patients. */
  openMeanMinutes: number;
}

export const DEPT_PROFILE: Record<Department, DeptProfile> = {
  Clinical: { click: 0.27, open: 0.72, report: 0.08, openMeanMinutes: 200 },
  'Front Desk': { click: 0.38, open: 0.9, report: 0.06, openMeanMinutes: 35 },
  'Billing & Revenue Cycle': { click: 0.33, open: 0.88, report: 0.08, openMeanMinutes: 55 },
  'Care Coordination': { click: 0.31, open: 0.84, report: 0.08, openMeanMinutes: 80 },
  HR: { click: 0.22, open: 0.9, report: 0.12, openMeanMinutes: 50 },
  Finance: { click: 0.24, open: 0.9, report: 0.13, openMeanMinutes: 55 },
  IT: { click: 0.05, open: 0.96, report: 0.6, openMeanMinutes: 15 },
  Leadership: { click: 0.28, open: 0.8, report: 0.09, openMeanMinutes: 110 },
};

export const DIFFICULTY_MULTIPLIER: Record<Difficulty, number> = { 1: 0.6, 2: 0.85, 3: 1, 4: 1.15, 5: 1.3 };

/** Send hour effect. Early inbox triage and late afternoon fatigue both raise click rates. */
export function hourMultiplier(hour: number): number {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 9) return 1.1;
  if (h >= 9 && h < 12) return 0.95;
  if (h >= 12 && h < 14) return 1.05;
  if (h >= 14 && h < 16) return 1;
  if (h >= 16 && h < 19) return 1.15;
  return 0.85;
}

export interface RecipientContext {
  department: Department;
  difficulty: Difficulty;
  sendHour: number;
  /** Number of earlier campaigns this person clicked in. */
  priorClicks: number;
  /** Number of micro lessons this person completed before the campaign. */
  trainingsCompleted: number;
  /** 0 for the first campaign of the program, 1 for the second and so on. */
  programRound: number;
  /** Personal click tendency, mean 1. Defaults to 1. */
  susceptibility?: number;
}

export interface RecipientOdds {
  open: number;
  clickGivenOpen: number;
  submitGivenClick: number;
  reportGivenOpen: number;
  /** Unconditional click probability, kept for explanation in the UI. */
  click: number;
}

export const BOUNDS = {
  open: [0.2, 0.98],
  click: [0.01, 0.85],
  clickGivenOpen: [0.01, 0.95],
  submitGivenClick: [0.05, 0.9],
  reportGivenOpen: [0.01, 0.9],
} as const;

export const REPEAT_CLICK_UPLIFT = 0.1;
export const TRAINING_CLICK_FACTOR = 0.72;
export const TRAINING_REPORT_BOOST = 0.15;
export const MATURITY_CLICK_STEP = 0.18;
/** Program maturity stops compounding after this many rounds. */
export const MAX_ROUNDS = 4;
export const MATURITY_REPORT_STEP = 0.11;

export function recipientOdds(ctx: RecipientContext): RecipientOdds {
  const p = DEPT_PROFILE[ctx.department];
  const trainings = Math.min(Math.max(ctx.trainingsCompleted, 0), 3);
  const prior = Math.min(Math.max(ctx.priorClicks, 0), 3);
  const round = Math.min(Math.max(ctx.programRound, 0), MAX_ROUNDS);

  const open = clamp(p.open, ...BOUNDS.open);
  const click = clamp(
    p.click *
      (ctx.susceptibility ?? 1) *
      DIFFICULTY_MULTIPLIER[ctx.difficulty] *
      hourMultiplier(ctx.sendHour) *
      (1 + REPEAT_CLICK_UPLIFT * prior) *
      Math.pow(TRAINING_CLICK_FACTOR, trainings) *
      (1 - MATURITY_CLICK_STEP * round),
    ...BOUNDS.click,
  );
  const clickGivenOpen = clamp(click / open, ...BOUNDS.clickGivenOpen);
  const submitGivenClick = clamp(
    0.45 * (0.7 + 0.1 * ctx.difficulty) * Math.pow(0.8, trainings),
    ...BOUNDS.submitGivenClick,
  );
  const reportGivenOpen = clamp(
    (p.report + TRAINING_REPORT_BOOST * trainings + MATURITY_REPORT_STEP * round) *
      (ctx.difficulty >= 4 ? 0.85 : 1),
    ...BOUNDS.reportGivenOpen,
  );
  return { open, click, clickGivenOpen, submitGivenClick, reportGivenOpen };
}

/** Spread of personal click tendency (log scale). */
export const SUSCEPTIBILITY_SIGMA = 0.55;

/**
 * A stable personal factor, mean 1, drawn once per person (not per campaign). Real programs see
 * the same small group click again and again; without this, repeat clicking would be pure chance.
 */
export function personalSusceptibility(staffId: string): number {
  const rng = rngFor('trait', staffId);
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const sigma = SUSCEPTIBILITY_SIGMA;
  return clamp(Math.exp(sigma * z - (sigma * sigma) / 2), 0.3, 3);
}
