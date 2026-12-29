import { DownloadSimple, Eye, EyeSlash } from '@phosphor-icons/react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { FunnelBars, TrendChart } from '../components/charts/Charts';
import { Riso } from '../components/Riso';
import { toCsv } from '../domain/csv';
import { formatDuration, pct } from '../domain/funnel';
import { DEPARTMENTS } from '../domain/org';
import { departmentStats, repeatClickers, type CampaignRun, type GroupStats } from '../domain/program';
import { RISK_COMPONENTS } from '../domain/risk';
import { logAudit } from '../lib/db';
import { downloadText, fmtDate, quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

type Metric = 'clickRate' | 'submitRate' | 'reportRate';
const METRIC_LABEL: Record<Metric, string> = {
  clickRate: 'Click rate',
  submitRate: 'Submission rate',
  reportRate: 'Report rate',
};

function heatClass(metric: Metric, v: number): string {
  // Five steps. Click and submit are "bad" (pink ink), report is "good" (blue ink).
  const cut =
    metric === 'reportRate'
      ? [0.1, 0.2, 0.3, 0.45]
      : metric === 'clickRate'
        ? [0.08, 0.15, 0.22, 0.3]
        : [0.03, 0.06, 0.1, 0.15];
  const step = cut.filter((c) => v >= c).length;
  return `heat heat--${metric === 'reportRate' ? 'blue' : 'pink'}-${step}`;
}

function Dumbbell({ runs }: { runs: CampaignRun[] }) {
  const W = 520;
  const rowH = 40;
  const m = { l: 74, r: 20, t: 24, b: 30 };
  const H = m.t + m.b + runs.length * rowH;
  const maxMin = Math.max(
    60,
    ...runs.flatMap((r) => [r.funnel.timeToFirstClick ?? 0, r.funnel.timeToFirstReport ?? 0]),
  );
  const ceil = Math.ceil(maxMin / 15) * 15;
  const x = (v: number) => m.l + (v / ceil) * (W - m.l - m.r);
  const ticks = Array.from({ length: 5 }, (_, i) => (ceil / 4) * i);
  return (
    <figure className="chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart__svg"
        role="img"
        aria-label="Minutes to first click and first report, per campaign"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={m.t - 6} y2={H - m.b} className="chart__grid" />
            <text x={x(t)} y={H - 10} textAnchor="middle" className="chart__tick">
              {Math.round(t)} min
            </text>
          </g>
        ))}
        {runs.map((r, i) => {
          const y = m.t + i * rowH + rowH / 2;
          const c = r.funnel.timeToFirstClick;
          const rep = r.funnel.timeToFirstReport;
          return (
            <g key={r.config.id}>
              <text x={m.l - 12} y={y + 4} textAnchor="end" className="chart__tick">
                {quarterLabel(r.config.scheduledAt)}
              </text>
              {c !== null && rep !== null && (
                <line x1={x(c)} x2={x(rep)} y1={y} y2={y} stroke="var(--ink-3)" strokeWidth={2} />
              )}
              {c !== null && (
                <circle cx={x(c)} cy={y} r={8} fill="var(--pink)" stroke="var(--ink)" strokeWidth={1.5} />
              )}
              {rep !== null && (
                <rect
                  x={x(rep) - 7}
                  y={y - 7}
                  width={14}
                  height={14}
                  fill="var(--blue)"
                  stroke="var(--ink)"
                  strokeWidth={1.5}
                />
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="chart__legend">
        <span className="legend-item">
          <span className="swatch swatch--pink swatch--round" aria-hidden="true" />
          First click
        </span>
        <span className="legend-item">
          <span className="swatch swatch--blue" aria-hidden="true" />
          First report
        </span>
      </figcaption>
    </figure>
  );
}

export default function Analytics() {
  const { runs, roster, completions, staffById } = useProgram();
  const [selected, setSelected] = useState(runs[runs.length - 1]?.config.id ?? '');
  const [metric, setMetric] = useState<Metric>('clickRate');
  const [revealed, setRevealed] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

  const latest = runs[runs.length - 1];
  const run = runs.find((r) => r.config.id === selected) ?? latest;
  if (!latest || !run) {
    return (
      <div className="empty sheet">
        <h2>No data yet</h2>
        <p>Run a campaign to see analytics.</p>
        <Link to="/campaigns/new" className="btn btn--primary">
          Plan a campaign
        </Link>
      </div>
    );
  }

  const heat: GroupStats[][] = runs.map((r) => departmentStats(r, roster));
  const repeaters = repeatClickers(runs, completions);
  const f = run.funnel;

  async function confirmReveal(e: FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 10) {
      setReasonError('Give a specific reason of at least 10 characters. It is stored in the audit log.');
      return;
    }
    await logAudit('names-revealed', `Repeat clicker names revealed. Reason: ${reason.trim()}`);
    setRevealed(true);
    setReason('');
    setReasonError('');
    dialog.current?.close();
  }

  function exportDepartments() {
    const rows = runs.flatMap((r) => departmentStats(r, roster).map((d) => ({ r, d })));
    const csv = toCsv(rows, [
      { header: 'campaign', value: ({ r }) => r.config.name },
      { header: 'quarter', value: ({ r }) => quarterLabel(r.config.scheduledAt) },
      { header: 'department', value: ({ d }) => d.key },
      { header: 'sent', value: ({ d }) => d.sent },
      { header: 'click_rate', value: ({ d }) => (d.suppressed ? 'suppressed' : d.clickRate.toFixed(4)) },
      { header: 'submit_rate', value: ({ d }) => (d.suppressed ? 'suppressed' : d.submitRate.toFixed(4)) },
      { header: 'report_rate', value: ({ d }) => (d.suppressed ? 'suppressed' : d.reportRate.toFixed(4)) },
    ]);
    downloadText('phish-lab-departments.csv', csv);
    void logAudit('export', 'Department heat map exported (aggregates only).');
  }

  return (
    <div className="stack" data-gap="lg">
      <header className="page-head">
        <div>
          <Riso>Results analytics</Riso>
          <p className="page-head__sub">
            Four quarters of simulated campaigns. Opens are approximate (they rely on image loading), so the
            program judges itself on clicks, submissions and reports.
          </p>
        </div>
      </header>

      <section className="sheet sheet--pink" id="risk-formula" aria-labelledby="risk-title">
        <div className="sheet__head">
          <div>
            <div className="fig">Fig. 1 Human risk score</div>
            <h2 id="risk-title">
              <span className="num">{latest.risk.score.toFixed(1)}</span> / 100{' '}
              <span className={`band band--${latest.risk.band.toLowerCase()}`}>{latest.risk.band}</span>
            </h2>
          </div>
          <span className="small muted">{latest.config.name}</span>
        </div>
        <p className="formula mono">
          score = 100 x ( 0.35 x click + 0.30 x submit + 0.15 x repeat + 0.10 x untrained + 0.10 x reporting
          gap )
        </p>
        <p className="small">
          Each input is scaled to 0 to 1 against a ceiling, then weighted. 0 is best practice, 100 means every
          input is at or past its ceiling. The weights favour clicking and credential submission because those
          are the behaviours that lead to account takeover.
        </p>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Input</th>
                <th>How it is measured</th>
                <th className="r">Measured</th>
                <th className="r">Scaled 0 to 1</th>
                <th className="r">Weight</th>
                <th className="r">Points</th>
              </tr>
            </thead>
            <tbody>
              {latest.risk.components.map((c) => (
                <tr key={c.key}>
                  <td>
                    <strong>{c.label}</strong>
                  </td>
                  <td className="small">{RISK_COMPONENTS.find((s) => s.key === c.key)?.explain}</td>
                  <td className="r num">{c.key === 'untrained' ? pct(1 - c.raw) + ' done' : pct(c.raw)}</td>
                  <td className="r num">{c.normalised.toFixed(2)}</td>
                  <td className="r num">{c.weight.toFixed(2)}</td>
                  <td className="r num">{c.points.toFixed(1)}</td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={5}>
                  <strong>Human risk score</strong>
                </td>
                <td className="r num">
                  <strong>{latest.risk.score.toFixed(1)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <TrendChart
          title="Human risk score by quarter"
          xLabels={runs.map((r) => quarterLabel(r.config.scheduledAt))}
          yMax={60}
          yTicks={[0, 15, 30, 45, 60]}
          yFormat={(v) => String(v)}
          height={230}
          width={1040}
          series={[
            {
              key: 'risk',
              label: 'Human risk score',
              ink: 'pink',
              values: runs.map((r) => r.risk.score),
              format: (v) => v.toFixed(1),
            },
          ]}
        />
      </section>

      <div className="grid-2">
        <section className="sheet" aria-labelledby="funnel-title">
          <div className="sheet__head">
            <div>
              <div className="fig">Fig. 2</div>
              <h2 id="funnel-title">Funnel</h2>
            </div>
            <label className="inline-select small">
              <span>Campaign</span>
              <select value={run.config.id} onChange={(e) => setSelected(e.target.value)}>
                {runs.map((r) => (
                  <option key={r.config.id} value={r.config.id}>
                    {quarterLabel(r.config.scheduledAt)}: {r.config.name.replace(/^Q\d \d{4}:? ?/, '')}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <FunnelBars
            base={f.sent}
            stages={[
              { key: 'sent', label: 'Sent', value: f.sent, tone: 'blue' },
              { key: 'opened', label: 'Opened', value: f.opened, tone: 'blue' },
              { key: 'clicked', label: 'Clicked', value: f.clicked, tone: 'pink' },
              { key: 'submitted', label: 'Submitted credentials', value: f.submitted, tone: 'pink' },
              { key: 'reported', label: 'Reported', value: f.reported, tone: 'good' },
            ]}
          />
          <p className="small">
            Of those who clicked, <span className="num">{pct(f.clickToSubmit, 0)}</span> went on to submit.
            Median open to click: <span className="num">{formatDuration(f.medianOpenToClick)}</span>. Median
            open to report: <span className="num">{formatDuration(f.medianOpenToReport)}</span>.
          </p>
        </section>
        <section className="sheet" aria-labelledby="race-title">
          <div className="fig">Fig. 3</div>
          <h2 id="race-title">Time to first click vs first report</h2>
          <Dumbbell runs={runs} />
          <p className="small">
            The race that matters: a report that lands before most clicks lets IT pull the email from every
            inbox.
          </p>
        </section>
      </div>

      <section className="sheet" aria-labelledby="heat-title">
        <div className="sheet__head">
          <div>
            <div className="fig">Fig. 4</div>
            <h2 id="heat-title">Department heat map</h2>
          </div>
          <div className="row">
            <div className="seg" role="group" aria-label="Metric">
              {(Object.keys(METRIC_LABEL) as Metric[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`seg__btn${metric === k ? ' is-on' : ''}`}
                  aria-pressed={metric === k}
                  onClick={() => setMetric(k)}
                >
                  {METRIC_LABEL[k]}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn--sm" onClick={exportDepartments}>
              <DownloadSimple size={16} weight="bold" aria-hidden="true" />
              CSV
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data heatmap">
            <thead>
              <tr>
                <th>Department</th>
                {runs.map((r) => (
                  <th key={r.config.id} className="r">
                    {quarterLabel(r.config.scheduledAt)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DEPARTMENTS.map((d, di) => (
                <tr key={d}>
                  <th scope="row">{d}</th>
                  {heat.map((col, ci) => {
                    const g = col[di];
                    if (!g) return <td key={ci} />;
                    return g.suppressed ? (
                      <td key={ci} className="heat heat--hidden r small" title="Fewer than 5 people">
                        n&lt;5
                      </td>
                    ) : (
                      <td key={ci} className={`${heatClass(metric, g[metric])} r num`}>
                        {pct(g[metric], 0)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Darker means {metric === 'reportRate' ? 'more reporting (good)' : 'more risk'}. Small departments
          swing a lot: one person in HR is 17 points.
        </p>
      </section>

      <div className="grid-2">
        <section className="sheet" aria-labelledby="trend-title">
          <div className="fig">Fig. 5</div>
          <h2 id="trend-title">Quarter over quarter</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Quarter</th>
                  <th className="r">Clicked</th>
                  <th className="r">Submitted</th>
                  <th className="r">Reported</th>
                  <th className="r">Risk</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r, i) => {
                  const p = runs[i - 1];
                  const d = (a: number, b: number | undefined, down: boolean) =>
                    b === undefined ? null : (
                      <span
                        className={`delta delta--inline ${a - b < 0 === down ? 'delta--good' : 'delta--bad'}`}
                      >
                        {a - b > 0 ? '+' : ''}
                        {((a - b) * 100).toFixed(1)}
                      </span>
                    );
                  return (
                    <tr key={r.config.id}>
                      <td>
                        <Link to={`/campaigns/${r.config.id}`}>{quarterLabel(r.config.scheduledAt)}</Link>
                        <div className="small muted">{fmtDate(r.config.scheduledAt)}</div>
                      </td>
                      <td className="r num">
                        {pct(r.funnel.clickRate)} {d(r.funnel.clickRate, p?.funnel.clickRate, true)}
                      </td>
                      <td className="r num">
                        {pct(r.funnel.submitRate)} {d(r.funnel.submitRate, p?.funnel.submitRate, true)}
                      </td>
                      <td className="r num">
                        {pct(r.funnel.reportRate)} {d(r.funnel.reportRate, p?.funnel.reportRate, false)}
                      </td>
                      <td className="r num">{r.risk.score.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="small muted">Changes in percentage points against the previous quarter.</p>
        </section>

        <section className="sheet" aria-labelledby="rc-title">
          <div className="sheet__head">
            <div>
              <div className="fig">Fig. 6</div>
              <h2 id="rc-title">Repeat clickers</h2>
            </div>
            {revealed ? (
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setRevealed(false);
                  void logAudit('names-hidden', 'Repeat clicker names hidden again.');
                }}
              >
                <EyeSlash size={16} weight="bold" aria-hidden="true" />
                Hide names
              </button>
            ) : (
              <button type="button" className="btn btn--sm" onClick={() => dialog.current?.showModal()}>
                <Eye size={16} weight="bold" aria-hidden="true" />
                Reveal names
              </button>
            )}
          </div>
          <p className="small">
            <span className="num">{repeaters.length}</span> people clicked in two or more campaigns. Shown as
            stable pseudonyms by default. The goal is supportive coaching, never discipline.
          </p>
          {repeaters.length === 0 ? (
            <p className="muted">Nobody has clicked twice. Good.</p>
          ) : (
            <div className="table-wrap rc-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Department</th>
                    <th className="r">Clicks</th>
                    <th className="r">Submitted</th>
                    <th className="r">Lessons done</th>
                  </tr>
                </thead>
                <tbody>
                  {repeaters.map((r) => {
                    const s = staffById.get(r.staffId);
                    return (
                      <tr key={r.staffId}>
                        <td className={revealed ? '' : 'mono'}>{revealed ? s?.name : s?.pseudonym}</td>
                        <td className="small">{s?.department}</td>
                        <td className="r num">
                          {r.clicks} of {runs.length}
                        </td>
                        <td className="r num">{r.submitted}</td>
                        <td className="r num">{r.trainingsCompleted}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <dialog ref={dialog} className="dialog" aria-labelledby="reveal-title">
        <form onSubmit={confirmReveal} className="stack">
          <h2 id="reveal-title">Reveal names?</h2>
          <p>
            Individual results are pseudonymous by default and are not shared with HR. Revealing them is
            logged with your reason in the <Link to="/ethics#audit">audit log</Link>.
          </p>
          <div className="field">
            <label htmlFor="reveal-reason">Reason</label>
            <input
              id="reveal-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-describedby="reveal-hint reveal-err"
              aria-invalid={reasonError ? true : undefined}
            />
            <span id="reveal-hint" className="hint">
              For example: "Arrange private 1:1 coaching with the program owner".
            </span>
            {reasonError && (
              <span id="reveal-err" className="field-error" role="alert">
                {reasonError}
              </span>
            )}
          </div>
          <div className="row">
            <button type="submit" className="btn btn--pink">
              Reveal and log
            </button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
