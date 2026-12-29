import { createContext, useContext } from 'react';
import type { Certificate } from '../domain/certificate';
import type { Staff } from '../domain/org';
import type { CampaignRun, Completion, OptOut } from '../domain/program';
import { DEMO_NOW } from '../domain/seed';
import type { CampaignConfig } from '../domain/simulate';

export interface ProgramState {
  roster: Staff[];
  staffById: Map<string, Staff>;
  campaigns: CampaignConfig[];
  completions: Completion[];
  certificates: Certificate[];
  optOuts: OptOut[];
  runs: CampaignRun[];
  /** The demo clock: the later of the seeded "today" and the real one. */
  now: string;
}

export type Status =
  { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; state: ProgramState };

export const ProgramCtx = createContext<Status>({ kind: 'loading' });

export function demoNow(): string {
  const real = new Date().toISOString();
  return real > DEMO_NOW ? real : DEMO_NOW;
}

export function useProgramStatus(): Status {
  return useContext(ProgramCtx);
}

/** For components rendered inside <Ready>, where the state is guaranteed. */
export function useProgram(): ProgramState {
  const s = useContext(ProgramCtx);
  if (s.kind !== 'ready') throw new Error('useProgram used before data was ready');
  return s.state;
}
