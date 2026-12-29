import { describe, expect, it } from 'vitest';
import { clamp, expDelay, hashString, mulberry32, pick, rngFor, shuffle } from './prng';

describe('prng', () => {
  it('hashString is stable and seed sensitive', () => {
    expect(hashString('cedarline')).toBe(hashString('cedarline'));
    expect(hashString('cedarline')).not.toBe(hashString('cedarline', 1));
    expect(hashString('a')).not.toBe(hashString('b'));
  });

  it('mulberry32 is deterministic and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 2000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('rngFor keys streams by every part', () => {
    expect(rngFor('x', 1)()).toBe(rngFor('x', 1)());
    expect(rngFor('x', 1)()).not.toBe(rngFor('x', 2)());
  });

  it('shuffle is a permutation and does not mutate the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const copy = [...input];
    const out = shuffle(rngFor('s'), input);
    expect(input).toEqual(copy);
    expect([...out].sort((x, y) => x - y)).toEqual(copy);
    expect(shuffle(rngFor('s'), input)).toEqual(out);
  });

  it('pick returns a member and throws on empty', () => {
    expect(['a', 'b', 'c']).toContain(pick(rngFor('p'), ['a', 'b', 'c']));
    expect(() => pick(rngFor('p'), [])).toThrow();
  });

  it('expDelay is positive and capped', () => {
    const rng = rngFor('d');
    for (let i = 0; i < 1000; i++) {
      const d = expDelay(rng, 30, 120);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(120);
    }
  });

  it('clamp', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.4, 0, 1)).toBe(0.4);
  });
});
