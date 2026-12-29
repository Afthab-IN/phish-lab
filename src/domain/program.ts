import { computeFunnel, rate, type Funnel } from './funnel';
import { getLure } from './lures';
import { DEPARTMENTS, type Location, type Staff } from './org';
import { computeRiskScore, type RiskScore } from './risk';
import { simulateCampaign, type CampaignConfig, type SimContext, type SimResult } from './simulate';

export interface Completion {
  id: string;
  staffId: string;
  campaignId: string;
  completedAt: string;
  score: number;
  certificateId: string;
  source: 'seed' | 'demo';
}

export type OptOutReason = 'Leave' | 'Wellbeing' | 'Accommodation';

/** Only the category is stored, never the personal detail behind it. */
export interface OptOut {
  id: string;
  staffId: string;
  reason: OptOutReason;
  from: string;
  until: string;
}

export interface Enrollment {
  staffId: string;
  campaignId: string;
  assignedAt: string;
  dueAt: string;
  status: 'completed' | 'assigned' | 'overdue';
  completion?: Completion;
}

export interface CampaignRun {
  config: CampaignConfig;
  round: number;
  result: SimResult;
  funnel: Funnel;
  risk: RiskScore;
  repeatClickers: string[];
  enrollments: Enrollment[];
  /** Completed / assigned for lessons assigned before this campaign started. */
  priorTrainingCompletion: number;
}

export const TRAINING_DUE_DAYS = 14;
const DAY_MS = 86_400_000;

export function isOptOutActive(o: OptOut, at: string): boolean {
  const t = Date.parse(at);
  return Date.parse(o.from) <= t && t <= Date.parse(o.until);
}

export function sortCampaigns(campaigns: readonly CampaignConfig[]): CampaignConfig[] {
  return [...campaigns].sort(
    (a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt) || a.createdAt.localeCompare(b.createdAt),
  );
}

function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}

/**
 * Replays the whole program in date order. Each campaign sees the click history and completed
 * training of every campaign before it, which is how training feeds back into behaviour.
 */
export function runProgram(
  roster: readonly Staff[],
  campaigns: readonly CampaignConfig[],
  completions: readonly Completion[],
  optOuts: readonly OptOut[],
  now: string,
): CampaignRun[] {
  const ordered = sortCampaigns(campaigns);
  const clickCount = new Map<string, number>();
  const runs: CampaignRun[] = [];
  const allEnrollments: Enrollment[] = [];
  const completionByKey = new Map(completions.map((c) => [`${c.campaignId}|${c.staffId}`, c]));

  ordered.forEach((config, round) => {
    const start = Date.parse(config.scheduledAt);
    const trainings = new Map<string, number>();
    for (const c of completions) {
      if (Date.parse(c.completedAt) < start) trainings.set(c.staffId, (trainings.get(c.staffId) ?? 0) + 1);
    }
    const excluded = new Set(
      optOuts.filter((o) => isOptOutActive(o, config.scheduledAt)).map((o) => o.staffId),
    );
    const result = simulateCampaign(config, roster, {
      priorClicks: clickCount,
      trainingsCompleted: trainings,
      excluded,
      programRound: round,
    });
    const funnel = computeFunnel(result);

    const clickers = new Map<string, number>();
    for (const e of result.events)
      if (e.type === 'clicked' && !clickers.has(e.staffId)) clickers.set(e.staffId, e.t);
    const repeatClickers = [...clickers.keys()].filter((id) => (clickCount.get(id) ?? 0) > 0);

    const assignedBefore = allEnrollments.filter((e) => Date.parse(e.assignedAt) < start);
    const doneBefore = assignedBefore.filter(
      (e) => e.completion && Date.parse(e.completion.completedAt) < start,
    ).length;
    const priorTrainingCompletion = assignedBefore.length ? doneBefore / assignedBefore.length : 1;

    const risk = computeRiskScore({
      clickRate: funnel.clickRate,
      submitRate: funnel.submitRate,
      repeatClickerRate: rate(repeatClickers.length, funnel.sent),
      trainingCompletion: priorTrainingCompletion,
      reportRate: funnel.reportRate,
    });

    const enrollments: Enrollment[] = [...clickers.entries()].map(([staffId, t]) => {
      const assignedAt = addMinutes(config.scheduledAt, t);
      const dueAt = new Date(Date.parse(assignedAt) + TRAINING_DUE_DAYS * DAY_MS).toISOString();
      const completion = completionByKey.get(`${config.id}|${staffId}`);
      const status: Enrollment['status'] = completion
        ? 'completed'
        : Date.parse(now) > Date.parse(dueAt)
          ? 'overdue'
          : 'assigned';
      return completion
        ? { staffId, campaignId: config.id, assignedAt, dueAt, status, completion }
        : { staffId, campaignId: config.id, assignedAt, dueAt, status };
    });
    allEnrollments.push(...enrollments);

    for (const id of clickers.keys()) clickCount.set(id, (clickCount.get(id) ?? 0) + 1);
    runs.push({ config, round, result, funnel, risk, repeatClickers, enrollments, priorTrainingCompletion });
  });
  return runs;
}

/** Training completion across every enrollment so far. */
export function trainingCompletion(runs: readonly CampaignRun[]): {
  completed: number;
  assigned: number;
  rate: number;
} {
  const all = runs.flatMap((r) => r.enrollments);
  const completed = all.filter((e) => e.status === 'completed').length;
  return { completed, assigned: all.length, rate: all.length ? completed / all.length : 1 };
}

export interface GroupStats {
  key: string;
  sent: number;
  clicked: number;
  submitted: number;
  reported: number;
  clickRate: number;
  submitRate: number;
  reportRate: number;
  /** True when the group is too small to show without identifying individuals. */
  suppressed: boolean;
}

/** Groups smaller than this are never shown, so a rate cannot point at one person. */
export const MIN_GROUP_SIZE = 5;

export function groupStats(
  run: CampaignRun,
  roster: readonly Staff[],
  by: (s: Staff) => string,
  keys: readonly string[],
): GroupStats[] {
  const staffById = new Map(roster.map((s) => [s.id, s]));
  const reached = new Map<string, Set<string>>();
  for (const e of run.result.events) {
    let s = reached.get(e.type);
    if (!s) {
      s = new Set();
      reached.set(e.type, s);
    }
    s.add(e.staffId);
  }
  const has = (type: string, id: string) => reached.get(type)?.has(id) ?? false;
  return keys.map((key) => {
    const members = run.result.recipients.filter((id) => {
      const s = staffById.get(id);
      return s ? by(s) === key : false;
    });
    const sent = members.filter((id) => has('delivered', id)).length;
    const clicked = members.filter((id) => has('clicked', id)).length;
    const submitted = members.filter((id) => has('submitted', id)).length;
    const reported = members.filter((id) => has('reported', id)).length;
    return {
      key,
      sent,
      clicked,
      submitted,
      reported,
      clickRate: rate(clicked, sent),
      submitRate: rate(submitted, sent),
      reportRate: rate(reported, sent),
      suppressed: sent < MIN_GROUP_SIZE,
    };
  });
}

export function departmentStats(run: CampaignRun, roster: readonly Staff[]): GroupStats[] {
  return groupStats(run, roster, (s) => s.department, DEPARTMENTS);
}

export function locationStats(
  run: CampaignRun,
  roster: readonly Staff[],
  locations: readonly Location[],
): GroupStats[] {
  return groupStats(run, roster, (s) => s.location, locations);
}

export interface RepeatClicker {
  staffId: string;
  clicks: number;
  campaigns: string[];
  submitted: number;
  reported: number;
  trainingsCompleted: number;
  lastClickAt: string;
}

/** People who clicked in two or more campaigns. Sorted worst first. */
export function repeatClickers(
  runs: readonly CampaignRun[],
  completions: readonly Completion[],
): RepeatClicker[] {
  const map = new Map<string, RepeatClicker>();
  for (const run of runs) {
    const clicked = new Map<string, number>();
    const submitted = new Set<string>();
    const reported = new Set<string>();
    for (const e of run.result.events) {
      if (e.type === 'clicked' && !clicked.has(e.staffId)) clicked.set(e.staffId, e.t);
      if (e.type === 'submitted') submitted.add(e.staffId);
      if (e.type === 'reported') reported.add(e.staffId);
    }
    for (const [id, t] of clicked) {
      const rc = map.get(id) ?? {
        staffId: id,
        clicks: 0,
        campaigns: [],
        submitted: 0,
        reported: 0,
        trainingsCompleted: 0,
        lastClickAt: run.config.scheduledAt,
      };
      rc.clicks++;
      rc.campaigns.push(run.config.id);
      if (submitted.has(id)) rc.submitted++;
      if (reported.has(id)) rc.reported++;
      rc.lastClickAt = addMinutes(run.config.scheduledAt, t);
      map.set(id, rc);
    }
  }
  for (const c of completions) {
    const rc = map.get(c.staffId);
    if (rc) rc.trainingsCompleted++;
  }
  return [...map.values()]
    .filter((r) => r.clicks >= 2)
    .sort((a, b) => b.clicks - a.clicks || b.submitted - a.submitted || a.staffId.localeCompare(b.staffId));
}

export interface Recommendation {
  id: string;
  priority: 'High' | 'Medium' | 'Low';
  title: string;
  detail: string;
}

export const REPORT_RATE_TARGET = 0.4;

/** Rules that turn the numbers into next steps for leadership. Every rule is explainable. */
export function recommendations(
  runs: readonly CampaignRun[],
  roster: readonly Staff[],
  completions: readonly Completion[],
): Recommendation[] {
  const latest = runs[runs.length - 1];
  if (!latest) return [];
  const out: Recommendation[] = [];
  const f = latest.funnel;

  const depts = departmentStats(latest, roster).filter((d) => !d.suppressed);
  const worst = [...depts].sort((a, b) => b.clickRate - a.clickRate)[0];
  if (worst && f.clickRate > 0 && worst.clickRate > f.clickRate * 1.3) {
    out.push({
      id: 'dept-coaching',
      priority: 'High',
      title: `Focused session for ${worst.key}`,
      detail: `${worst.key} clicked at ${(worst.clickRate * 100).toFixed(0)}% against ${(f.clickRate * 100).toFixed(0)}% overall. Run a 15 minute huddle session with real examples from their own inbox traffic, led by their manager, not IT.`,
    });
  }

  if (latest.funnel.submitted > 0 && f.clickToSubmit >= 0.3) {
    out.push({
      id: 'phishing-resistant-mfa',
      priority: 'High',
      title: 'Make stolen passwords useless: phishing-resistant MFA',
      detail: `${(f.clickToSubmit * 100).toFixed(0)}% of people who clicked went on to submit. Training will never reach zero, so move high-risk roles (Billing, Finance, Leadership) to passkeys or FIDO2 keys first.`,
    });
  }

  if (f.reportRate < REPORT_RATE_TARGET) {
    out.push({
      id: 'reporting',
      priority: f.reportRate < 0.25 ? 'High' : 'Medium',
      title: `Lift reporting from ${(f.reportRate * 100).toFixed(0)}% to ${REPORT_RATE_TARGET * 100}%`,
      detail:
        'Reporting is the behaviour that protects everyone. Thank every reporter within the hour, share a monthly "caught by our staff" count, and make sure the Report button is on every device.',
    });
  }

  if (f.clicksBeforeFirstReport > 3) {
    out.push({
      id: 'first-report',
      priority: 'Medium',
      title: 'Shorten the time to first report',
      detail: `${f.clicksBeforeFirstReport} clicks happened before anyone reported. Ask clinic managers to name a "first reporter" on each shift and add the report path to the morning huddle.`,
    });
  }

  const rc = repeatClickers(runs, completions);
  if (rc.length >= 3) {
    out.push({
      id: 'repeat-clickers',
      priority: 'Medium',
      title: `Supportive 1:1 coaching for ${rc.length} repeat clickers`,
      detail:
        'Private conversations through the program owner, not HR discipline. Check whether workload, role or accessibility needs are part of the pattern.',
    });
  }

  const tc = trainingCompletion(runs);
  const outstanding = runs.flatMap((r) => r.enrollments).filter((e) => e.status !== 'completed');
  if (tc.rate < 0.85 && outstanding.length > 0) {
    out.push({
      id: 'training-chase',
      priority: 'Low',
      title: `Close ${outstanding.length} outstanding micro lessons`,
      detail:
        'The lesson takes three minutes. Send one friendly reminder from the clinic manager, then escalate only after 30 days.',
    });
  }

  const used = new Set(runs.slice(-4).map((r) => r.config.templateId));
  if (!used.has('vendor-invoice')) {
    out.push({
      id: 'bec-test',
      priority: 'Low',
      title: 'Next quarter: test the payment path',
      detail:
        'No campaign has tested a vendor bank-change request yet. Run the Vendor invoice lure for Finance and Billing, and verify the call-back procedure works in practice.',
    });
  }
  const lure = getLure(latest.config.templateId);
  if (lure && lure.difficulty < 5 && f.clickRate < 0.12) {
    out.push({
      id: 'raise-difficulty',
      priority: 'Low',
      title: 'Raise the difficulty one step',
      detail: `Click rate is under 12% on a difficulty ${lure.difficulty} lure. Keep the challenge realistic by moving to difficulty ${lure.difficulty + 1}.`,
    });
  }
  return out;
}

/** The behavioural context a new campaign scheduled at `at` would see, given everything so far. */
export function contextAt(
  runs: readonly CampaignRun[],
  completions: readonly Completion[],
  optOuts: readonly OptOut[],
  at: string,
): SimContext {
  const t = Date.parse(at);
  const priorClicks = new Map<string, number>();
  let round = 0;
  for (const run of runs) {
    if (Date.parse(run.config.scheduledAt) >= t) continue;
    round++;
    const seen = new Set<string>();
    for (const e of run.result.events) {
      if (e.type === 'clicked' && !seen.has(e.staffId)) {
        seen.add(e.staffId);
        priorClicks.set(e.staffId, (priorClicks.get(e.staffId) ?? 0) + 1);
      }
    }
  }
  const trainingsCompleted = new Map<string, number>();
  for (const c of completions) {
    if (Date.parse(c.completedAt) < t)
      trainingsCompleted.set(c.staffId, (trainingsCompleted.get(c.staffId) ?? 0) + 1);
  }
  const excluded = new Set(optOuts.filter((o) => isOptOutActive(o, at)).map((o) => o.staffId));
  return { priorClicks, trainingsCompleted, excluded, programRound: round };
}
