import { generateUniqueCertificateId, type Certificate } from './certificate';
import { DEPARTMENTS, LOCATIONS, type Staff } from './org';
import { runProgram, type Completion, type OptOut } from './program';
import { rngFor } from './prng';
import type { CampaignConfig } from './simulate';

/** Fixed "today" for the seeded story, so every screenshot and test sees the same program. */
export const DEMO_NOW = '2026-12-30T15:00:00.000Z';
export const LESSON_ID = 'five-second-check';
export const LESSON_TITLE = 'The five-second check';

const base = {
  audience: { departments: [...DEPARTMENTS], locations: [...LOCATIONS] },
  landing: 'credential' as const,
  trainingId: LESSON_ID,
  seeded: true,
  hrSignoff: false,
};

export const SEED_CAMPAIGNS: CampaignConfig[] = [
  {
    ...base,
    id: 'c-2026-q1',
    name: 'Q1 2026 baseline: password expiry',
    templateId: 'password-expiry',
    scheduledAt: '2026-03-10T13:00:00.000Z',
    sendHour: 8,
    stagger: { batches: 4, windowMinutes: 120 },
    seed: 'q1-2026-2',
    createdAt: '2026-02-20T15:00:00.000Z',
    notes: 'Baseline campaign. Announced to leadership in advance, not to staff.',
  },
  {
    ...base,
    id: 'c-2026-q2',
    name: 'Q2 2026: shared coverage schedule',
    templateId: 'shared-document',
    scheduledAt: '2026-06-09T17:15:00.000Z',
    sendHour: 13,
    stagger: { batches: 6, windowMinutes: 240 },
    seed: 'q2-2026-12',
    createdAt: '2026-05-22T15:00:00.000Z',
  },
  {
    ...base,
    id: 'c-2026-q3',
    name: 'Q3 2026: missed voicemail',
    templateId: 'voicemail',
    scheduledAt: '2026-09-15T15:00:00.000Z',
    sendHour: 11,
    stagger: { batches: 6, windowMinutes: 300 },
    seed: 'q3-2026-4',
    createdAt: '2026-08-28T15:00:00.000Z',
  },
  {
    ...base,
    id: 'c-2026-q4',
    name: 'Q4 2026: EHR downtime notice',
    templateId: 'ehr-downtime',
    scheduledAt: '2026-12-08T15:00:00.000Z',
    sendHour: 10,
    stagger: { batches: 8, windowMinutes: 360 },
    seed: 'q4-2026-6',
    createdAt: '2026-11-20T15:00:00.000Z',
    notes: 'Harder lure on purpose: tests whether gains hold when the email is convincing.',
  },
];

/** Share of clickers who finish the micro lesson, per seeded campaign. Q4 is still in progress. */
const COMPLETION_RATE: Record<string, number> = {
  'c-2026-q1': 0.86,
  'c-2026-q2': 0.88,
  'c-2026-q3': 0.82,
  'c-2026-q4': 0.55,
};

export function seedOptOuts(roster: readonly Staff[]): OptOut[] {
  const byDept = (d: Staff['department'], n: number) => roster.filter((s) => s.department === d)[n] as Staff;
  return [
    {
      id: 'oo-1',
      staffId: byDept('Clinical', 14).id,
      reason: 'Leave',
      from: '2026-11-01T00:00:00.000Z',
      until: '2027-02-15T00:00:00.000Z',
    },
    {
      id: 'oo-2',
      staffId: byDept('Front Desk', 5).id,
      reason: 'Wellbeing',
      from: '2026-08-20T00:00:00.000Z',
      until: '2026-10-31T00:00:00.000Z',
    },
    {
      id: 'oo-3',
      staffId: byDept('Care Coordination', 3).id,
      reason: 'Accommodation',
      from: '2026-01-01T00:00:00.000Z',
      until: '2027-12-31T00:00:00.000Z',
    },
  ];
}

export interface SeedState {
  campaigns: CampaignConfig[];
  completions: Completion[];
  certificates: Certificate[];
  optOuts: OptOut[];
}

/**
 * Builds the seeded year. Campaigns are simulated one at a time; after each, a deterministic share
 * of clickers complete the lesson, which then feeds into the next campaign's behaviour.
 */
export function buildSeedState(roster: readonly Staff[]): SeedState {
  const optOuts = seedOptOuts(roster);
  const completions: Completion[] = [];
  const certificates: Certificate[] = [];
  const taken = new Set<string>();
  const byId = new Map(roster.map((s) => [s.id, s]));

  SEED_CAMPAIGNS.forEach((_, i) => {
    const runs = runProgram(roster, SEED_CAMPAIGNS.slice(0, i + 1), completions, optOuts, DEMO_NOW);
    const run = runs[runs.length - 1];
    if (!run) return;
    const share = COMPLETION_RATE[run.config.id] ?? 0.8;
    for (const enr of run.enrollments) {
      const rng = rngFor('completion', run.config.id, enr.staffId);
      if (rng() >= share) continue;
      const daysLater = 1 + rng() * 11;
      const completedAt = new Date(Date.parse(enr.assignedAt) + daysLater * 86_400_000).toISOString();
      if (Date.parse(completedAt) > Date.parse(DEMO_NOW)) continue;
      const score = rng() < 0.6 ? 100 : 80;
      const certificateId = generateUniqueCertificateId(
        { holderId: enr.staffId, lessonId: LESSON_ID, issuedAt: completedAt },
        (id) => taken.has(id),
      );
      taken.add(certificateId);
      const staff = byId.get(enr.staffId);
      completions.push({
        id: `cmp-${run.config.id}-${enr.staffId}`,
        staffId: enr.staffId,
        campaignId: run.config.id,
        completedAt,
        score,
        certificateId,
        source: 'seed',
      });
      certificates.push({
        id: certificateId,
        holderId: enr.staffId,
        holderName: staff?.name ?? enr.staffId,
        lessonId: LESSON_ID,
        lessonTitle: LESSON_TITLE,
        score,
        issuedAt: completedAt,
        campaignId: run.config.id,
      });
    }
  });
  return { campaigns: SEED_CAMPAIGNS.map((c) => ({ ...c })), completions, certificates, optOuts };
}
