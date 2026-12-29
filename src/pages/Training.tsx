import { ArrowRight, Certificate as CertIcon } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Riso } from '../components/Riso';
import { PASS_MARK, QUESTIONS_PER_QUIZ } from '../domain/quiz';
import { LESSON_TITLE } from '../domain/seed';
import { fmtDate, quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

type Filter = 'outstanding' | 'completed' | 'all';

export default function Training() {
  const { runs, staffById, certificates } = useProgram();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('outstanding');
  const [campaign, setCampaign] = useState('all');
  const [certInput, setCertInput] = useState('');

  const all = runs.flatMap((r) => r.enrollments.map((e) => ({ e, run: r })));
  const completed = all.filter(({ e }) => e.status === 'completed');
  const overdue = all.filter(({ e }) => e.status === 'overdue');
  const visitorCerts = certificates.filter((c) => c.holderId === 'visitor');

  const rows = all
    .filter(({ e }) =>
      filter === 'all' ? true : filter === 'completed' ? e.status === 'completed' : e.status !== 'completed',
    )
    .filter(({ run }) => campaign === 'all' || run.config.id === campaign)
    .sort((a, b) => b.e.assignedAt.localeCompare(a.e.assignedAt));

  function onVerify(e: FormEvent) {
    e.preventDefault();
    const v = certInput.trim();
    if (v) navigate(`/verify/${encodeURIComponent(v)}`);
  }

  return (
    <div className="stack" data-gap="lg">
      <header className="page-head">
        <div>
          <Riso>Training loop</Riso>
          <p className="page-head__sub">
            Anyone who clicks is enrolled automatically and privately in a three minute lesson and a{' '}
            {QUESTIONS_PER_QUIZ} question quiz. Pass at {PASS_MARK * 100}% and a certificate is issued with an
            id anyone can verify.
          </p>
        </div>
        <Link className="btn btn--primary" to="/training/lesson">
          Take the lesson yourself
          <ArrowRight size={16} weight="bold" aria-hidden="true" />
        </Link>
      </header>

      <ol className="loop" aria-label="How a click becomes a lesson">
        <li>
          <strong>Click</strong>
          <span>in a simulated campaign</span>
        </li>
        <li>
          <strong>Teachable moment</strong>
          <span>the red flags, shown on that exact email</span>
        </li>
        <li>
          <strong>{LESSON_TITLE}</strong>
          <span>3 minutes, then a quiz with shuffled questions</span>
        </li>
        <li>
          <strong>Certificate</strong>
          <span>unique id, public verification page</span>
        </li>
        <li>
          <strong>Re-test</strong>
          <span>next quarter, with reporting rate as the target</span>
        </li>
      </ol>

      <section className="kpis" aria-label="Training status">
        <div className="kpi">
          <span className="kpi__label">Assigned</span>
          <span className="kpi__value num">{all.length}</span>
          <span className="delta">across {runs.length} campaigns</span>
        </div>
        <div className="kpi">
          <span className="kpi__label">Completed</span>
          <span className="kpi__value num">{completed.length}</span>
          <span className="delta">
            {all.length ? Math.round((completed.length / all.length) * 100) : 0}% completion
          </span>
        </div>
        <div className="kpi">
          <span className="kpi__label">Overdue</span>
          <span className="kpi__value num">{overdue.length}</span>
          <span className="delta">past the 14 day due date</span>
        </div>
        <div className="kpi">
          <span className="kpi__label">Certificates</span>
          <span className="kpi__value num">{certificates.length}</span>
          <span className="delta">{visitorCerts.length} earned by visitors in this browser</span>
        </div>
      </section>

      <div className="training__grid">
        <section className="sheet" aria-labelledby="enr-title">
          <div className="sheet__head">
            <h2 id="enr-title">Enrolments</h2>
            <div className="row">
              <div className="seg" role="group" aria-label="Status filter">
                {(['outstanding', 'completed', 'all'] as Filter[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`seg__btn${filter === k ? ' is-on' : ''}`}
                    aria-pressed={filter === k}
                    onClick={() => setFilter(k)}
                  >
                    {k[0]?.toUpperCase() + k.slice(1)}
                  </button>
                ))}
              </div>
              <label className="inline-select small">
                <span className="sr-only">Campaign</span>
                <select value={campaign} onChange={(e) => setCampaign(e.target.value)}>
                  <option value="all">All campaigns</option>
                  {runs.map((r) => (
                    <option key={r.config.id} value={r.config.id}>
                      {quarterLabel(r.config.scheduledAt)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="empty-inline">
              {filter === 'outstanding'
                ? 'Nothing outstanding. Every enrolled person has finished the lesson.'
                : 'No enrolments match this filter.'}
            </p>
          ) : (
            <div className="table-wrap enr-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Department</th>
                    <th>Campaign</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 60).map(({ e, run }) => {
                    const s = staffById.get(e.staffId);
                    return (
                      <tr key={`${e.campaignId}-${e.staffId}`}>
                        <td className="mono">{s?.pseudonym}</td>
                        <td className="small">{s?.department}</td>
                        <td className="small">{quarterLabel(run.config.scheduledAt)}</td>
                        <td className="small num">{fmtDate(e.dueAt, { day: 'numeric', month: 'short' })}</td>
                        <td>
                          <span
                            className={`tag ${e.status === 'completed' ? 'tag--ok' : e.status === 'overdue' ? 'tag--pink' : 'tag--blue'}`}
                          >
                            {e.status}
                          </span>
                        </td>
                        <td className="r">
                          {e.completion ? (
                            <Link className="small" to={`/certificate/${e.completion.certificateId}`}>
                              Certificate
                            </Link>
                          ) : (
                            <Link
                              className="small"
                              to={`/training/lesson?campaign=${encodeURIComponent(e.campaignId)}&staff=${encodeURIComponent(e.staffId)}`}
                            >
                              Take as {s?.pseudonym}
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.length > 60 && (
                <p className="small muted">Showing 60 of {rows.length}. Narrow by campaign to see more.</p>
              )}
            </div>
          )}
        </section>

        <aside className="stack">
          <form className="sheet sheet--blue stack" onSubmit={onVerify} aria-labelledby="ver-title">
            <h2 id="ver-title">
              <CertIcon size={22} weight="bold" aria-hidden="true" /> Verify a certificate
            </h2>
            <div className="field">
              <label htmlFor="cert-id">Certificate id</label>
              <input
                id="cert-id"
                type="text"
                placeholder="PL-XXXX-XXXX-X"
                value={certInput}
                onChange={(e) => setCertInput(e.target.value)}
                autoComplete="off"
                spellCheck={false}
              />
              <span className="hint">Typos are caught by a check character before any lookup.</span>
            </div>
            <button type="submit" className="btn">
              Verify
            </button>
          </form>
          {completed[0]?.e.completion && (
            <div className="sheet small">
              <p>
                Example of a real seeded certificate:{' '}
                <Link className="mono" to={`/verify/${completed[0].e.completion.certificateId}`}>
                  {completed[0].e.completion.certificateId}
                </Link>
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
