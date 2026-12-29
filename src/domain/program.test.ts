import { describe, expect, it } from 'vitest';
import { generateCertificateId, parseCertificateId } from './certificate';
import { buildRoster, DEPARTMENTS, HEADCOUNT, pseudonymFor } from './org';
import {
  departmentStats,
  isOptOutActive,
  MIN_GROUP_SIZE,
  recommendations,
  repeatClickers,
  runProgram,
  trainingCompletion,
} from './program';
import { buildSeedState, DEMO_NOW, SEED_CAMPAIGNS } from './seed';

const roster = buildRoster();
const seed = buildSeedState(roster);
const runs = runProgram(roster, seed.campaigns, seed.completions, seed.optOuts, DEMO_NOW);

describe('roster', () => {
  it('has 162 staff with the documented head counts and unique names, ids and emails', () => {
    expect(roster).toHaveLength(162);
    for (const d of DEPARTMENTS) expect(roster.filter((s) => s.department === d)).toHaveLength(HEADCOUNT[d]);
    expect(new Set(roster.map((s) => s.id)).size).toBe(162);
    expect(new Set(roster.map((s) => s.name)).size).toBe(162);
    expect(new Set(roster.map((s) => s.email)).size).toBe(162);
    for (const s of roster) expect(s.email.endsWith('@cedarlinehealth.example')).toBe(true);
  });

  it('is deterministic', () => {
    expect(buildRoster()).toEqual(roster);
  });

  it('gives stable, mostly unique pseudonyms', () => {
    expect(pseudonymFor('s-001')).toBe(pseudonymFor('s-001'));
    expect(new Set(roster.map((s) => pseudonymFor(s.id))).size).toBeGreaterThan(155);
  });
});

describe('seeded program year', () => {
  it('is deterministic end to end', () => {
    expect(buildSeedState(roster)).toEqual(seed);
  });

  it('runs four quarterly campaigns in date order', () => {
    expect(runs.map((r) => r.config.id)).toEqual(['c-2026-q1', 'c-2026-q2', 'c-2026-q3', 'c-2026-q4']);
    expect(SEED_CAMPAIGNS).toHaveLength(4);
  });

  it('tells an improving story: fewer clicks, more reports, lower risk', () => {
    const first = runs[0]!;
    const last = runs.at(-1)!;
    expect(last.funnel.clickRate).toBeLessThan(first.funnel.clickRate);
    expect(last.funnel.reportRate).toBeGreaterThan(first.funnel.reportRate);
    expect(last.risk.score).toBeLessThan(first.risk.score);
    for (let i = 1; i < runs.length; i++)
      expect(runs[i]!.funnel.reportRate).toBeGreaterThan(runs[i - 1]!.funnel.reportRate);
  });

  it('enrols every clicker exactly once per campaign', () => {
    for (const run of runs) {
      const clickers = new Set(run.result.events.filter((e) => e.type === 'clicked').map((e) => e.staffId));
      expect(new Set(run.enrollments.map((e) => e.staffId))).toEqual(clickers);
    }
  });

  it('only completes lessons that were assigned, after assignment and before today', () => {
    const assigned = new Map(
      runs.flatMap((r) => r.enrollments.map((e) => [`${e.campaignId}|${e.staffId}`, e])),
    );
    for (const c of seed.completions) {
      const enr = assigned.get(`${c.campaignId}|${c.staffId}`);
      expect(enr).toBeDefined();
      expect(Date.parse(c.completedAt)).toBeGreaterThan(Date.parse(enr!.assignedAt));
      expect(Date.parse(c.completedAt)).toBeLessThanOrEqual(Date.parse(DEMO_NOW));
    }
    const t = trainingCompletion(runs);
    expect(t.completed).toBe(seed.completions.length);
    expect(t.rate).toBeGreaterThan(0.6);
  });

  it('issues one valid, unique certificate per completion', () => {
    expect(seed.certificates).toHaveLength(seed.completions.length);
    expect(new Set(seed.certificates.map((c) => c.id)).size).toBe(seed.certificates.length);
    for (const c of seed.certificates) expect(parseCertificateId(c.id)).toEqual({ ok: true, id: c.id });
    expect(generateCertificateId({ holderId: 'x', lessonId: 'y', issuedAt: DEMO_NOW })).toMatch(/^PL-/);
  });

  it('never sends a simulation to someone with an active opt-out', () => {
    for (const run of runs) {
      const active = new Set(
        seed.optOuts.filter((o) => isOptOutActive(o, run.config.scheduledAt)).map((o) => o.staffId),
      );
      for (const id of run.result.recipients) expect(active.has(id)).toBe(false);
    }
  });

  it('suppresses groups below the minimum size', () => {
    const stats = departmentStats(runs.at(-1)!, roster);
    const it_ = stats.find((s) => s.key === 'IT')!;
    expect(it_.sent).toBeLessThan(MIN_GROUP_SIZE);
    expect(it_.suppressed).toBe(true);
    for (const s of stats) if (s.sent >= MIN_GROUP_SIZE) expect(s.suppressed).toBe(false);
  });

  it('finds repeat clickers who clicked in two or more campaigns', () => {
    const rc = repeatClickers(runs, seed.completions);
    expect(rc.length).toBeGreaterThan(5);
    for (const r of rc) {
      expect(r.clicks).toBeGreaterThanOrEqual(2);
      expect(new Set(r.campaigns).size).toBe(r.clicks);
    }
  });

  it('turns the numbers into prioritised recommendations', () => {
    const recs = recommendations(runs, roster, seed.completions);
    expect(recs.length).toBeGreaterThanOrEqual(3);
    expect(new Set(recs.map((r) => r.id)).size).toBe(recs.length);
    expect(recommendations([], roster, [])).toEqual([]);
  });

  it('a campaign added later sees the history of the earlier ones', () => {
    const extra = {
      ...SEED_CAMPAIGNS[0]!,
      id: 'c-extra',
      scheduledAt: '2027-03-09T14:00:00.000Z',
      seed: 'extra',
    };
    const withExtra = runProgram(
      roster,
      [...seed.campaigns, extra],
      seed.completions,
      seed.optOuts,
      DEMO_NOW,
    );
    expect(withExtra.slice(0, 4).map((r) => r.funnel)).toEqual(runs.map((r) => r.funnel));
    expect(withExtra.at(-1)!.round).toBe(4);
  });
});
