import { DEPT_PROFILE, personalSusceptibility, recipientOdds } from './behavior';
import { getLure, type LandingKind } from './lures';
import type { Department, Location, Staff } from './org';
import { expDelay, rngFor, shuffle } from './prng';

export type EventType = 'delivered' | 'opened' | 'clicked' | 'submitted' | 'reported';
export const EVENT_ORDER: readonly EventType[] = ['delivered', 'opened', 'clicked', 'submitted', 'reported'];

export interface SimEvent {
  /** Minutes since the first send. */
  t: number;
  staffId: string;
  type: EventType;
}

export interface CampaignConfig {
  id: string;
  name: string;
  templateId: string;
  audience: { departments: Department[]; locations: Location[] };
  /** ISO date-time of the first send (local clinic time is implied by sendHour). */
  scheduledAt: string;
  sendHour: number;
  stagger: { batches: number; windowMinutes: number };
  landing: LandingKind;
  trainingId: string;
  seed: string;
  seeded: boolean;
  createdAt: string;
  hrSignoff?: boolean;
  notes?: string;
}

export interface SimContext {
  /** Earlier campaigns each person clicked in. */
  priorClicks: ReadonlyMap<string, number>;
  /** Micro lessons each person completed before this campaign. */
  trainingsCompleted: ReadonlyMap<string, number>;
  /** People excluded from this campaign (active opt-outs). */
  excluded: ReadonlySet<string>;
  programRound: number;
}

export interface SimResult {
  recipients: string[];
  excludedCount: number;
  events: SimEvent[];
  /** Minutes from first send to the last event. */
  durationMinutes: number;
}

export const OBSERVATION_WINDOW_MINUTES = 72 * 60;

export function selectAudience(
  config: CampaignConfig,
  roster: readonly Staff[],
  excluded: ReadonlySet<string>,
) {
  const depts = new Set(config.audience.departments);
  const locs = new Set(config.audience.locations);
  const inScope = roster.filter((s) => depts.has(s.department) && locs.has(s.location));
  return {
    recipients: inScope.filter((s) => !excluded.has(s.id)),
    excludedCount: inScope.filter((s) => excluded.has(s.id)).length,
  };
}

/**
 * Runs one campaign through the behavioural model. Pure: the same config, roster and context
 * always produce identical events, because every random draw is keyed by campaign seed and staff id.
 */
export function simulateCampaign(
  config: CampaignConfig,
  roster: readonly Staff[],
  ctx: SimContext,
): SimResult {
  const lure = getLure(config.templateId);
  if (!lure) throw new Error(`Unknown template ${config.templateId}`);
  const { recipients, excludedCount } = selectAudience(config, roster, ctx.excluded);

  const batches = Math.max(1, Math.floor(config.stagger.batches));
  const windowMinutes = Math.max(0, config.stagger.windowMinutes);
  const order = shuffle(rngFor(config.seed, 'send-order'), recipients);
  const slot = windowMinutes === 0 || batches === 1 ? 0 : windowMinutes / (batches - 1);

  const events: SimEvent[] = [];
  order.forEach((staff, i) => {
    const rng = rngFor(config.seed, staff.id);
    const batch = i % batches;
    const sendT = batch * slot;
    // Send hour shifts with the stagger, which changes the time-of-day multiplier per batch.
    const sendHour = config.sendHour + sendT / 60;
    const odds = recipientOdds({
      department: staff.department,
      difficulty: lure.difficulty,
      sendHour,
      priorClicks: ctx.priorClicks.get(staff.id) ?? 0,
      trainingsCompleted: ctx.trainingsCompleted.get(staff.id) ?? 0,
      programRound: ctx.programRound,
      susceptibility: personalSusceptibility(staff.id),
    });

    // Draw every random number up front, in a fixed order, so changing one branch never
    // shifts the draws for another.
    const rDeliver = rng();
    const rOpen = rng();
    const rClick = rng();
    const rSubmit = rng();
    const rReport = rng();
    const dOpen = expDelay(
      rng,
      DEPT_PROFILE[staff.department].openMeanMinutes,
      OBSERVATION_WINDOW_MINUTES * 0.8,
    );
    const dClick = 0.3 + expDelay(rng, 3, 90);
    const dSubmit = 0.4 + expDelay(rng, 1.2, 20);
    const dReport = 0.5 + expDelay(rng, 7, 300);
    const dLateReport = 2 + expDelay(rng, 25, 900);
    const rDefer = rng();

    const delivered = sendT + 0.2 + rDeliver * 1.3;
    events.push({ t: round2(delivered), staffId: staff.id, type: 'delivered' });
    if (rOpen >= odds.open) return;
    const opened = toWorkingHours(delivered + dOpen, config.sendHour, rDefer);
    events.push({ t: round2(opened), staffId: staff.id, type: 'opened' });

    const clicked = rClick < odds.clickGivenOpen;
    let last = opened;
    if (clicked) {
      last = opened + dClick;
      events.push({ t: round2(last), staffId: staff.id, type: 'clicked' });
      if (config.landing !== 'click-only' && rSubmit < odds.submitGivenClick) {
        last = last + dSubmit;
        events.push({ t: round2(last), staffId: staff.id, type: 'submitted' });
      }
    }
    // Clickers sometimes realise and report afterwards; non-clickers report at the full rate.
    const reportOdds = clicked ? odds.reportGivenOpen * 0.5 : odds.reportGivenOpen;
    if (rReport < reportOdds) {
      const reported = toWorkingHours(
        clicked ? last + dLateReport : opened + dReport,
        config.sendHour,
        rDefer,
      );
      if (reported <= OBSERVATION_WINDOW_MINUTES) {
        events.push({ t: round2(reported), staffId: staff.id, type: 'reported' });
      }
    }
  });

  const kept = events.filter((e) => e.t <= OBSERVATION_WINDOW_MINUTES);
  kept.sort((a, b) => a.t - b.t || EVENT_ORDER.indexOf(a.type) - EVENT_ORDER.indexOf(b.type));
  return {
    recipients: recipients.map((s) => s.id),
    excludedCount,
    events: kept,
    durationMinutes: kept.length ? (kept[kept.length - 1] as SimEvent).t : 0,
  };
}

export const WORKDAY_START_HOUR = 7;
export const WORKDAY_END_HOUR = 19;

/**
 * People read work email during the working day. An action that would land overnight is moved to
 * the next morning, spread over the first 90 minutes. `t` is minutes after the first send.
 */
export function toWorkingHours(t: number, sendHour: number, r: number): number {
  const clock = sendHour * 60 + t;
  const day = Math.floor(clock / 1440);
  const inDay = clock - day * 1440;
  const start = WORKDAY_START_HOUR * 60;
  const end = WORKDAY_END_HOUR * 60;
  if (inDay >= start && inDay < end) return t;
  const nextDay = inDay >= end ? day + 1 : day;
  return nextDay * 1440 + start + r * 90 - sendHour * 60;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Furthest stage each recipient has reached by minute t, plus stage counts. Drives the time-lapse. */
export function snapshotAt(result: SimResult, t: number) {
  const reached = new Map<string, Set<EventType>>();
  for (const e of result.events) {
    if (e.t > t) break;
    let s = reached.get(e.staffId);
    if (!s) {
      s = new Set();
      reached.set(e.staffId, s);
    }
    s.add(e.type);
  }
  const counts: Record<EventType, number> = {
    delivered: 0,
    opened: 0,
    clicked: 0,
    submitted: 0,
    reported: 0,
  };
  const state = new Map<string, EventType | 'queued'>();
  for (const id of result.recipients) {
    const s = reached.get(id);
    if (!s) {
      state.set(id, 'queued');
      continue;
    }
    for (const type of EVENT_ORDER) if (s.has(type)) counts[type]++;
    // Reported wins over clicked for display: it is the behaviour we want to see.
    const display: EventType = s.has('reported')
      ? 'reported'
      : s.has('submitted')
        ? 'submitted'
        : s.has('clicked')
          ? 'clicked'
          : s.has('opened')
            ? 'opened'
            : 'delivered';
    state.set(id, display);
  }
  return { counts, state };
}

export interface Forecast {
  recipients: number;
  excluded: number;
  expectedOpens: number;
  expectedClicks: number;
  expectedSubmits: number;
  expectedReports: number;
}

/** Expected values from the same model the simulation samples from. Used to preview a campaign. */
export function forecastCampaign(
  config: CampaignConfig,
  roster: readonly Staff[],
  ctx: SimContext,
): Forecast {
  const lure = getLure(config.templateId);
  if (!lure) throw new Error(`Unknown template ${config.templateId}`);
  const { recipients, excludedCount } = selectAudience(config, roster, ctx.excluded);
  let opens = 0;
  let clicks = 0;
  let submits = 0;
  let reports = 0;
  for (const s of recipients) {
    const o = recipientOdds({
      department: s.department,
      difficulty: lure.difficulty,
      sendHour: config.sendHour,
      priorClicks: ctx.priorClicks.get(s.id) ?? 0,
      trainingsCompleted: ctx.trainingsCompleted.get(s.id) ?? 0,
      programRound: ctx.programRound,
      susceptibility: personalSusceptibility(s.id),
    });
    const click = o.open * o.clickGivenOpen;
    opens += o.open;
    clicks += click;
    if (config.landing !== 'click-only') submits += click * o.submitGivenClick;
    reports +=
      o.open * ((1 - o.clickGivenOpen) * o.reportGivenOpen + o.clickGivenOpen * o.reportGivenOpen * 0.5);
  }
  return {
    recipients: recipients.length,
    excluded: excludedCount,
    expectedOpens: opens,
    expectedClicks: clicks,
    expectedSubmits: submits,
    expectedReports: reports,
  };
}
