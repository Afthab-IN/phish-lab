import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { runProgram } from '../domain/program';
import { db, ensureSeeded, ROSTER } from './db';
import { demoNow, ProgramCtx, type Status } from './program-store';

export function ProgramProvider({ children }: { children: ReactNode }) {
  const [seeded, setSeeded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ensureSeeded()
      .then(() => setSeeded(true))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not open browser storage.'));
  }, []);

  const data = useLiveQuery(async () => {
    if (!seeded) return undefined;
    const [campaigns, completions, certificates, optOuts] = await Promise.all([
      db.campaigns.toArray(),
      db.completions.toArray(),
      db.certificates.toArray(),
      db.optOuts.toArray(),
    ]);
    return { campaigns, completions, certificates, optOuts };
  }, [seeded]);

  const status = useMemo<Status>(() => {
    if (error) return { kind: 'error', message: error };
    if (!data) return { kind: 'loading' };
    const now = demoNow();
    const runs = runProgram(ROSTER, data.campaigns, data.completions, data.optOuts, now);
    return {
      kind: 'ready',
      state: { roster: ROSTER, staffById: new Map(ROSTER.map((s) => [s.id, s])), ...data, runs, now },
    };
  }, [data, error]);

  return <ProgramCtx.Provider value={status}>{children}</ProgramCtx.Provider>;
}
