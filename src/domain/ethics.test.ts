import { describe, expect, it } from 'vitest';
import { canLaunch, preflight, type PreflightInput } from './ethics';
import { getLure } from './lures';
import { DEPARTMENTS, LOCATIONS } from './org';

const base: PreflightInput = {
  config: {
    templateId: 'voicemail',
    audience: { departments: [...DEPARTMENTS], locations: [...LOCATIONS] },
    sendHour: 10,
    landing: 'credential',
  },
  lure: getLure('voicemail'),
  recipients: 120,
  excluded: 2,
};
const status = (input: PreflightInput, id: string) => preflight(input).find((c) => c.id === id)?.status;

describe('pre-flight rules', () => {
  it('passes a normal campaign', () => {
    const checks = preflight(base);
    expect(canLaunch(checks)).toBe(true);
    expect(checks.every((c) => c.status === 'pass')).toBe(true);
  });

  it('blocks without a lure', () => {
    expect(canLaunch(preflight({ ...base, lure: undefined }))).toBe(false);
  });

  it('blocks audiences small enough to identify people', () => {
    expect(status({ ...base, recipients: 4 }, 'audience-size')).toBe('block');
    expect(status({ ...base, recipients: 5 }, 'audience-size')).toBe('pass');
  });

  it('warns when leadership is left out', () => {
    const noLeaders = {
      ...base,
      config: { ...base.config, audience: { ...base.config.audience, departments: ['Clinical' as const] } },
    };
    expect(status(noLeaders, 'leadership')).toBe('warn');
    expect(canLaunch(preflight(noLeaders))).toBe(true);
  });

  it('blocks sensitive lures until HR signs off', () => {
    const benefits: PreflightInput = {
      ...base,
      lure: getLure('benefits'),
      config: { ...base.config, templateId: 'benefits' },
    };
    expect(status(benefits, 'hr-signoff')).toBe('block');
    expect(canLaunch(preflight(benefits))).toBe(false);
    const signed = { ...benefits, config: { ...benefits.config, hrSignoff: true } };
    expect(status(signed, 'hr-signoff')).toBe('pass');
    expect(canLaunch(preflight(signed))).toBe(true);
  });

  it('only asks for HR sign-off on sensitive lures', () => {
    expect(status(base, 'hr-signoff')).toBeUndefined();
  });

  it('warns on sends outside 7 AM to 5 PM', () => {
    expect(status({ ...base, config: { ...base.config, sendHour: 6 } }, 'hours')).toBe('warn');
    expect(status({ ...base, config: { ...base.config, sendHour: 18 } }, 'hours')).toBe('warn');
    expect(status({ ...base, config: { ...base.config, sendHour: 7 } }, 'hours')).toBe('pass');
  });

  it('warns when the same lure ran last time', () => {
    expect(status({ ...base, previousTemplateId: 'voicemail' }, 'repeat-lure')).toBe('warn');
    expect(status({ ...base, previousTemplateId: 'parcel' }, 'repeat-lure')).toBeUndefined();
  });

  it('always states that passwords are never read', () => {
    expect(status(base, 'no-passwords')).toBe('pass');
  });
});
