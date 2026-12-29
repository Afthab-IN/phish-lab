import { describe, expect, it } from 'vitest';
import { buildRoster, DEPARTMENTS, LOCATIONS } from './org';
import {
  EVENT_ORDER,
  forecastCampaign,
  selectAudience,
  simulateCampaign,
  snapshotAt,
  toWorkingHours,
  WORKDAY_END_HOUR,
  WORKDAY_START_HOUR,
  type CampaignConfig,
  type SimContext,
} from './simulate';
import { computeFunnel } from './funnel';

const roster = buildRoster();
const ctx: SimContext = {
  priorClicks: new Map(),
  trainingsCompleted: new Map(),
  excluded: new Set(),
  programRound: 0,
};
const config: CampaignConfig = {
  id: 'c-test',
  name: 'Test',
  templateId: 'password-expiry',
  audience: { departments: [...DEPARTMENTS], locations: [...LOCATIONS] },
  scheduledAt: '2026-03-10T14:00:00.000Z',
  sendHour: 9,
  stagger: { batches: 4, windowMinutes: 120 },
  landing: 'credential',
  trainingId: 'five-second-check',
  seed: 'test-seed',
  seeded: false,
  createdAt: '2026-03-01T00:00:00.000Z',
};

describe('simulateCampaign', () => {
  it('is deterministic for the same seed', () => {
    expect(simulateCampaign(config, roster, ctx)).toEqual(simulateCampaign(config, roster, ctx));
  });

  it('changes with the seed', () => {
    const a = simulateCampaign(config, roster, ctx);
    const b = simulateCampaign({ ...config, seed: 'other' }, roster, ctx);
    expect(a.events).not.toEqual(b.events);
  });

  it('delivers to everyone in scope exactly once, in stagger batches', () => {
    const r = simulateCampaign(config, roster, ctx);
    expect(r.recipients).toHaveLength(roster.length);
    const delivered = r.events.filter((e) => e.type === 'delivered');
    expect(new Set(delivered.map((e) => e.staffId)).size).toBe(roster.length);
    expect(delivered).toHaveLength(roster.length);
    // Each batch lands within a couple of minutes of its slot (mail servers are not instant).
    const slot = config.stagger.windowMinutes / (config.stagger.batches - 1);
    const batchesSeen = new Set(delivered.map((e) => Math.floor(e.t / slot)));
    expect(batchesSeen.size).toBe(config.stagger.batches);
    for (const e of delivered) {
      expect(e.t % slot).toBeLessThan(2);
      expect(e.t).toBeLessThanOrEqual(config.stagger.windowMinutes + 2);
    }
  });

  it('respects causality for every person: deliver, open, click, submit', () => {
    const r = simulateCampaign(config, roster, ctx);
    const byPerson = new Map<string, Map<string, number>>();
    for (const e of r.events) {
      const m = byPerson.get(e.staffId) ?? new Map<string, number>();
      expect(m.has(e.type)).toBe(false); // each event type at most once per person
      m.set(e.type, e.t);
      byPerson.set(e.staffId, m);
    }
    for (const m of byPerson.values()) {
      const d = m.get('delivered')!;
      const o = m.get('opened');
      const c = m.get('clicked');
      const s = m.get('submitted');
      const rep = m.get('reported');
      if (o !== undefined) expect(o).toBeGreaterThanOrEqual(d);
      if (c !== undefined) expect(o).toBeDefined();
      if (c !== undefined) expect(c).toBeGreaterThanOrEqual(o!);
      if (s !== undefined) expect(c).toBeDefined();
      if (s !== undefined) expect(s).toBeGreaterThanOrEqual(c!);
      if (rep !== undefined) expect(o).toBeDefined();
      if (rep !== undefined) expect(rep).toBeGreaterThanOrEqual(o!);
    }
  });

  it('sorts events by time and only uses known event types', () => {
    const r = simulateCampaign(config, roster, ctx);
    for (let i = 1; i < r.events.length; i++)
      expect(r.events[i]!.t).toBeGreaterThanOrEqual(r.events[i - 1]!.t);
    for (const e of r.events) expect(EVENT_ORDER).toContain(e.type);
  });

  it('never records a submission for a click-only landing page', () => {
    const r = simulateCampaign({ ...config, templateId: 'parcel', landing: 'click-only' }, roster, ctx);
    expect(r.events.some((e) => e.type === 'submitted')).toBe(false);
  });

  it('excludes opted-out staff from the audience', () => {
    const excluded = new Set([roster[0]!.id, roster[1]!.id]);
    const r = simulateCampaign(config, roster, { ...ctx, excluded });
    expect(r.excludedCount).toBe(2);
    expect(r.recipients).not.toContain(roster[0]!.id);
    expect(r.events.some((e) => excluded.has(e.staffId))).toBe(false);
  });

  it('audience filters by department and location', () => {
    const { recipients } = selectAudience(
      { ...config, audience: { departments: ['IT'], locations: [...LOCATIONS] } },
      roster,
      new Set(),
    );
    expect(recipients.length).toBe(3);
    expect(recipients.every((s) => s.department === 'IT')).toBe(true);
  });

  it('throws on an unknown template', () => {
    expect(() => simulateCampaign({ ...config, templateId: 'nope' }, roster, ctx)).toThrow();
  });

  it('lands near the model forecast on average', () => {
    const forecast = forecastCampaign(config, roster, ctx);
    let clicks = 0;
    const runs = 40;
    for (let i = 0; i < runs; i++)
      clicks += computeFunnel(simulateCampaign({ ...config, seed: `f-${i}` }, roster, ctx)).clicked;
    const mean = clicks / runs;
    expect(Math.abs(mean - forecast.expectedClicks)).toBeLessThan(forecast.expectedClicks * 0.25 + 2);
  });

  it('training and history change outcomes in the expected direction', () => {
    const trained = new Map(roster.map((s) => [s.id, 1]));
    const sum = (c: SimContext) => {
      let clicks = 0;
      for (let i = 0; i < 20; i++)
        clicks += computeFunnel(simulateCampaign({ ...config, seed: `t-${i}` }, roster, c)).clicked;
      return clicks;
    };
    expect(sum({ ...ctx, trainingsCompleted: trained })).toBeLessThan(sum(ctx));
  });
});

describe('toWorkingHours', () => {
  it('leaves daytime actions alone', () => {
    expect(toWorkingHours(60, 9, 0.5)).toBe(60);
  });

  it('moves evening actions to the next morning', () => {
    // Sent at 9 AM; 12 hours later is 9 PM, which moves to 7 AM to 8:30 AM next day.
    const t = toWorkingHours(12 * 60, 9, 0);
    const clock = (9 * 60 + t) % 1440;
    expect(clock).toBe(WORKDAY_START_HOUR * 60);
    expect(t).toBeGreaterThan(12 * 60);
  });

  it('moves early morning actions later the same day', () => {
    const t = toWorkingHours(20 * 60, 9, 1); // 5 AM next day
    const clock = (9 * 60 + t) % 1440;
    expect(clock).toBe(WORKDAY_START_HOUR * 60 + 90);
  });

  it('never moves an action earlier', () => {
    for (let m = 0; m < 3 * 1440; m += 37) {
      expect(toWorkingHours(m, 10, 0.3)).toBeGreaterThanOrEqual(m);
      const clock = (10 * 60 + toWorkingHours(m, 10, 0.3)) % 1440;
      expect(clock >= WORKDAY_START_HOUR * 60 && clock < WORKDAY_END_HOUR * 60).toBe(true);
    }
  });
});

describe('snapshotAt', () => {
  it('counts grow over time and match the final funnel at the end', () => {
    const r = simulateCampaign(config, roster, ctx);
    const early = snapshotAt(r, 30).counts;
    const end = snapshotAt(r, Number.POSITIVE_INFINITY).counts;
    for (const k of EVENT_ORDER) expect(early[k]).toBeLessThanOrEqual(end[k]);
    const f = computeFunnel(r);
    expect(end.delivered).toBe(f.sent);
    expect(end.clicked).toBe(f.clicked);
    expect(end.reported).toBe(f.reported);
  });

  it('shows everyone as queued before the first send', () => {
    const r = simulateCampaign(config, roster, ctx);
    const { state } = snapshotAt(r, -1);
    expect([...state.values()].every((s) => s === 'queued')).toBe(true);
  });
});
