/**
 * Scoring for the "Try it yourself" inbox. Reporting a lure is the best outcome because it protects
 * colleagues too. Submitting is the worst. Reporting a genuine email costs nothing: the program wants
 * people to report when unsure, so false alarms are never punished.
 */

export interface EmailOutcome {
  opened: boolean;
  clicked: boolean;
  submitted: boolean;
  reported: boolean;
  deleted: boolean;
}

export const EMPTY_OUTCOME: EmailOutcome = {
  opened: false,
  clicked: false,
  submitted: false,
  reported: false,
  deleted: false,
};

export const POINTS = {
  lureReported: 3,
  lureReportedAfterClick: 1,
  lureDeleted: 1,
  lureClicked: -2,
  lureSubmitted: -3,
  safeKept: 1,
  safeReported: 0,
} as const;

export type Verdict =
  'caught' | 'avoided' | 'missed' | 'fell-for' | 'recovered' | 'trusted' | 'false-alarm' | 'deleted';

export interface EmailScore {
  points: number;
  max: number;
  verdict: Verdict;
}

export function scoreEmail(isLure: boolean, o: EmailOutcome): EmailScore {
  if (isLure) {
    const max = POINTS.lureReported;
    if (o.submitted || o.clicked) {
      const base = o.submitted ? POINTS.lureSubmitted : POINTS.lureClicked;
      if (o.reported) return { points: base + POINTS.lureReportedAfterClick, max, verdict: 'recovered' };
      return { points: base, max, verdict: 'fell-for' };
    }
    if (o.reported) return { points: POINTS.lureReported, max, verdict: 'caught' };
    if (o.deleted) return { points: POINTS.lureDeleted, max, verdict: 'avoided' };
    return { points: 0, max, verdict: 'missed' };
  }
  const max = POINTS.safeKept;
  if (o.reported) return { points: POINTS.safeReported, max, verdict: 'false-alarm' };
  if (o.deleted) return { points: 0, max, verdict: 'deleted' };
  return { points: POINTS.safeKept, max, verdict: 'trusted' };
}

export interface AttemptScore {
  points: number;
  max: number;
  /** points clamped at 0 and scaled to 0..100 */
  percent: number;
  caught: number;
  fellFor: number;
  falseAlarms: number;
  rating: 'Sharp eye' | 'Solid' | 'Getting there' | 'Needs the lesson';
}

export function scoreAttempt(
  emails: readonly { id: string; isLure: boolean }[],
  outcomes: Readonly<Record<string, EmailOutcome>>,
): AttemptScore {
  let points = 0;
  let max = 0;
  let caught = 0;
  let fellFor = 0;
  let falseAlarms = 0;
  for (const e of emails) {
    const s = scoreEmail(e.isLure, outcomes[e.id] ?? EMPTY_OUTCOME);
    points += s.points;
    max += s.max;
    if (s.verdict === 'caught') caught++;
    if (s.verdict === 'fell-for' || s.verdict === 'recovered') fellFor++;
    if (s.verdict === 'false-alarm') falseAlarms++;
  }
  const percent = max > 0 ? Math.round((Math.max(0, points) / max) * 100) : 0;
  const rating =
    fellFor === 0 && percent >= 90
      ? 'Sharp eye'
      : fellFor === 0
        ? 'Solid'
        : percent >= 40
          ? 'Getting there'
          : 'Needs the lesson';
  return { points, max, percent, caught, fellFor, falseAlarms, rating };
}
