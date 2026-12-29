import type { EventType, SimEvent, SimResult } from './simulate';

export interface Funnel {
  sent: number;
  opened: number;
  clicked: number;
  submitted: number;
  reported: number;
  /** Reported after having clicked. Still a good outcome: it lets IT respond. */
  reportedAfterClick: number;
  openRate: number;
  clickRate: number;
  submitRate: number;
  reportRate: number;
  /** Share of clickers who went on to submit. */
  clickToSubmit: number;
  /** Minutes from first delivery to the first click / report. Null when it never happened. */
  timeToFirstClick: number | null;
  timeToFirstReport: number | null;
  medianOpenToClick: number | null;
  medianOpenToReport: number | null;
  /** Clicks that landed before the first report reached the security team. */
  clicksBeforeFirstReport: number;
}

export function rate(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/** First event of each type per person. Duplicate events never inflate the funnel. */
export function firstEvents(events: readonly SimEvent[]): Map<EventType, Map<string, number>> {
  const out = new Map<EventType, Map<string, number>>();
  for (const e of events) {
    let m = out.get(e.type);
    if (!m) {
      m = new Map();
      out.set(e.type, m);
    }
    const prev = m.get(e.staffId);
    if (prev === undefined || e.t < prev) m.set(e.staffId, e.t);
  }
  return out;
}

export function computeFunnel(result: SimResult): Funnel {
  const recipients = new Set(result.recipients);
  const first = firstEvents(result.events.filter((e) => recipients.has(e.staffId)));
  const get = (t: EventType) => first.get(t) ?? new Map<string, number>();
  const delivered = get('delivered');
  const opened = get('opened');
  const clicked = get('clicked');
  const submitted = get('submitted');
  const reported = get('reported');

  const sent = delivered.size;
  const start = delivered.size ? Math.min(...delivered.values()) : 0;
  const firstClick = clicked.size ? Math.min(...clicked.values()) : null;
  const firstReport = reported.size ? Math.min(...reported.values()) : null;

  const openToClick: number[] = [];
  for (const [id, t] of clicked) {
    const o = opened.get(id);
    if (o !== undefined) openToClick.push(t - o);
  }
  const openToReport: number[] = [];
  let reportedAfterClick = 0;
  for (const [id, t] of reported) {
    const o = opened.get(id);
    if (o !== undefined) openToReport.push(t - o);
    const c = clicked.get(id);
    if (c !== undefined && c <= t) reportedAfterClick++;
  }
  const clicksBeforeFirstReport =
    firstReport === null ? clicked.size : [...clicked.values()].filter((t) => t < firstReport).length;

  return {
    sent,
    opened: opened.size,
    clicked: clicked.size,
    submitted: submitted.size,
    reported: reported.size,
    reportedAfterClick,
    openRate: rate(opened.size, sent),
    clickRate: rate(clicked.size, sent),
    submitRate: rate(submitted.size, sent),
    reportRate: rate(reported.size, sent),
    clickToSubmit: rate(submitted.size, clicked.size),
    timeToFirstClick: firstClick === null ? null : firstClick - start,
    timeToFirstReport: firstReport === null ? null : firstReport - start,
    medianOpenToClick: median(openToClick),
    medianOpenToReport: median(openToReport),
    clicksBeforeFirstReport,
  };
}

/** Cumulative unique people per event type, sampled every `step` minutes up to `horizon`. */
export function cumulativeSeries(
  result: SimResult,
  type: EventType,
  step: number,
  horizon: number,
): { t: number; n: number }[] {
  const times = [...(firstEvents(result.events).get(type)?.values() ?? [])].sort((a, b) => a - b);
  const out: { t: number; n: number }[] = [];
  let i = 0;
  for (let t = 0; t <= horizon + 1e-9; t += step) {
    while (i < times.length && (times[i] as number) <= t) i++;
    out.push({ t, n: i });
  }
  return out;
}

/** Format minutes as "4 min", "2 h 05 min" or "1 d 3 h". */
export function formatDuration(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes)) return 'never';
  if (minutes < 1) return `${Math.round(minutes * 60)} s`;
  const total = Math.round(minutes);
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h < 24) return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')} min`;
  const d = Math.floor(h / 24);
  return `${d} d ${h % 24} h`;
}

export function pct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}
