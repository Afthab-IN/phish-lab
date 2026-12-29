import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnnotatedEmail } from '../components/AnnotatedEmail';
import { Riso } from '../components/Riso';
import { pct } from '../domain/funnel';
import { DIFFICULTY_LABEL, LANDING_LABEL, LURES, getLure } from '../domain/lures';
import { quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

export default function Lures() {
  const { id } = useParams();
  const { runs } = useProgram();
  const [annotate, setAnnotate] = useState(true);
  const lure = (id && getLure(id)) || LURES[0];

  if (id && !getLure(id)) {
    return (
      <div className="empty sheet">
        <h2>No lure called "{id}"</h2>
        <Link className="btn" to="/lures">
          Back to the library
        </Link>
      </div>
    );
  }
  if (!lure) return null;
  const usedIn = runs.filter((r) => r.config.templateId === lure.id);

  return (
    <div className="stack" data-gap="lg">
      <header className="page-head">
        <div>
          <Riso>Lure library</Riso>
          <p className="page-head__sub">
            Eight templates written for a clinic's real inbox: IT notices, voicemail, vendors, HR, shared
            files, the EHR, deliveries and benefits. Every sender and link uses a reserved .example domain.
          </p>
        </div>
      </header>

      <div className="lures">
        <nav className="lures__index" aria-label="Lure templates">
          <ol>
            {LURES.map((l) => (
              <li key={l.id}>
                <Link
                  to={`/lures/${l.id}`}
                  className={`lure-card${l.id === lure.id ? ' is-active' : ''}`}
                  aria-current={l.id === lure.id ? 'page' : undefined}
                >
                  <span className="lure-card__name">{l.name}</span>
                  <span className="lure-card__meta small">
                    <span className="diff" aria-label={`Difficulty ${l.difficulty} of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={`diff__pip${n <= l.difficulty ? ' is-on' : ''}`} />
                      ))}
                    </span>
                    {DIFFICULTY_LABEL[l.difficulty]}
                    {l.sensitive && <span className="tag tag--pink">HR sign-off</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        <section className="lures__detail" aria-labelledby="lure-title">
          <div className="lure-head">
            <div>
              <h2 id="lure-title">{lure.name}</h2>
              <p className="small muted">
                {lure.category}. Difficulty {lure.difficulty} of 5. {lure.flags.length} red flags. Default
                landing: {LANDING_LABEL[lure.landing].toLowerCase()}.
              </p>
            </div>
            <label className="switch">
              <input type="checkbox" checked={annotate} onChange={(e) => setAnnotate(e.target.checked)} />
              <span>Show red flags</span>
            </label>
          </div>
          <AnnotatedEmail lure={lure} annotate={annotate} receivedLabel="Tue 9 Mar, 8:02 AM" />
          <div className="grid-2 lure-foot">
            <div>
              <h3>Why it works</h3>
              <p>{lure.whyItWorks}</p>
              {lure.sensitive && (
                <p className="callout small">
                  Sensitive lure. It plays on family health coverage, so it needs HR sign-off and must never
                  run during a real enrollment window.
                </p>
              )}
            </div>
            <div>
              <h3>Track record</h3>
              {usedIn.length === 0 ? (
                <p className="muted">Not used in a campaign yet.</p>
              ) : (
                <ul className="plain">
                  {usedIn.map((r) => (
                    <li key={r.config.id}>
                      <Link to={`/campaigns/${r.config.id}`}>{quarterLabel(r.config.scheduledAt)}</Link>:
                      clicked <span className="num">{pct(r.funnel.clickRate)}</span>, reported{' '}
                      <span className="num">{pct(r.funnel.reportRate)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <Link className="btn btn--sm" to={`/campaigns/new?template=${lure.id}`}>
                Use in a campaign
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
