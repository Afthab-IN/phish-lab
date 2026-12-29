import { CheckCircle, Prohibit, Warning } from '@phosphor-icons/react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Riso } from '../components/Riso';
import { canLaunch, preflight } from '../domain/ethics';
import { DIFFICULTY_LABEL, LANDING_LABEL, LURES, getLure, type LandingKind } from '../domain/lures';
import { DEPARTMENTS, LOCATIONS, type Department, type Location } from '../domain/org';
import { contextAt } from '../domain/program';
import { LESSON_ID, LESSON_TITLE } from '../domain/seed';
import { forecastCampaign, type CampaignConfig } from '../domain/simulate';
import { db, logAudit } from '../lib/db';
import { hourLabel } from '../lib/format';
import { newCampaignIdentity } from '../lib/ids';
import { useProgram } from '../lib/program-store';

const HOURS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

function etOffset(date: string): string {
  // US Eastern daylight time runs from the second Sunday in March to the first Sunday in November.
  const d = new Date(`${date}T12:00:00Z`);
  const y = d.getUTCFullYear();
  const firstSunday = (month: number) => 1 + ((7 - new Date(Date.UTC(y, month, 1)).getUTCDay()) % 7);
  const start = Date.UTC(y, 2, firstSunday(2) + 7);
  const end = Date.UTC(y, 10, firstSunday(10));
  return d.getTime() >= start && d.getTime() < end ? '-04:00' : '-05:00';
}

function toScheduledAt(date: string, hour: number): string {
  return new Date(`${date}T${String(hour).padStart(2, '0')}:00:00${etOffset(date)}`).toISOString();
}

function CheckIcon({ status }: { status: 'pass' | 'warn' | 'block' }) {
  if (status === 'pass') return <CheckCircle size={20} weight="fill" className="ic-pass" aria-label="Pass" />;
  if (status === 'warn') return <Warning size={20} weight="fill" className="ic-warn" aria-label="Warning" />;
  return <Prohibit size={20} weight="bold" className="ic-block" aria-label="Blocks launch" />;
}

export default function CampaignNew() {
  const { roster, runs, completions, optOuts } = useProgram();
  const navigate = useNavigate();
  const last = runs[runs.length - 1];

  const [params] = useSearchParams();
  const fromParam = getLure(params.get('template') ?? '');
  const initialTemplate = fromParam ?? getLure('vendor-invoice');
  const [name, setName] = useState(
    fromParam ? `Q1 2027: ${fromParam.name.toLowerCase()}` : 'Q1 2027: vendor invoice for the money teams',
  );
  const [templateId, setTemplateId] = useState<string>(initialTemplate?.id ?? 'vendor-invoice');
  const [departments, setDepartments] = useState<Department[]>([...DEPARTMENTS]);
  const [locations, setLocations] = useState<Location[]>([...LOCATIONS]);
  const [date, setDate] = useState('2027-03-09');
  const [sendHour, setSendHour] = useState(9);
  const [batches, setBatches] = useState(6);
  const [windowMinutes, setWindowMinutes] = useState(240);
  const [landing, setLanding] = useState<LandingKind>(initialTemplate?.landing ?? 'attachment');
  const [hrSignoff, setHrSignoff] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const lure = getLure(templateId);
  const scheduledAt = useMemo(() => {
    try {
      return toScheduledAt(date, sendHour);
    } catch {
      return null;
    }
  }, [date, sendHour]);

  const draft: CampaignConfig = {
    id: 'draft',
    name,
    templateId,
    audience: { departments, locations },
    scheduledAt: scheduledAt ?? new Date().toISOString(),
    sendHour,
    stagger: { batches, windowMinutes },
    landing,
    trainingId: LESSON_ID,
    seed: 'draft',
    seeded: false,
    createdAt: new Date().toISOString(),
    hrSignoff,
  };
  const ctx = contextAt(runs, completions, optOuts, draft.scheduledAt);
  const forecast = lure ? forecastCampaign(draft, roster, ctx) : null;
  const checks = preflight({
    config: draft,
    lure,
    recipients: forecast?.recipients ?? 0,
    excluded: forecast?.excluded ?? 0,
    previousTemplateId: last?.config.templateId,
  });
  const launchable = canLaunch(checks);

  const toggle = <T,>(list: T[], item: T, set: (v: T[]) => void) =>
    set(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const batchTimes = Array.from({ length: Math.max(1, batches) }, (_, i) => {
    const mins = batches <= 1 ? 0 : (i * windowMinutes) / (batches - 1);
    const h = sendHour + mins / 60;
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    const label = hourLabel(hh).replace(':00', `:${String(mm).padStart(2, '0')}`);
    return label;
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: string[] = [];
    if (!name.trim()) errs.push('Give the campaign a name.');
    if (departments.length === 0) errs.push('Pick at least one department.');
    if (locations.length === 0) errs.push('Pick at least one location.');
    if (!scheduledAt) errs.push('Pick a valid send date.');
    if (!launchable) errs.push('Resolve the blocked pre-flight checks first.');
    setErrors(errs);
    if (errs.length) return;
    setSaving(true);
    const { id, seed } = newCampaignIdentity();
    const config: CampaignConfig = {
      ...draft,
      id,
      name: name.trim(),
      seed,
      createdAt: new Date().toISOString(),
    };
    await db.campaigns.add(config);
    await logAudit(
      'campaign-launched',
      `Simulated campaign "${config.name}" run for ${forecast?.recipients ?? 0} recipients.`,
    );
    navigate(`/campaigns/${id}?play=1`);
  }

  return (
    <form className="builder" onSubmit={onSubmit} noValidate>
      <header className="page-head">
        <div>
          <Riso>Plan a campaign</Riso>
          <p className="page-head__sub">
            Choose a lure, an audience and a schedule. The pre-flight panel applies the program rules before
            anything can run. Launching runs the simulation engine; no real email is sent.
          </p>
        </div>
        <Link to="/campaigns" className="btn btn--ghost">
          Cancel
        </Link>
      </header>

      <div className="builder__grid">
        <div className="builder__main stack" data-gap="lg">
          <section className="sheet" aria-labelledby="b-basics">
            <h2 id="b-basics">1. Name</h2>
            <div className="field">
              <label htmlFor="c-name">Campaign name</label>
              <input
                id="c-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={90}
              />
              <span className="hint">Visible to the security team and leadership, never to staff.</span>
            </div>
          </section>

          <section className="sheet" aria-labelledby="b-lure">
            <h2 id="b-lure">2. Lure</h2>
            <fieldset className="lure-pick">
              <legend className="sr-only">Lure template</legend>
              {LURES.map((l) => (
                <label key={l.id} className={`lure-option${templateId === l.id ? ' is-selected' : ''}`}>
                  <input
                    type="radio"
                    name="template"
                    value={l.id}
                    checked={templateId === l.id}
                    onChange={() => {
                      setTemplateId(l.id);
                      setLanding(l.landing);
                    }}
                  />
                  <span className="lure-option__body">
                    <strong>{l.name}</strong>
                    <span className="small muted">{l.category}</span>
                    <span className="diff" aria-label={`Difficulty ${l.difficulty} of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={`diff__pip${n <= l.difficulty ? ' is-on' : ''}`} />
                      ))}
                      <span className="small">{DIFFICULTY_LABEL[l.difficulty]}</span>
                    </span>
                    {l.sensitive && <span className="tag tag--pink">Needs HR sign-off</span>}
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="small">
              <Link to={`/lures/${templateId}`}>Preview this lure with its red flags</Link>
            </p>
            {lure?.sensitive && (
              <label className="check-row">
                <input type="checkbox" checked={hrSignoff} onChange={(e) => setHrSignoff(e.target.checked)} />
                <span>HR has signed off on this lure, and it will not run during real open enrollment.</span>
              </label>
            )}
          </section>

          <section className="sheet" aria-labelledby="b-aud">
            <h2 id="b-aud">3. Audience</h2>
            <div className="grid-2">
              <fieldset className="checks">
                <legend>Departments</legend>
                {DEPARTMENTS.map((d) => (
                  <label key={d} className="check-row">
                    <input
                      type="checkbox"
                      checked={departments.includes(d)}
                      onChange={() => toggle(departments, d, setDepartments)}
                    />
                    <span>
                      {d}{' '}
                      <span className="muted small num">
                        ({roster.filter((s) => s.department === d).length})
                      </span>
                    </span>
                  </label>
                ))}
                <div className="row">
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => setDepartments([...DEPARTMENTS])}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => setDepartments(['Billing & Revenue Cycle', 'Finance', 'Leadership'])}
                  >
                    Money teams
                  </button>
                </div>
              </fieldset>
              <fieldset className="checks">
                <legend>Locations</legend>
                {LOCATIONS.map((l) => (
                  <label key={l} className="check-row">
                    <input
                      type="checkbox"
                      checked={locations.includes(l)}
                      onChange={() => toggle(locations, l, setLocations)}
                    />
                    <span>{l}</span>
                  </label>
                ))}
                <div className="row">
                  <button type="button" className="btn btn--sm" onClick={() => setLocations([...LOCATIONS])}>
                    All
                  </button>
                  <button type="button" className="btn btn--sm" onClick={() => setLocations([])}>
                    None
                  </button>
                </div>
              </fieldset>
            </div>
          </section>

          <section className="sheet" aria-labelledby="b-sched">
            <h2 id="b-sched">4. Schedule</h2>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="c-date">Send date</label>
                <input id="c-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="c-hour">First batch at (Eastern)</label>
                <select id="c-hour" value={sendHour} onChange={(e) => setSendHour(Number(e.target.value))}>
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {hourLabel(h)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-batches">Staggered batches: {batches}</label>
                <input
                  id="c-batches"
                  type="range"
                  min={1}
                  max={12}
                  value={batches}
                  onChange={(e) => setBatches(Number(e.target.value))}
                />
                <span className="hint">Staggering stops the whole clinic warning each other at once.</span>
              </div>
              <div className="field">
                <label htmlFor="c-window">
                  Spread over: {Math.floor(windowMinutes / 60)} h {windowMinutes % 60} min
                </label>
                <input
                  id="c-window"
                  type="range"
                  min={0}
                  max={480}
                  step={30}
                  value={windowMinutes}
                  onChange={(e) => setWindowMinutes(Number(e.target.value))}
                />
              </div>
            </div>
            <p className="batch-strip small" aria-label="Batch send times">
              {batchTimes.map((t, i) => (
                <span key={i} className="batch-strip__item num">
                  {t}
                </span>
              ))}
            </p>
          </section>

          <section className="sheet" aria-labelledby="b-land">
            <h2 id="b-land">5. Landing page and training</h2>
            <fieldset className="checks">
              <legend>What happens after a click</legend>
              {(Object.keys(LANDING_LABEL) as LandingKind[]).map((k) => (
                <label key={k} className="check-row">
                  <input
                    type="radio"
                    name="landing"
                    value={k}
                    checked={landing === k}
                    onChange={() => setLanding(k)}
                  />
                  <span>{LANDING_LABEL[k]}</span>
                </label>
              ))}
            </fieldset>
            <div className="assigned-training">
              <span className="fig">Training assigned to everyone who clicks</span>
              <p>
                <strong>{LESSON_TITLE}</strong>: a 3 minute lesson and a 5 question quiz. Enrolment is
                automatic and private, due within 14 days.
              </p>
            </div>
          </section>
        </div>

        <aside className="builder__side">
          <div className="sheet sheet--pink stack">
            <h2>Pre-flight</h2>
            <ul className="checklist">
              {checks.map((c) => (
                <li key={c.id} className={`checklist__item is-${c.status}`}>
                  <CheckIcon status={c.status} />
                  <div>
                    <strong>{c.title}</strong>
                    <p className="small">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            {forecast && (
              <div className="forecast">
                <div className="fig">Model forecast</div>
                <p className="small">Expected outcome from the behavioural model, before random variation:</p>
                <dl className="facts facts--tight">
                  <div>
                    <dt>Recipients</dt>
                    <dd className="num">{forecast.recipients}</dd>
                  </div>
                  <div>
                    <dt>Clicks</dt>
                    <dd className="num">~{forecast.expectedClicks.toFixed(0)}</dd>
                  </div>
                  <div>
                    <dt>Submits</dt>
                    <dd className="num">~{forecast.expectedSubmits.toFixed(0)}</dd>
                  </div>
                  <div>
                    <dt>Reports</dt>
                    <dd className="num">~{forecast.expectedReports.toFixed(0)}</dd>
                  </div>
                </dl>
              </div>
            )}
            {errors.length > 0 && (
              <div className="form-errors" role="alert">
                <strong>Not launched yet:</strong>
                <ul>
                  {errors.map((er) => (
                    <li key={er}>{er}</li>
                  ))}
                </ul>
              </div>
            )}
            <button type="submit" className="btn btn--primary btn--block" disabled={saving}>
              {saving ? 'Running simulation...' : 'Run simulation'}
            </button>
            <p className="small muted">
              Runs instantly as a time-lapse. Results feed analytics and the report.
            </p>
          </div>
        </aside>
      </div>
    </form>
  );
}
