import { ArrowRight, X } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { TrendChart, RiskScale } from '../components/charts/Charts';
import { Scribble } from '../components/Marks';
import { Riso } from '../components/Riso';
import { formatDuration, pct } from '../domain/funnel';
import { getLure } from '../domain/lures';
import { recommendations, trainingCompletion } from '../domain/program';
import { db, setMeta } from '../lib/db';
import { quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

function Delta({
  now,
  then,
  goodWhenDown,
  asPoints = true,
}: {
  now: number;
  then: number;
  goodWhenDown: boolean;
  asPoints?: boolean;
}) {
  const diff = now - then;
  const good = goodWhenDown ? diff < 0 : diff > 0;
  const text = asPoints
    ? `${diff > 0 ? '+' : ''}${(diff * 100).toFixed(1)} pts`
    : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`;
  return <span className={`delta ${good ? 'delta--good' : 'delta--bad'}`}>{text} since Q1</span>;
}

export function StartHere({ onDismiss }: { onDismiss?: () => void }) {
  return (
    <section className="start sheet sheet--blue" aria-labelledby="start-title">
      <div className="start__head">
        <h2 id="start-title">Start here</h2>
        {onDismiss && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onDismiss}>
            <X size={14} weight="bold" aria-hidden="true" />
            Hide
          </button>
        )}
      </div>
      <p className="start__lede">
        Phishing emails are how most healthcare breaches start. This tool is what an IT or security lead uses
        to practise safely: send fake but realistic phishing emails, see who clicks and who reports, and teach
        rather than blame. Nothing here sends real email. Everything is simulated for a made-up clinic group.
      </p>
      <ol className="start__steps">
        <li>
          <Link to="/try">
            <strong>Try the inbox yourself</strong>
          </Link>
          <span>Six emails, two minutes. Spot the fakes and see how a teachable moment works.</span>
        </li>
        <li>
          <Link to="/campaigns/c-2026-q4">
            <strong>Watch a campaign play out</strong>
          </Link>
          <span>A time-lapse of 160 staff opening, clicking and reporting one email.</span>
        </li>
        <li>
          <Link to="/report">
            <strong>Read the leadership report</strong>
          </Link>
          <span>The one page a CEO or auditor would actually read, with next steps.</span>
        </li>
        <li>
          <Link to="/ethics">
            <strong>See the rules</strong>
          </Link>
          <span>Passwords are never read, nobody is shamed, and leadership gets tested too.</span>
        </li>
      </ol>
    </section>
  );
}

export function Overview() {
  const { runs, roster, completions } = useProgram();
  const dismissed = useLiveQuery(() => db.meta.get('tourDismissed'), []);
  const latest = runs[runs.length - 1];
  const first = runs[0];

  if (!latest || !first) {
    return (
      <div className="empty sheet">
        <h2>No campaigns yet</h2>
        <p>Plan your first simulated campaign to start measuring.</p>
        <Link className="btn btn--primary" to="/campaigns/new">
          Plan a campaign
        </Link>
      </div>
    );
  }

  const tc = trainingCompletion(runs);
  const recs = recommendations(runs, roster, completions).slice(0, 3);
  const lure = getLure(latest.config.templateId);
  const prev = runs.length > 1 ? runs[runs.length - 2] : undefined;

  return (
    <div className="overview">
      <section className="hero">
        <div className="hero__copy">
          <Riso>Phishing practice, run like a lab.</Riso>
          <p className="hero__sub">
            Plans simulated phishing campaigns for 162 clinic staff, measures human risk, and turns every
            click into a three minute lesson.
          </p>
          <div className="row">
            <Link className="btn btn--primary" to="/try">
              Try the inbox
              <ArrowRight size={16} weight="bold" aria-hidden="true" />
            </Link>
            <Link className="btn" to={`/campaigns/${latest.config.id}`}>
              Replay the latest campaign
            </Link>
          </div>
        </div>
        <aside className="hero__score sheet sheet--pink" aria-labelledby="hrs-title">
          <div className="fig" id="hrs-title">
            Human risk score, {quarterLabel(latest.config.scheduledAt)}
          </div>
          <div className="score">
            <span className="score__num num">{latest.risk.score.toFixed(1)}</span>
            <span className="score__band">
              <span className={`band band--${latest.risk.band.toLowerCase()}`}>{latest.risk.band}</span>
              <span className="small muted">out of 100, lower is better</span>
            </span>
          </div>
          <RiskScale score={latest.risk.score} previous={first.risk.score} />
          <p className="small">
            Down from <span className="num">{first.risk.score.toFixed(1)}</span> at the Q1 baseline. Built
            from five measured inputs with fixed weights.{' '}
            <Link to="/analytics#risk-formula">See the formula</Link>
          </p>
        </aside>
      </section>

      {dismissed?.value !== '1' && <StartHere onDismiss={() => void setMeta('tourDismissed', '1')} />}

      <section className="kpis" aria-label="Latest campaign at a glance">
        <div className="kpi">
          <span className="kpi__label">Click rate</span>
          <span className="kpi__value num">{pct(latest.funnel.clickRate)}</span>
          <Delta now={latest.funnel.clickRate} then={first.funnel.clickRate} goodWhenDown />
        </div>
        <div className="kpi">
          <span className="kpi__label">Report rate</span>
          <span className="kpi__value num">{pct(latest.funnel.reportRate)}</span>
          <Delta now={latest.funnel.reportRate} then={first.funnel.reportRate} goodWhenDown={false} />
        </div>
        <div className="kpi">
          <span className="kpi__label">Time to first report</span>
          <span className="kpi__value num">{formatDuration(latest.funnel.timeToFirstReport)}</span>
          <span className="delta">first click at {formatDuration(latest.funnel.timeToFirstClick)}</span>
        </div>
        <div className="kpi">
          <span className="kpi__label">Lessons completed</span>
          <span className="kpi__value num">{pct(tc.rate, 0)}</span>
          <span className="delta">
            {tc.completed} of {tc.assigned} assigned
          </span>
        </div>
      </section>

      <section className="overview__grid">
        <div className="sheet">
          <div className="sheet__head">
            <div>
              <div className="fig">Fig. 1</div>
              <h2>Fewer clicks, more reports</h2>
            </div>
            <Link to="/analytics" className="small">
              Full analytics
            </Link>
          </div>
          <TrendChart
            title="Click rate and report rate by quarter"
            xLabels={runs.map((r) => quarterLabel(r.config.scheduledAt))}
            series={[
              { key: 'click', label: 'Clicked', ink: 'pink', values: runs.map((r) => r.funnel.clickRate) },
              { key: 'report', label: 'Reported', ink: 'blue', values: runs.map((r) => r.funnel.reportRate) },
              {
                key: 'submit',
                label: 'Submitted credentials',
                ink: 'ink',
                dashed: true,
                values: runs.map((r) => r.funnel.submitRate),
              },
            ]}
          />
        </div>
        <div className="sheet overview__latest">
          <div className="fig">Latest campaign</div>
          <h2>{latest.config.name}</h2>
          <p className="muted small">
            {lure?.name}, difficulty {lure?.difficulty} of 5. {latest.funnel.sent} staff, sent in{' '}
            {latest.config.stagger.batches} staggered batches.
          </p>
          <dl className="facts">
            <div>
              <dt>Opened</dt>
              <dd className="num">{latest.funnel.opened}</dd>
            </div>
            <div>
              <dt>Clicked</dt>
              <dd className="num">{latest.funnel.clicked}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd className="num">{latest.funnel.submitted}</dd>
            </div>
            <div>
              <dt>Reported</dt>
              <dd className="num">{latest.funnel.reported}</dd>
            </div>
          </dl>
          {prev && (
            <p className="small">
              Click rate {latest.funnel.clickRate <= prev.funnel.clickRate ? 'fell' : 'rose'} from{' '}
              {pct(prev.funnel.clickRate)} last quarter, on a{' '}
              {lure && lure.difficulty >= 4 ? 'harder' : 'comparable'} lure.
            </p>
          )}
          <Link className="btn btn--sm" to={`/campaigns/${latest.config.id}`}>
            Open the time-lapse
          </Link>
        </div>
      </section>

      <section className="sheet">
        <div className="sheet__head">
          <h2>
            What to do next
            <Scribble seed="next" className="heading-scribble" />
          </h2>
          <Link to="/report" className="small">
            Leadership report
          </Link>
        </div>
        <ol className="recs">
          {recs.map((r) => (
            <li key={r.id} className="rec">
              <span className={`tag ${r.priority === 'High' ? 'tag--pink' : 'tag--blue'}`}>{r.priority}</span>
              <div>
                <h3>{r.title}</h3>
                <p className="small">{r.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
