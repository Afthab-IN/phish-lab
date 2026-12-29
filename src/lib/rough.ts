import { hashString } from '../domain/prng';

/** A hand-drawn looking ellipse: slightly more than one turn, with a low-frequency wobble. */
export function roughEllipsePath(seed: string, w = 100, h = 40): string {
  const h1 = hashString(seed);
  const phase = (h1 % 628) / 100;
  const start = ((h1 >> 3) % 628) / 100;
  const turns = 1.08 + ((h1 >> 5) % 10) / 100;
  const pts: string[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = start + (i / steps) * Math.PI * 2 * turns;
    const wobble = 1 + 0.035 * Math.sin(3 * t + phase) + (i / steps) * 0.05;
    const x = w / 2 + (w / 2 - 2) * wobble * Math.cos(t);
    const y = h / 2 + (h / 2 - 2) * wobble * Math.sin(t);
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return pts.join(' ');
}
