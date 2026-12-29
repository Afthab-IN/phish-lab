import { Trash } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Riso } from '../components/Riso';
import { Scribble } from '../components/Marks';
import { isOptOutActive, type OptOutReason } from '../domain/program';
import { db, logAudit } from '../lib/db';
import { fmtDate, fmtDateTime } from '../lib/format';
import { newOptOutId } from '../lib/ids';
import { useProgram } from '../lib/program-store';

const RULES: { title: string; body: string }[] = [
  {
    title: 'Passwords are never stored, or even read',
    body: 'The lookalike sign-in page has a password box with no name and no code that reads it. Submitting records one fact: "this person submitted". The form is cleared before anything else runs.',
  },
  {
    title: 'No public shaming',
    body: 'No leaderboards of clickers, no names in all-staff emails, no "wall of shame". Results are reported as department and clinic aggregates, with groups under five people hidden.',
  },
  {
    title: 'Leadership is tested too',
    body: 'Executives and clinic managers receive every campaign. The pre-flight check warns if Leadership is left out, and their results sit in the same heat map as everyone else.',
  },
  {
    title: 'Opt-outs for people under stress',
    body: 'Staff on leave, recently bereaved, or with an accommodation are excluded automatically for a set period. Only the category is recorded, never the personal detail.',
  },
  {
    title: 'HR does not get individual click data by default',
    body: 'Individual results are pseudonymous. Revealing names requires a written reason, which is logged. A click is a training need, never a disciplinary record.',
  },
  {
    title: 'Every click becomes a lesson, not a mark',
    body: 'Clickers get a private three minute lesson straight away. Reporting, even after clicking, is always thanked.',
  },
  {
    title: 'Lures that exploit real distress need sign-off',
    body: 'Templates about pay, benefits or job security need HR approval and never run during the real event they imitate. Nothing about layoffs, illness or emergencies.',
  },
  {
    title: 'Announced as a program, not as a campaign',
    body: 'All staff know simulations happen during the year and why. They do not know when. Leadership approves each campaign in advance.',
  },
];

const DATA_ROWS: [string, string, string][] = [
  [
    'That an email was delivered, opened, clicked, submitted or reported',
    'Yes, with a timestamp',
    'Program owner',
  ],
  ['What was typed into a lookalike page', 'Never collected', 'Nobody'],
  ['Department and clinic results', 'Aggregated, groups under 5 hidden', 'Leadership, auditors'],
  ['Individual results', 'Pseudonymous by default', 'Program owner; names only with a logged reason'],
  ['Opt-out reason', 'Category only (Leave, Wellbeing, Accommodation)', 'Program owner'],
  ['Lesson completion and certificate', 'Yes', 'The person, their manager, auditors'],
];

export default function Ethics() {
  const { optOuts, roster, staffById, now } = useProgram();
  const audit = useLiveQuery(() => db.audit.orderBy('seq').reverse().limit(25).toArray(), []);
  const [staffId, setStaffId] = useState('');
  const [reason, setReason] = useState<OptOutReason>('Wellbeing');
  const [until, setUntil] = useState('2027-03-31');
  const [err, setErr] = useState('');

  async function addOptOut(e: FormEvent) {
    e.preventDefault();
    if (!staffId) return setErr('Choose a person.');
    if (!until || Number.isNaN(Date.parse(until))) return setErr('Choose an end date.');
    if (Date.parse(`${until}T23:59:59Z`) < Date.parse(now))
      return setErr('The end date must be in the future.');
    if (optOuts.some((o) => o.staffId === staffId && isOptOutActive(o, now)))
      return setErr('That person already has an active opt-out.');
    setErr('');
    await db.optOuts.add({ id: newOptOutId(), staffId, reason, from: now, until: `${until}T23:59:59.000Z` });
    await logAudit(
      'opt-out-added',
      `${staffById.get(staffId)?.pseudonym} opted out (${reason}) until ${until}.`,
    );
    setStaffId('');
  }

  async function removeOptOut(id: string) {
    const o = optOuts.find((x) => x.id === id);
    await db.optOuts.delete(id);
    if (o)
      await logAudit('opt-out-removed', `Opt-out for ${staffById.get(o.staffId)?.pseudonym} ended early.`);
  }

  return (
    <div className="stack" data-gap="lg">
      <header className="page-head">
        <div>
          <Riso>Ethics and safety</Riso>
          <p className="page-head__sub">
            A phishing program only works if staff trust it. These are the rules Phish Lab enforces in code,
            not just in a policy document.
          </p>
        </div>
      </header>

      <ol className="rules">
        {RULES.map((r, i) => (
          <li key={r.title} className="rule">
            <span className="rule__n num">{String(i + 1).padStart(2, '0')}</span>
            <div>
              <h2>{r.title}</h2>
              <p>{r.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="sheet" aria-labelledby="data-title">
        <h2 id="data-title">
          What is collected, and who sees it
          <Scribble seed="data" className="heading-scribble" />
        </h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Data</th>
                <th>Collected</th>
                <th>Who can see it</th>
              </tr>
            </thead>
            <tbody>
              {DATA_ROWS.map(([a, b, c]) => (
                <tr key={a}>
                  <td>{a}</td>
                  <td>{b}</td>
                  <td>{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid-2">
        <section className="sheet sheet--blue" aria-labelledby="oo-title">
          <h2 id="oo-title">Opt-out register</h2>
          <p className="small">Active opt-outs are skipped by every campaign scheduled inside their dates.</p>
          <ul className="optouts">
            {optOuts.length === 0 && <li className="muted small">No opt-outs recorded.</li>}
            {optOuts.map((o) => {
              const s = staffById.get(o.staffId);
              const active = isOptOutActive(o, now);
              return (
                <li key={o.id} className="optout">
                  <div>
                    <span className="mono">{s?.pseudonym}</span>{' '}
                    <span className="small muted">{s?.department}</span>
                    <div className="small">
                      <span className="tag tag--blue">{o.reason}</span> {fmtDate(o.from)} to{' '}
                      {fmtDate(o.until)}{' '}
                      {active ? <strong>active</strong> : <span className="muted">ended</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={() => void removeOptOut(o.id)}
                    aria-label={`Remove opt-out for ${s?.pseudonym}`}
                  >
                    <Trash size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          <form className="optout-form" onSubmit={addOptOut}>
            <div className="field">
              <label htmlFor="oo-staff">Person</label>
              <select id="oo-staff" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                <option value="">Choose...</option>
                {roster.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.pseudonym} ({s.department})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="oo-reason">Category</label>
              <select
                id="oo-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as OptOutReason)}
              >
                <option>Leave</option>
                <option>Wellbeing</option>
                <option>Accommodation</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="oo-until">Until</label>
              <input id="oo-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </div>
            <button type="submit" className="btn">
              Add opt-out
            </button>
            {err && (
              <p className="field-error" role="alert">
                {err}
              </p>
            )}
          </form>
        </section>

        <section className="sheet" id="audit" aria-labelledby="audit-title">
          <h2 id="audit-title">Audit log</h2>
          <p className="small">Name reveals, exports, launches and opt-out changes made in this browser.</p>
          {!audit || audit.length === 0 ? (
            <p className="empty-inline">
              Nothing logged yet. Try revealing repeat clicker names on the Analytics page: it asks for a
              reason and records it here.
            </p>
          ) : (
            <ol className="audit">
              {audit.map((a) => (
                <li key={a.seq}>
                  <span className="num small muted">{fmtDateTime(a.at)}</span>
                  <span className="tag tag--ink">{a.action}</span>
                  <span className="small">{a.detail}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
