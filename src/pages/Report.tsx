import { DownloadSimple, Printer } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';
import { TrendChart } from '../components/charts/Charts';
import { Riso } from '../components/Riso';
import { toCsv } from '../domain/csv';
import { formatDuration, pct } from '../domain/funnel';
import { getLure } from '../domain/lures';
import { departmentStats, recommendations, repeatClickers, trainingCompletion } from '../domain/program';
import { logAudit } from '../lib/db';
import { downloadText, fmtDate, quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

const FRAMEWORKS: { framework: string; control: string; evidence: string }[] = [
  {
    framework: 'HIPAA Security Rule',
    control: '45 CFR 164.308(a)(5)(i) Security awareness and training',
    evidence: 'Quarterly simulations, micro lessons, completion records',
  },
  {
    framework: 'HIPAA Security Rule',
    control: '164.308(a)(5)(ii)(A) Security reminders',
    evidence: 'Teachable moment on every click, quarterly cadence',
  },
  {
    framework: 'HIPAA Security Rule',
    control: '164.308(a)(5)(ii)(B) Protection from malicious software',
    evidence: 'Attachment and download lures, report rate trend',
  },
  {
    framework: 'HIPAA Security Rule',
    control: '164.308(a)(5)(ii)(D) Password management',
    evidence: 'Credential submission rate, MFA recommendation',
  },
  {
    framework: 'SOC 2 (2017 TSC)',
    control: 'CC1.4 Commitment to competence; CC2.2 Internal communication',
    evidence: 'Training loop, certificates, leadership report',
  },
  {
    framework: 'ISO/IEC 27001:2022',
    control: 'A.6.3 Awareness, education and training',
    evidence: 'Assigned lessons, quiz results, verifiable certificates',
  },
  {
    framework: 'NIST CSF 2.0',
    control: 'PR.AT-01 Awareness and training',
    evidence: 'Human risk score trend, department heat map',
  },
];

export default function Report() {
  const { runs, roster, completions, staffById } = useProgram();
  const first = runs[0];
  const latest = runs[runs.length - 1];
  if (!first || !latest) {
    return (
      <div className="empty sheet">
        <h2>Nothing to report yet</h2>
        <Link to="/campaigns/new" className="btn btn--primary">
          Plan a campaign
        </Link>
      </div>
    );
  }
  const tc = trainingCompletion(runs);
  const recs = recommendations(runs, roster, completions);
  const depts = departmentStats(latest, roster);
  const rc = repeatClickers(runs, completions);
  const prepared = new Date().toISOString();

  function exportCampaigns() {
    const csv = toCsv(runs, [
      { header: 'campaign_id', value: (r) => r.config.id },
      { header: 'name', value: (r) => r.config.name },
      { header: 'quarter', value: (r) => quarterLabel(r.config.scheduledAt) },
      { header: 'scheduled_at', value: (r) => r.config.scheduledAt },
      { header: 'lure', value: (r) => getLure(r.config.templateId)?.name ?? r.config.templateId },
      { header: 'difficulty', value: (r) => getLure(r.config.templateId)?.difficulty ?? '' },
      { header: 'sent', value: (r) => r.funnel.sent },
      { header: 'opened', value: (r) => r.funnel.opened },
      { header: 'clicked', value: (r) => r.funnel.clicked },
      { header: 'submitted', value: (r) => r.funnel.submitted },
      { header: 'reported', value: (r) => r.funnel.reported },
      { header: 'click_rate', value: (r) => r.funnel.clickRate.toFixed(4) },
      { header: 'report_rate', value: (r) => r.funnel.reportRate.toFixed(4) },
      { header: 'minutes_to_first_click', value: (r) => r.funnel.timeToFirstClick?.toFixed(1) ?? '' },
      { header: 'minutes_to_first_report', value: (r) => r.funnel.timeToFirstReport?.toFixed(1) ?? '' },
      { header: 'human_risk_score', value: (r) => r.risk.score },
    ]);
    downloadText('phish-lab-campaigns.csv', csv);
    void logAudit('export', 'Campaign summary CSV exported.');
  }

  function exportTraining() {
    const rows = runs.flatMap((r) => r.enrollments.map((e) => ({ r, e })));
    const csv = toCsv(rows, [
      { header: 'pseudonym', value: ({ e }) => staffById.get(e.staffId)?.pseudonym ?? '' },
      { header: 'department', value: ({ e }) => staffById.get(e.staffId)?.department ?? '' },
      { header: 'campaign', value: ({ r }) => r.config.name },
      { header: 'assigned_at', value: ({ e }) => e.assignedAt },
      { header: 'due_at', value: ({ e }) => e.dueAt },
      { header: 'status', value: ({ e }) => e.status },
      { header: 'score', value: ({ e }) => e.completion?.score ?? '' },
      { header: 'certificate_id', value: ({ e }) => e.completion?.certificateId ?? '' },
    ]);
    downloadText('phish-lab-training.csv', csv);
    void logAudit('export', 'Training status CSV exported (pseudonymous).');
  }

  const clickDown = first.funnel.clickRate - latest.funnel.clickRate;
  const latestLure = getLure(latest.config.templateId);

  return (
    <div className="report-page">
      <div className="report-toolbar no-print">
        <p className="small">Print-ready. Use Print and choose "Save as PDF" for a file.</p>
        <div className="row">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => window.print()}>
            <Printer size={16} weight="bold" aria-hidden="true" />
            Print report
          </button>
          <button type="button" className="btn btn--sm" onClick={exportCampaigns}>
            <DownloadSimple size={16} weight="bold" aria-hidden="true" />
            Campaigns CSV
          </button>
          <button type="button" className="btn btn--sm" onClick={exportTraining}>
            <DownloadSimple size={16} weight="bold" aria-hidden="true" />
            Training CSV
          </button>
        </div>
      </div>

      <article className="report sheet" aria-labelledby="report-title">
        <header className="report__head">
          <div>
            <p className="fig">Cedarline Health, leadership briefing</p>
            <Riso id="report-title">Security awareness program, 2026</Riso>
          </div>
          <dl className="report__meta small">
            <div>
              <dt>Period</dt>
              <dd>
                {fmtDate(first.config.scheduledAt)} to {fmtDate(latest.config.scheduledAt)}
              </dd>
            </div>
            <div>
              <dt>Prepared</dt>
              <dd>{fmtDate(prepared)}</dd>
            </div>
            <div>
              <dt>Prepared by</dt>
              <dd>IT and Security</dd>
            </div>
          </dl>
        </header>

        <section className="report__summary">
          <h2>Summary</h2>
          <p>
            Over {runs.length} simulated campaigns, the share of staff who clicked a phishing link{' '}
            {clickDown >= 0 ? 'fell' : 'rose'} from <strong>{pct(first.funnel.clickRate)}</strong> to{' '}
            <strong>{pct(latest.funnel.clickRate)}</strong>
            {latestLure && latestLure.difficulty > (getLure(first.config.templateId)?.difficulty ?? 0)
              ? ', even though the latest lure was harder'
              : ''}
            . Reporting rose from <strong>{pct(first.funnel.reportRate)}</strong> to{' '}
            <strong>{pct(latest.funnel.reportRate)}</strong>, and the first report now arrives{' '}
            <strong>{formatDuration(latest.funnel.timeToFirstReport)}</strong> after sending.
          </p>
          <p>
            The human risk score moved from <strong>{first.risk.score.toFixed(1)}</strong> to{' '}
            <strong>{latest.risk.score.toFixed(1)}</strong> ({latest.risk.band.toLowerCase()}). {tc.completed}{' '}
            of {tc.assigned} assigned micro lessons are complete ({pct(tc.rate, 0)}). {rc.length} people
            clicked in two or more campaigns and are offered private coaching.
          </p>
        </section>

        <section className="report__kpis">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Quarter</th>
                  <th>Lure</th>
                  <th className="r">Sent</th>
                  <th className="r">Clicked</th>
                  <th className="r">Submitted</th>
                  <th className="r">Reported</th>
                  <th className="r">First report</th>
                  <th className="r">Risk</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.config.id}>
                    <td>{quarterLabel(r.config.scheduledAt)}</td>
                    <td className="small">
                      {getLure(r.config.templateId)?.name} (d{getLure(r.config.templateId)?.difficulty})
                    </td>
                    <td className="r num">{r.funnel.sent}</td>
                    <td className="r num">{pct(r.funnel.clickRate)}</td>
                    <td className="r num">{pct(r.funnel.submitRate)}</td>
                    <td className="r num">{pct(r.funnel.reportRate)}</td>
                    <td className="r num">{formatDuration(r.funnel.timeToFirstReport)}</td>
                    <td className="r num">{r.risk.score.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="report__two">
          <div>
            <h3>Trend</h3>
            <TrendChart
              title="Click, submission and report rates by quarter"
              xLabels={runs.map((r) => quarterLabel(r.config.scheduledAt))}
              height={220}
              series={[
                { key: 'click', label: 'Clicked', ink: 'pink', values: runs.map((r) => r.funnel.clickRate) },
                {
                  key: 'report',
                  label: 'Reported',
                  ink: 'blue',
                  values: runs.map((r) => r.funnel.reportRate),
                },
                {
                  key: 'submit',
                  label: 'Submitted',
                  ink: 'ink',
                  dashed: true,
                  values: runs.map((r) => r.funnel.submitRate),
                },
              ]}
            />
          </div>
          <div>
            <h3>Departments, {quarterLabel(latest.config.scheduledAt)}</h3>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Department</th>
                    <th className="r">Clicked</th>
                    <th className="r">Reported</th>
                  </tr>
                </thead>
                <tbody>
                  {depts.map((d) => (
                    <tr key={d.key}>
                      <td>{d.key}</td>
                      <td className="r num">{d.suppressed ? 'n<5' : pct(d.clickRate, 0)}</td>
                      <td className="r num">{d.suppressed ? 'n<5' : pct(d.reportRate, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="report__recs">
          <h2>Recommendations</h2>
          <ol>
            {recs.map((r) => (
              <li key={r.id}>
                <strong>{r.title}</strong> <span className="small muted">({r.priority} priority)</span>
                <p className="small">{r.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="report__frameworks">
          <h2>Control evidence</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Framework</th>
                  <th>Control</th>
                  <th>Evidence in this program</th>
                </tr>
              </thead>
              <tbody>
                {FRAMEWORKS.map((f) => (
                  <tr key={f.control}>
                    <td className="small">{f.framework}</td>
                    <td className="small">{f.control}</td>
                    <td className="small">{f.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="report__foot small">
          <p>
            Method: campaigns run in a simulation engine with a seeded behavioural model (department baseline,
            lure difficulty, time of day, repeat clicking, completed training). Individual results are
            pseudonymous and groups under five are hidden. Passwords typed into lookalike pages are never
            read. Cedarline Health and all figures are fictional.
          </p>
        </footer>
      </article>
    </div>
  );
}
