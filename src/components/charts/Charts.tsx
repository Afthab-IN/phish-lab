import { useId } from 'react';
import { formatDuration, pct } from '../../domain/funnel';
import type { RiskBand } from '../../domain/risk';

/* Shared SVG defs: halftone dot screens like a riso print. */
export function Halftones({ id }: { id: string }) {
  return (
    <defs>
      <pattern
        id={`${id}-dots-blue`}
        width="5"
        height="5"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(20)"
      >
        <rect width="5" height="5" fill="var(--blue-wash)" />
        <circle cx="2.5" cy="2.5" r="1.5" fill="var(--blue)" />
      </pattern>
      <pattern
        id={`${id}-dots-pink`}
        width="5"
        height="5"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="5" height="5" fill="var(--pink-wash)" />
        <circle cx="2.5" cy="2.5" r="1.6" fill="var(--pink)" />
      </pattern>
    </defs>
  );
}

export interface TrendSeries {
  key: string;
  label: string;
  values: (number | null)[];
  ink: 'blue' | 'pink' | 'ink';
  dashed?: boolean;
  /** Value formatter for point labels. Defaults to percent. */
  format?: (v: number) => string;
}

interface TrendChartProps {
  title: string;
  xLabels: string[];
  series: TrendSeries[];
  yMax?: number;
  yTicks?: number[];
  yFormat?: (v: number) => string;
  height?: number;
  /** viewBox width: match roughly the rendered width so labels stay a readable size. */
  width?: number;
}

const INK: Record<TrendSeries['ink'], string> = {
  blue: 'var(--blue)',
  pink: 'var(--pink)',
  ink: 'var(--ink)',
};
const INK_TEXT: Record<TrendSeries['ink'], string> = {
  blue: 'var(--blue-ink)',
  pink: 'var(--pink-ink)',
  ink: 'var(--ink)',
};

/** Line chart on graph paper. Accessible via an equivalent data table for screen readers. */
export function TrendChart({
  title,
  xLabels,
  series,
  yMax = 0.4,
  yTicks = [0, 0.1, 0.2, 0.3, 0.4],
  yFormat = (v) => `${Math.round(v * 100)}%`,
  height = 260,
  width = 640,
}: TrendChartProps) {
  const id = useId().replace(/:/g, '');
  const W = width;
  const H = height;
  const m = { l: 44, r: 64, t: 16, b: 34 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const x = (i: number) => m.l + (xLabels.length === 1 ? iw / 2 : (i / (xLabels.length - 1)) * iw);
  const y = (v: number) => m.t + ih - (Math.min(v, yMax) / yMax) * ih;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t`} className="chart__svg">
        <title id={`${id}-t`}>{title}</title>
        <Halftones id={id} />
        {/* graph paper */}
        {Array.from({ length: Math.round(iw / 17) + 1 }, (_, i) => (
          <line
            key={`gx${i}`}
            x1={m.l + i * 17}
            x2={m.l + i * 17}
            y1={m.t}
            y2={m.t + ih}
            className="chart__paper"
          />
        ))}
        {Array.from({ length: 13 }, (_, i) => (
          <line
            key={`gy${i}`}
            y1={m.t + (i * ih) / 12}
            y2={m.t + (i * ih) / 12}
            x1={m.l}
            x2={m.l + iw}
            className="chart__paper"
          />
        ))}
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={m.l + iw} y1={y(t)} y2={y(t)} className="chart__grid" />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className="chart__tick">
              {yFormat(t)}
            </text>
          </g>
        ))}
        {xLabels.map((l, i) => (
          <text key={l + i} x={x(i)} y={H - 10} textAnchor="middle" className="chart__tick">
            {l}
          </text>
        ))}
        <line x1={m.l} x2={m.l + iw} y1={m.t + ih} y2={m.t + ih} className="chart__axis" />
        {series.map((s) => {
          const pts = s.values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const)));
          const d = pts
            .map((p, i) =>
              p ? `${i === 0 || !pts[i - 1] ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}` : '',
            )
            .join(' ');
          const lastIdx = s.values.reduce<number>((acc, v, i) => (v !== null ? i : acc), -1);
          const last = s.values[lastIdx];
          const fmt = s.format ?? ((v: number) => pct(v, 0));
          return (
            <g key={s.key} className="chart__series">
              <path
                d={d}
                fill="none"
                stroke={INK[s.ink]}
                strokeWidth={3}
                strokeDasharray={s.dashed ? '7 5' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {pts.map((p, i) =>
                p ? (
                  <circle
                    key={i}
                    cx={p[0]}
                    cy={p[1]}
                    r={5}
                    fill="var(--paper-hi)"
                    stroke={INK[s.ink]}
                    strokeWidth={2.5}
                  />
                ) : null,
              )}
              {last !== null && last !== undefined && lastIdx >= 0 && (
                <text x={x(lastIdx) + 10} y={y(last) + 4} className="chart__label" fill={INK_TEXT[s.ink]}>
                  {fmt(last)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="chart__legend">
        {series.map((s) => (
          <span key={s.key} className="legend-item">
            <svg width="26" height="10" aria-hidden="true">
              <line
                x1="1"
                x2="25"
                y1="5"
                y2="5"
                stroke={INK[s.ink]}
                strokeWidth="3"
                strokeDasharray={s.dashed ? '6 4' : undefined}
              />
            </svg>
            {s.label}
          </span>
        ))}
      </figcaption>
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {xLabels.map((l, i) => (
              <tr key={l + i}>
                <th scope="row">{l}</th>
                {series.map((s) => {
                  const v = s.values[i];
                  return (
                    <td key={s.key}>
                      {v === null || v === undefined ? 'n/a' : (s.format ?? ((n: number) => pct(n, 1)))(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export interface FunnelStage {
  key: string;
  label: string;
  value: number;
  note?: string;
  tone: 'blue' | 'pink' | 'good';
}

/** Funnel as horizontal bars, each scaled to the number sent. */
export function FunnelBars({ stages, base }: { stages: FunnelStage[]; base: number }) {
  return (
    <ol className="funnel" aria-label="Campaign funnel">
      {stages.map((s) => {
        const share = base > 0 ? s.value / base : 0;
        return (
          <li key={s.key} className={`funnel__row funnel__row--${s.tone}`}>
            <span className="funnel__label">
              {s.label}
              {s.note && <span className="funnel__note">{s.note}</span>}
            </span>
            <span className="funnel__track" aria-hidden="true">
              <span
                className="funnel__bar"
                style={{ width: `${Math.max(share * 100, s.value > 0 ? 0.8 : 0)}%` }}
              />
            </span>
            <span className="funnel__value num">
              {s.value}
              <span className="muted"> {pct(share, 1)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

interface CumulativeProps {
  clicks: { t: number; n: number }[];
  reports: { t: number; n: number }[];
  firstClick: number | null;
  firstReport: number | null;
  horizonMinutes: number;
}

/** Clicks against reports over the first hours. The gap between the two lines is the exposure window. */
export function CumulativeChart({
  clicks,
  reports,
  firstClick,
  firstReport,
  horizonMinutes,
}: CumulativeProps) {
  const id = useId().replace(/:/g, '');
  const W = 560;
  const H = 240;
  const m = { l: 36, r: 16, t: 26, b: 32 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const maxN = Math.max(4, ...clicks.map((c) => c.n), ...reports.map((r) => r.n));
  const x = (t: number) => m.l + (Math.min(t, horizonMinutes) / horizonMinutes) * iw;
  const y = (n: number) => m.t + ih - (n / maxN) * ih;
  const step = (pts: { t: number; n: number }[]) =>
    pts
      .map(
        (p, i) =>
          `${i === 0 ? 'M' : 'H'}${x(p.t).toFixed(1)}${i === 0 ? ` ${y(p.n).toFixed(1)}` : ` V${y(p.n).toFixed(1)}`}`,
      )
      .join(' ');
  const hours = Math.round(horizonMinutes / 60);
  const title = `Cumulative clicks and reports over the first ${hours} hours`;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="chart__svg">
        <title id={`${id}-t`}>{title}</title>
        <desc id={`${id}-d`}>
          First click after {formatDuration(firstClick)}, first report after {formatDuration(firstReport)}.
        </desc>
        {Array.from({ length: hours + 1 }, (_, i) => (
          <g key={i}>
            <line x1={x(i * 60)} x2={x(i * 60)} y1={m.t} y2={m.t + ih} className="chart__paper" />
            <text x={x(i * 60)} y={H - 10} textAnchor="middle" className="chart__tick">
              {i}h
            </text>
          </g>
        ))}
        <line x1={m.l} x2={m.l + iw} y1={m.t + ih} y2={m.t + ih} className="chart__axis" />
        <text x={m.l - 6} y={y(maxN) + 4} textAnchor="end" className="chart__tick">
          {maxN}
        </text>
        <text x={m.l - 6} y={m.t + ih + 4} textAnchor="end" className="chart__tick">
          0
        </text>
        <path d={step(clicks)} fill="none" stroke="var(--pink)" strokeWidth={3} />
        <path d={step(reports)} fill="none" stroke="var(--blue)" strokeWidth={3} />
        {firstClick !== null && firstClick <= horizonMinutes && (
          <g>
            <line
              x1={x(firstClick)}
              x2={x(firstClick)}
              y1={m.t - 4}
              y2={m.t + ih}
              stroke="var(--pink-ink)"
              strokeDasharray="3 3"
            />
            <text x={x(firstClick) + 4} y={m.t - 8} className="chart__label" fill="var(--pink-ink)">
              first click {formatDuration(firstClick)}
            </text>
          </g>
        )}
        {firstReport !== null && firstReport <= horizonMinutes && (
          <g>
            <line
              x1={x(firstReport)}
              x2={x(firstReport)}
              y1={m.t + 14}
              y2={m.t + ih}
              stroke="var(--blue-ink)"
              strokeDasharray="3 3"
            />
            <text x={x(firstReport) + 4} y={m.t + 26} className="chart__label" fill="var(--blue-ink)">
              first report {formatDuration(firstReport)}
            </text>
          </g>
        )}
      </svg>
      <figcaption className="chart__legend">
        <span className="legend-item">
          <span className="swatch swatch--pink" aria-hidden="true" />
          People who clicked
        </span>
        <span className="legend-item">
          <span className="swatch swatch--blue" aria-hidden="true" />
          People who reported
        </span>
      </figcaption>
    </figure>
  );
}

const BAND_RANGES: { band: RiskBand; from: number; to: number }[] = [
  { band: 'Low', from: 0, to: 25 },
  { band: 'Moderate', from: 25, to: 45 },
  { band: 'Elevated', from: 45, to: 65 },
  { band: 'High', from: 65, to: 100 },
];

/** Band scale with a marker for the current score and an optional ghost marker for the previous one. */
export function RiskScale({ score, previous }: { score: number; previous?: number | null }) {
  return (
    <div
      className="risk-scale"
      role="img"
      aria-label={`Score ${score} on a 0 to 100 scale${previous != null ? `, previously ${previous}` : ''}`}
    >
      <div className="risk-scale__bands">
        {BAND_RANGES.map((b) => (
          <span
            key={b.band}
            className={`risk-scale__band risk-scale__band--${b.band.toLowerCase()}`}
            style={{ flexGrow: b.to - b.from }}
          >
            {b.band}
          </span>
        ))}
      </div>
      {previous != null && (
        <span className="risk-scale__marker risk-scale__marker--prev" style={{ left: `${previous}%` }} />
      )}
      <span className="risk-scale__marker" style={{ left: `${Math.min(100, score)}%` }} />
      <div className="risk-scale__ticks num" aria-hidden="true">
        {[0, 25, 45, 65, 100].map((t) => (
          <span key={t} style={{ left: `${t}%` }}>
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}
