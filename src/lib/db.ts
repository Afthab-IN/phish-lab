import Dexie, { type EntityTable } from 'dexie';
import type { Certificate } from '../domain/certificate';
import { buildRoster } from '../domain/org';
import type { Completion, OptOut } from '../domain/program';
import { buildSeedState } from '../domain/seed';
import type { CampaignConfig } from '../domain/simulate';

export interface AuditEntry {
  seq?: number;
  at: string;
  action:
    | 'names-revealed'
    | 'names-hidden'
    | 'campaign-launched'
    | 'campaign-deleted'
    | 'opt-out-added'
    | 'opt-out-removed'
    | 'lesson-completed'
    | 'export'
    | 'demo-reset';
  detail: string;
}

export interface TryAttempt {
  seq?: number;
  at: string;
  score: number;
  max: number;
  caught: number;
  fellFor: number;
}

export interface MetaRow {
  key: string;
  value: string;
}

/** Bump when the seed changes shape so returning visitors get the new story. */
export const SEED_VERSION = '1';

class PhishLabDb extends Dexie {
  campaigns!: EntityTable<CampaignConfig, 'id'>;
  completions!: EntityTable<Completion, 'id'>;
  certificates!: EntityTable<Certificate, 'id'>;
  optOuts!: EntityTable<OptOut, 'id'>;
  audit!: EntityTable<AuditEntry, 'seq'>;
  attempts!: EntityTable<TryAttempt, 'seq'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor() {
    super('phish-lab');
    this.version(1).stores({
      campaigns: 'id, scheduledAt',
      completions: 'id, staffId, campaignId',
      certificates: 'id, holderId',
      optOuts: 'id, staffId',
      audit: '++seq, at',
      attempts: '++seq, at',
      meta: 'key',
    });
  }
}

export const db = new PhishLabDb();
export const ROSTER = buildRoster();

async function writeSeed() {
  const seed = buildSeedState(ROSTER);
  await db.transaction(
    'rw',
    [db.campaigns, db.completions, db.certificates, db.optOuts, db.audit, db.attempts, db.meta],
    async () => {
      await Promise.all([
        db.campaigns.clear(),
        db.completions.clear(),
        db.certificates.clear(),
        db.optOuts.clear(),
        db.audit.clear(),
        db.attempts.clear(),
      ]);
      await db.campaigns.bulkPut(seed.campaigns);
      await db.completions.bulkPut(seed.completions);
      await db.certificates.bulkPut(seed.certificates);
      await db.optOuts.bulkPut(seed.optOuts);
      await db.meta.put({ key: 'seedVersion', value: SEED_VERSION });
    },
  );
}

let seeding: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    const v = await db.meta.get('seedVersion');
    if (v?.value !== SEED_VERSION) await writeSeed();
  })();
  return seeding;
}

export async function resetDemo(): Promise<void> {
  await writeSeed();
  await db.meta.delete('tourDismissed');
  await logAudit('demo-reset', 'Demo data reset to the seeded 2026 program.');
}

export async function logAudit(action: AuditEntry['action'], detail: string): Promise<void> {
  await db.audit.add({ at: new Date().toISOString(), action, detail });
}

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}
