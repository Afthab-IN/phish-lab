import { hashString } from './prng';

/**
 * Certificate ids look like PL-7K3M-Q9XA-R.
 *
 * - 8 payload characters in Crockford base32 (no I, L, O or U, so ids survive being read aloud
 *   or copied by hand), derived from a hash of holder, lesson, issue time and a nonce.
 * - 1 check character computed with the Luhn mod N algorithm over the same alphabet. It catches
 *   every single-character typo and most swaps of neighbouring characters, so a mistyped id is
 *   rejected before any lookup happens.
 */

export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const N = ALPHABET.length;
export const ID_PREFIX = 'PL';

function codePoint(ch: string): number {
  const i = ALPHABET.indexOf(ch);
  if (i < 0) throw new Error(`Invalid character ${ch}`);
  return i;
}

/** Luhn mod N check character for a payload in ALPHABET. */
export function luhnCheckChar(payload: string): string {
  let factor = 2;
  let sum = 0;
  for (let i = payload.length - 1; i >= 0; i--) {
    let addend = factor * codePoint(payload[i] as string);
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / N) + (addend % N);
    sum += addend;
  }
  return ALPHABET[(N - (sum % N)) % N] as string;
}

export function luhnValid(payloadWithCheck: string): boolean {
  if (payloadWithCheck.length < 2) return false;
  let factor = 1;
  let sum = 0;
  for (let i = payloadWithCheck.length - 1; i >= 0; i--) {
    const cp = ALPHABET.indexOf(payloadWithCheck[i] as string);
    if (cp < 0) return false;
    let addend = factor * cp;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / N) + (addend % N);
    sum += addend;
  }
  return sum % N === 0;
}

function toBase32(value: number, length: number): string {
  let v = value;
  let out = '';
  for (let i = 0; i < length; i++) {
    out = (ALPHABET[v % N] as string) + out;
    v = Math.floor(v / N);
  }
  return out;
}

export interface CertificateSeed {
  holderId: string;
  lessonId: string;
  issuedAt: string;
  nonce?: number;
}

export function generateCertificateId(seed: CertificateSeed): string {
  const h = hashString(`${seed.holderId}|${seed.lessonId}|${seed.issuedAt}|${seed.nonce ?? 0}`);
  // 40 bits of the 53 bit hash fill exactly 8 base32 characters.
  const payload = toBase32(h % 2 ** 40, 8);
  const check = luhnCheckChar(payload);
  return `${ID_PREFIX}-${payload.slice(0, 4)}-${payload.slice(4)}-${check}`;
}

/** Generates an id that is not already taken, by bumping the nonce. */
export function generateUniqueCertificateId(seed: CertificateSeed, taken: (id: string) => boolean): string {
  for (let nonce = seed.nonce ?? 0; nonce < (seed.nonce ?? 0) + 1000; nonce++) {
    const id = generateCertificateId({ ...seed, nonce });
    if (!taken(id)) return id;
  }
  throw new Error('Could not find a free certificate id');
}

export type ParseResult =
  { ok: true; id: string } | { ok: false; reason: 'format' | 'checksum'; normalised: string };

/**
 * Normalises user input the way Crockford base32 intends: case-insensitive, O reads as 0, I and L
 * read as 1, spaces and hyphens ignored. Then checks length, prefix and the check character.
 */
export function parseCertificateId(input: string): ParseResult {
  const cleaned = input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  // The prefix "PL" becomes "P1" after the L to 1 mapping, so accept either form.
  const body = cleaned.startsWith('PL')
    ? cleaned.slice(2)
    : cleaned.startsWith('P1')
      ? cleaned.slice(2)
      : null;
  if (body === null || body.length !== 9 || [...body].some((c) => !ALPHABET.includes(c))) {
    return { ok: false, reason: 'format', normalised: cleaned };
  }
  if (!luhnValid(body)) return { ok: false, reason: 'checksum', normalised: cleaned };
  return { ok: true, id: `${ID_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8)}` };
}

export interface Certificate {
  id: string;
  holderName: string;
  /** Staff id, or "visitor" for people trying the demo. */
  holderId: string;
  lessonId: string;
  lessonTitle: string;
  score: number;
  issuedAt: string;
  campaignId?: string;
}

export type VerifyOutcome =
  | { status: 'valid'; certificate: Certificate }
  | { status: 'not-found'; id: string }
  | { status: 'malformed'; reason: 'format' | 'checksum' };

export function verifyCertificate(
  input: string,
  lookup: (id: string) => Certificate | undefined,
): VerifyOutcome {
  const parsed = parseCertificateId(input);
  if (!parsed.ok) return { status: 'malformed', reason: parsed.reason };
  const cert = lookup(parsed.id);
  return cert ? { status: 'valid', certificate: cert } : { status: 'not-found', id: parsed.id };
}
