import { describe, expect, it } from 'vitest';
import {
  ALPHABET,
  generateCertificateId,
  generateUniqueCertificateId,
  luhnCheckChar,
  luhnValid,
  parseCertificateId,
  verifyCertificate,
  type Certificate,
} from './certificate';

const seed = { holderId: 's-001', lessonId: 'five-second-check', issuedAt: '2026-03-12T15:00:00.000Z' };
const ID_RE = /^PL-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]$/;

describe('certificate ids', () => {
  it('uses Crockford base32 without I, L, O or U', () => {
    expect(ALPHABET).toHaveLength(32);
    for (const c of 'ILOU') expect(ALPHABET).not.toContain(c);
  });

  it('generates well formed, deterministic ids', () => {
    const id = generateCertificateId(seed);
    expect(id).toMatch(ID_RE);
    expect(generateCertificateId(seed)).toBe(id);
    expect(generateCertificateId({ ...seed, holderId: 's-002' })).not.toBe(id);
  });

  it('every generated id passes its own check', () => {
    for (let i = 0; i < 500; i++) {
      const id = generateCertificateId({ ...seed, nonce: i });
      expect(parseCertificateId(id)).toEqual({ ok: true, id });
    }
  });

  it('has no collisions across a realistic volume', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 5000; i++) ids.add(generateCertificateId({ ...seed, holderId: `s-${i}` }));
    expect(ids.size).toBe(5000);
  });

  it('generateUniqueCertificateId skips ids already taken', () => {
    const first = generateCertificateId(seed);
    const id = generateUniqueCertificateId(seed, (x) => x === first);
    expect(id).not.toBe(first);
    expect(id).toMatch(ID_RE);
  });

  it('Luhn mod 32 catches every single character substitution', () => {
    const body = generateCertificateId(seed).replace(/^PL-|-/g, '');
    expect(luhnValid(body)).toBe(true);
    for (let pos = 0; pos < body.length; pos++) {
      for (const c of ALPHABET) {
        if (c === body[pos]) continue;
        const typo = body.slice(0, pos) + c + body.slice(pos + 1);
        expect(luhnValid(typo)).toBe(false);
      }
    }
  });

  it('Luhn mod 32 catches every adjacent swap except its one known blind spot, 0 and Z', () => {
    const missed = new Set<string>();
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 32; j++) {
        if (i === j) continue;
        for (let pos = 0; pos < 7; pos++) {
          const chars = Array.from({ length: 8 }, (_, k) => ALPHABET[(k * 7 + 3) % 32]!);
          chars[pos] = ALPHABET[i]!;
          chars[pos + 1] = ALPHABET[j]!;
          const payload = chars.join('');
          const body = payload + luhnCheckChar(payload);
          const swapped = body.slice(0, pos) + body[pos + 1] + body[pos] + body.slice(pos + 2);
          if (luhnValid(swapped)) missed.add([ALPHABET[i], ALPHABET[j]].sort().join(''));
        }
      }
    }
    expect([...missed]).toEqual(['0Z']);
  });

  it('check char is computed over the payload only', () => {
    const id = generateCertificateId(seed);
    const payload = id.replace(/^PL-|-/g, '').slice(0, 8);
    expect(id.endsWith(luhnCheckChar(payload))).toBe(true);
  });
});

describe('parseCertificateId', () => {
  const id = generateCertificateId(seed);

  it('accepts sloppy but unambiguous input', () => {
    const sloppy = id.toLowerCase().replace(/-/g, ' ');
    expect(parseCertificateId(sloppy)).toEqual({ ok: true, id });
    expect(parseCertificateId(id.replace(/-/g, ''))).toEqual({ ok: true, id });
    expect(parseCertificateId(id.replace(/0/g, 'O').replace(/1/g, 'I'))).toEqual({ ok: true, id });
  });

  it('rejects the wrong shape as a format error', () => {
    expect(parseCertificateId('')).toMatchObject({ ok: false, reason: 'format' });
    expect(parseCertificateId('PL-1234')).toMatchObject({ ok: false, reason: 'format' });
    expect(parseCertificateId('XX-ABCD-EFGH-J')).toMatchObject({ ok: false, reason: 'format' });
    expect(parseCertificateId('PL-ABCD-EFGH-U')).toMatchObject({ ok: false, reason: 'format' });
  });

  it('rejects a typo as a checksum error', () => {
    const last = id.at(-1)!;
    const other = ALPHABET[(ALPHABET.indexOf(last) + 1) % 32]!;
    expect(parseCertificateId(id.slice(0, -1) + other)).toMatchObject({ ok: false, reason: 'checksum' });
  });
});

describe('verifyCertificate', () => {
  const id = generateCertificateId(seed);
  const cert: Certificate = {
    id,
    holderName: 'Ana Hernandez',
    holderId: 's-001',
    lessonId: 'five-second-check',
    lessonTitle: 'The five-second check',
    score: 100,
    issuedAt: seed.issuedAt,
  };
  const lookup = (x: string) => (x === id ? cert : undefined);

  it('finds a real certificate from sloppy input', () => {
    expect(verifyCertificate(id.toLowerCase(), lookup)).toEqual({ status: 'valid', certificate: cert });
  });

  it('reports a well formed id that was never issued', () => {
    const other = generateCertificateId({ ...seed, nonce: 99 });
    expect(verifyCertificate(other, lookup)).toEqual({ status: 'not-found', id: other });
  });

  it('reports malformed input without looking it up', () => {
    let called = false;
    expect(verifyCertificate('hello', (x) => ((called = true), lookup(x)))).toEqual({
      status: 'malformed',
      reason: 'format',
    });
    expect(called).toBe(false);
  });
});
