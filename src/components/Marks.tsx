import { useMemo, type ReactNode } from 'react';
import { hashString } from '../domain/prng';
import { roughEllipsePath } from '../lib/rough';

export function FlagNumber({ n, active }: { n: number; active?: boolean }) {
  return (
    <span className={`flag-num${active ? ' is-active' : ''}`} aria-hidden="true">
      {n}
    </span>
  );
}

interface FlaggedProps {
  n: number;
  seed: string;
  active?: boolean;
  children: ReactNode;
  /** Long passages get a marker highlight instead of a circle. */
  long?: boolean;
  label: string;
}

/** Wraps a red flag inside the email with a hand-drawn circle (or highlight) and its number. */
export function Flagged({ n, seed, active, children, long, label }: FlaggedProps) {
  const d = useMemo(() => roughEllipsePath(seed), [seed]);
  if (long) {
    return (
      <mark className={`flag-hl${active ? ' is-active' : ''}`}>
        <span className="sr-only">
          Red flag {n}: {label}.{' '}
        </span>
        {children}
        <FlagNumber n={n} active={active} />
      </mark>
    );
  }
  return (
    <span className={`flagged${active ? ' is-active' : ''}`}>
      <span className="sr-only">
        Red flag {n}: {label}.{' '}
      </span>
      {children}
      <svg className="flagged__mark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <path d={d} pathLength={1} vectorEffect="non-scaling-stroke" />
      </svg>
      <FlagNumber n={n} active={active} />
    </span>
  );
}

/** A loose hand-drawn arrow used beside margin notes. */
export function DrawnArrow({ className }: { className?: string }) {
  return (
    <svg className={`drawn-arrow${className ? ` ${className}` : ''}`} viewBox="0 0 60 24" aria-hidden="true">
      <path d="M2 14 C 14 6, 30 18, 52 11" pathLength={1} />
      <path d="M44 4 L 54 11 L 45 19" pathLength={1} />
    </svg>
  );
}

/** Rough underline for emphasis in headings and notes. */
export function Scribble({ seed = 'u', className }: { seed?: string; className?: string }) {
  const h = hashString(seed);
  const a = 4 + (h % 5);
  const b = 8 - (h % 4);
  return (
    <svg
      className={`scribble${className ? ` ${className}` : ''}`}
      viewBox="0 0 200 14"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={`M2 ${a} C 50 ${b + 2}, 120 2, 198 ${b}`} pathLength={1} vectorEffect="non-scaling-stroke" />
      <path
        d={`M10 ${b + 3} C 70 ${a + 6}, 140 ${a + 1}, 190 ${b + 4}`}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
