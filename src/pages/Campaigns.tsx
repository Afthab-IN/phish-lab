import { Plus } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { Riso } from '../components/Riso';
import { pct } from '../domain/funnel';
import { DIFFICULTY_LABEL, getLure } from '../domain/lures';
import { audienceSummary, fmtDate, quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

export default function Campaigns() {
  const { runs } = useProgram();
  const ordered = [...runs].reverse();
  return (
    <div className="stack" data-gap="lg">
      <header className="page-head">
        <div>
          <Riso>Campaigns</Riso>
          <p className="page-head__sub">
            One simulated campaign per quarter, each one replayable. Every campaign runs in the simulation
            engine: no message ever leaves this browser.
          </p>
        </div>
        <Link className="btn btn--primary" to="/campaigns/new">
          <Plus size={16} weight="bold" aria-hidden="true" />
          Plan a campaign
        </Link>
      </header>

      {ordered.length === 0 ? (
        <div className="empty sheet">
          <h2>No campaigns yet</h2>
          <p>Plan one to start a baseline.</p>
        </div>
      ) : (
        <ol className="campaign-list">
          {ordered.map((run) => {
            const lure = getLure(run.config.templateId);
            return (
              <li key={run.config.id} className="campaign-card sheet">
                <div className="campaign-card__when">
                  <span className="campaign-card__q">{quarterLabel(run.config.scheduledAt)}</span>
                  <span className="small muted">{fmtDate(run.config.scheduledAt)}</span>
                  {!run.config.seeded && <span className="tag tag--pink">You planned this</span>}
                </div>
                <div className="campaign-card__main">
                  <h2>
                    <Link to={`/campaigns/${run.config.id}`}>{run.config.name}</Link>
                  </h2>
                  <p className="small muted">
                    {lure?.name} ({lure ? DIFFICULTY_LABEL[lure.difficulty].toLowerCase() : ''}).{' '}
                    {audienceSummary(run.config.audience.departments, run.config.audience.locations)}.
                  </p>
                </div>
                <dl className="campaign-card__stats">
                  <div>
                    <dt>Sent</dt>
                    <dd className="num">{run.funnel.sent}</dd>
                  </div>
                  <div>
                    <dt>Clicked</dt>
                    <dd className="num">{pct(run.funnel.clickRate)}</dd>
                  </div>
                  <div>
                    <dt>Reported</dt>
                    <dd className="num">{pct(run.funnel.reportRate)}</dd>
                  </div>
                  <div>
                    <dt>Risk</dt>
                    <dd className="num">{run.risk.score.toFixed(1)}</dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
