import { describe, expect, it } from 'vitest';
import { domainOf, flagIdsUsed, isTrustedDomain, LURES, orderedFlags, TRUSTED_DOMAIN } from './lures';
import { INBOX, itemMessage } from '../data/inbox';

const allUrls = (body: (typeof LURES)[number]['body']) =>
  body.flatMap((p) => p.flatMap((s) => (typeof s !== 'string' && s.href ? [s.href] : [])));

describe('lure library', () => {
  it('has 6 to 8 templates with unique ids across all difficulties', () => {
    expect(LURES.length).toBeGreaterThanOrEqual(6);
    expect(LURES.length).toBeLessThanOrEqual(8);
    expect(new Set(LURES.map((l) => l.id)).size).toBe(LURES.length);
    expect(new Set(LURES.map((l) => l.difficulty)).size).toBeGreaterThanOrEqual(4);
  });

  for (const lure of LURES) {
    describe(lure.id, () => {
      it('every flag is used in the message and every used flag is defined', () => {
        const defined = new Set(lure.flags.map((f) => f.id));
        expect(defined.size).toBe(lure.flags.length);
        expect(flagIdsUsed(lure)).toEqual(defined);
        expect(lure.flags.length).toBeGreaterThanOrEqual(3);
      });

      it('only uses reserved .example domains, never our own for the sender', () => {
        const domains = [
          domainOf(lure.from.address),
          ...(lure.replyTo ? [domainOf(lure.replyTo.address)] : []),
          ...allUrls(lure.body).map(domainOf),
        ];
        for (const d of domains) expect(d.endsWith('.example')).toBe(true);
        expect(isTrustedDomain(domainOf(lure.from.address))).toBe(false);
      });

      it('numbers flags in reading order', () => {
        expect(orderedFlags(lure).map((f) => f.id)).toEqual([...flagIdsUsed(lure)]);
      });
    });
  }

  it('genuine inbox mail comes from our domain and links only to it', () => {
    for (const item of INBOX.filter((i) => i.kind === 'safe')) {
      const m = itemMessage(item);
      expect(isTrustedDomain(domainOf(m.from.address))).toBe(true);
      for (const u of allUrls(m.body)) expect(isTrustedDomain(domainOf(u))).toBe(true);
      expect(flagIdsUsed(m).size).toBe(0);
    }
  });
});

describe('domain helpers', () => {
  it('extracts domains from addresses and URLs', () => {
    expect(domainOf('Pat <pat@Mail.Cedarlinehealth.example>'.replace(/.*</, '').replace('>', ''))).toBe(
      'mail.cedarlinehealth.example',
    );
    expect(domainOf('https://login.cedarline-health.example/reset?x=1')).toBe(
      'login.cedarline-health.example',
    );
  });

  it('trusts only our domain and its subdomains, not lookalikes', () => {
    expect(isTrustedDomain(TRUSTED_DOMAIN)).toBe(true);
    expect(isTrustedDomain('intranet.cedarlinehealth.example')).toBe(true);
    expect(isTrustedDomain('cedarlinehealth-benefits.example')).toBe(false);
    expect(isTrustedDomain('cedarlinehealth.example.evil.example')).toBe(false);
    expect(isTrustedDomain('xcedarlinehealth.example')).toBe(false);
  });
});
