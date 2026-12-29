import { DownloadSimple, FastForward, Pause, Play, SkipBack } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CumulativeChart, FunnelBars } from '../components/charts/Charts';
import { Riso } from '../components/Riso';
import { toCsv } from '../domain/csv';
import { cumulativeSeries, formatDuration, pct } from '../domain/funnel';
import { DIFFICULTY_LABEL, LANDING_LABEL, getLure } from '../domain/lures';
import { DEPARTMENTS } from '../domain/org';
import { departmentStats } from '../domain/program';
import { EVENT_ORDER, snapshotAt, type EventType } from '../domain/simulate';
import { logAudit } from '../lib/db';
import { audienceSummary, downloadText, fmtDate, hourLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

const SCRUB_MAX = 1000;
const PLAY_SECONDS = 14;

const STATE_LABEL: Record<EventType | 'queued', string> = {
  queued: 'Not yet sent',
  delivered: 'Delivered',
  opened: 'Opened',
  clicked: 'Clicked',
  submitted: 'Submitted',
  reported: 'Reported',
};

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

function clockAt(sendHour: number, minutes: number): string {
  const total = sendHour * 60 + minutes;
  const day = Math.floor(total / 1440);
  const m = Math.round(total % 1440);
  const h = Math.floor(m / 60);
  const label = hourLabel(h).replace(':00', `:${String(m % 60).padStart(2, '0')}`);
  return day > 0 ? `Day ${day + 1}, ${label}` : label;
}

export default function CampaignDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { runs, roster, staffById } = useProgram();
  const run = runs.find((r) => r.config.id === id);
  const reduced = useReducedMotion();

  const horizon = useMemo(() => {
    if (!run) return 60;
    return Math.max(60, Math.ceil(run.result.durationMinutes / 60) * 60);
  }, [run]);

  const [scrub, setScrubState] = useState(() => (params.get('play') === '1' ? 0 : SCRUB_MAX));
  const scrubRef = useRef(scrub);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);
  const lastTs = useRef<number | null>(null);

  const setScrub = useCallback((v: number) => {
    scrubRef.current = v;
    setScrubState(v);
  }, []);

  const t = horizon * Math.pow(scrub / SCRUB_MAX, 2);

  const stop = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    lastTs.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    setPlaying(true);
    if (scrubRef.current >= SCRUB_MAX) setScrub(0);
    lastTs.current = null;
    const tick = (ts: number) => {
      const dt = lastTs.current === null ? 0 : ts - lastTs.current;
      lastTs.current = ts;
      const next = Math.min(SCRUB_MAX, scrubRef.current + (dt / 1000) * (SCRUB_MAX / PLAY_SECONDS));
      setScrub(next);
      if (next >= SCRUB_MAX) {
        raf.current = null;
        lastTs.current = null;
        setPlaying(false);
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [setScrub]);

  useEffect(() => {
    if (params.get('play') === '1' && !reduced) play();
    else if (params.get('play') === '1') setScrub(SCRUB_MAX);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
    // Autoplay once on arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!run) {
    return (
      <div className="empty sheet">
        <h2>Campaign not found</h2>
        <p>It may have been removed by a demo reset.</p>
        <Link className="btn" to="/campaigns">
          All campaigns
        </Link>
      </div>
    );
  }

  const lure = getLure(run.config.templateId);
  const snap = snapshotAt(run.result, t);
  const recent = run.result.events
    .filter((e) => e.t <= t && e.type !== 'delivered')
    .slice(-7)
    .reverse();
  const f = run.funnel;
  const depts = departmentStats(run, roster);
  const cumHorizon = Math.min(8 * 60, horizon);
  const byDept = DEPARTMENTS.map((d) => ({
    dept: d,
    ids: run.result.recipients.filter((rid) => staffById.get(rid)?.department === d),
  })).filter((g) => g.ids.length > 0);

  function exportEvents() {
    if (!run) return;
    const csv = toCsv(run.result.events, [
      { header: 'minutes_after_first_send', value: (e) => e.t },
      { header: 'pseudonym', value: (e) => staffById.get(e.staffId)?.pseudonym ?? '' },
      { header: 'department', value: (e) => staffById.get(e.staffId)?.department ?? '' },
      { header: 'event', value: (e) => e.type },
    ]);
    downloadText(`${run.config.id}-events.csv`, csv);
    void logAudit('export', `Pseudonymised event log exported for ${run.config.name}.`);
  }

  return (
    <div className="stack" data-gap="lg">
      <header className="page-head">
        <div>
          <p className="crumbs small">
            <Link to="/campaigns">Campaigns</Link> / {fmtDate(run.config.scheduledAt)}
          </p>
          <Riso>{run.config.name}</Riso>
          <p className="page-head__sub">
            {lure?.name} ({lure ? DIFFICULTY_LABEL[lure.difficulty].toLowerCase() : ''}).{' '}
            {audienceSummary(run.config.audience.departments, run.config.audience.locations)}.{' '}
            {run.config.stagger.batches} batches over {formatDuration(run.config.stagger.windowMinutes)} from{' '}
            {hourLabel(run.config.sendHour)}.
            {run.result.excludedCount > 0 && ` ${run.result.excludedCount} opted-out staff skipped.`}
          </p>
        </div>
        <div className="row">
          {lure && (
            <Link className="btn" to={`/lures/${lure.id}`}>
              View the lure
            </Link>
          )}
          <button type="button" className="btn" onClick={exportEvents}>
            <DownloadSimple size={16} weight="bold" aria-hidden="true" />
            Events CSV
          </button>
        </div>
      </header>

      <section className="sheet sheet--blue timelapse" aria-labelledby="tl-title">
        <div className="timelapse__head">
          <div>
            <div className="fig">Fig. 1 Time-lapse</div>
            <h2 id="tl-title">
              <span className="num">+{formatDuration(t)}</span>{' '}
              <span className="muted small">{clockAt(run.config.sendHour, t)} Eastern</span>
            </h2>
          </div>
          <div className="row">
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                stop();
                setScrub(0);
              }}
              aria-label="Back to start"
            >
              <SkipBack size={16} weight="bold" aria-hidden="true" />
            </button>
            {playing ? (
              <button type="button" className="btn btn--sm btn--primary" onClick={stop}>
                <Pause size={16} weight="fill" aria-hidden="true" />
                Pause
              </button>
            ) : (
              <button type="button" className="btn btn--sm btn--primary" onClick={play}>
                <Play size={16} weight="fill" aria-hidden="true" />
                Play
              </button>
            )}
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                stop();
                setScrub(SCRUB_MAX);
              }}
              aria-label="Jump to end"
            >
              <FastForward size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>
        <label className="scrubber">
          <span className="sr-only">Time since first send</span>
          <input
            type="range"
            min={0}
            max={SCRUB_MAX}
            value={Math.round(scrub)}
            onChange={(e) => {
              stop();
              setScrub(Number(e.target.value));
            }}
            aria-valuetext={`${formatDuration(t)} after first send`}
          />
          <span className="scrubber__scale small muted" aria-hidden="true">
            <span>send</span>
            <span>+{formatDuration(horizon * 0.0625)}</span>
            <span>+{formatDuration(horizon * 0.25)}</span>
            <span>+{formatDuration(horizon * 0.5625)}</span>
            <span>+{formatDuration(horizon)}</span>
          </span>
        </label>

        <div className="timelapse__body">
          <div
            className="dotgrid"
            aria-label="Each dot is one recipient, coloured by the furthest step they reached"
          >
            {byDept.map((g) => (
              <div key={g.dept} className="dotgrid__row">
                <span className="dotgrid__label small">{g.dept}</span>
                <span className="dotgrid__dots">
                  {g.ids.map((rid) => {
                    const state = snap.state.get(rid) ?? 'queued';
                    const staff = staffById.get(rid);
                    return (
                      <span
                        key={rid}
                        className={`dot dot--${state}`}
                        title={`${staff?.pseudonym}: ${STATE_LABEL[state]}`}
                      />
                    );
                  })}
                </span>
              </div>
            ))}
          </div>
          <div className="timelapse__side">
            <ul className="counters" aria-live="off">
              {EVENT_ORDER.map((type) => (
                <li key={type} className={`counter counter--${type}`}>
                  <span className={`dot dot--${type}`} aria-hidden="true" />
                  <span>{STATE_LABEL[type]}</span>
                  <span className="num counter__n">{snap.counts[type]}</span>
                </li>
              ))}
            </ul>
            <div className="ticker">
              <div className="fig">Event log</div>
              {recent.length === 0 ? (
                <p className="small muted">Nothing yet. Press play.</p>
              ) : (
                <ol className="ticker__list">
                  {recent.map((e, i) => (
                    <li key={`${e.staffId}-${e.type}-${i}`} className="small">
                      <span className="num muted">
                        {clockAt(run.config.sendHour, e.t).replace(/^Day \d+, /, '')}
                      </span>{' '}
                      <span className="mono">{staffById.get(e.staffId)?.pseudonym}</span>{' '}
                      <span className={`ev ev--${e.type}`}>{STATE_LABEL[e.type].toLowerCase()}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="sheet" aria-labelledby="f-title">
          <div className="fig">Fig. 2</div>
          <h2 id="f-title">Funnel</h2>
          <FunnelBars
            base={f.sent}
            stages={[
              { key: 'sent', label: 'Delivered', value: f.sent, tone: 'blue' },
              {
                key: 'opened',
                label: 'Opened',
                value: f.opened,
                tone: 'blue',
                note: 'approximate: image loads',
              },
              { key: 'clicked', label: 'Clicked', value: f.clicked, tone: 'pink' },
              {
                key: 'submitted',
                label: run.config.landing === 'attachment' ? 'Opened the file' : 'Submitted credentials',
                value: f.submitted,
                tone: 'pink',
                note:
                  run.config.landing === 'click-only'
                    ? 'no form on this landing page'
                    : 'fact only, values never read',
              },
              {
                key: 'reported',
                label: 'Reported',
                value: f.reported,
                tone: 'good',
                note: `${f.reportedAfterClick} after clicking`,
              },
            ]}
          />
          <p className="small muted">Landing page: {LANDING_LABEL[run.config.landing]}.</p>
        </section>
        <section className="sheet" aria-labelledby="race-title">
          <div className="fig">Fig. 3</div>
          <h2 id="race-title">Clicks against reports</h2>
          <CumulativeChart
            clicks={cumulativeSeries(run.result, 'clicked', 5, cumHorizon)}
            reports={cumulativeSeries(run.result, 'reported', 5, cumHorizon)}
            firstClick={f.timeToFirstClick}
            firstReport={f.timeToFirstReport}
            horizonMinutes={cumHorizon}
          />
          <p className="small">
            {f.timeToFirstReport !== null &&
            f.timeToFirstClick !== null &&
            f.timeToFirstReport < f.timeToFirstClick
              ? `Someone reported ${formatDuration(f.timeToFirstClick - f.timeToFirstReport)} before the first click, so the security team could have pulled the email before anyone was hooked.`
              : `${f.clicksBeforeFirstReport} people clicked before the first report reached the security team.`}
          </p>
        </section>
      </div>

      <section className="sheet" aria-labelledby="d-title">
        <div className="sheet__head">
          <div>
            <div className="fig">Fig. 4</div>
            <h2 id="d-title">By department</h2>
          </div>
          <span className="small muted">
            Groups under 5 people are hidden so no rate points at one person.
          </span>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Department</th>
                <th className="r">Sent</th>
                <th className="r">Click rate</th>
                <th className="r">Submit rate</th>
                <th className="r">Report rate</th>
              </tr>
            </thead>
            <tbody>
              {depts.map((d) => (
                <tr key={d.key}>
                  <td>{d.key}</td>
                  <td className="r num">{d.sent}</td>
                  {d.suppressed ? (
                    <td className="r muted small" colSpan={3}>
                      hidden, fewer than 5 people
                    </td>
                  ) : (
                    <>
                      <td className="r num">{pct(d.clickRate)}</td>
                      <td className="r num">{pct(d.submitRate)}</td>
                      <td className="r num">{pct(d.reportRate)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small">
          {run.enrollments.length} people were enrolled in the micro lesson automatically.{' '}
          <Link to="/training">Training status</Link>
        </p>
      </section>
    </div>
  );
}
