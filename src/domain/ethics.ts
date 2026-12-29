import type { Lure } from './lures';
import { MIN_GROUP_SIZE } from './program';
import type { CampaignConfig } from './simulate';

export type CheckStatus = 'pass' | 'warn' | 'block';

export interface PreflightCheck {
  id: string;
  status: CheckStatus;
  title: string;
  detail: string;
}

export interface PreflightInput {
  config: Pick<CampaignConfig, 'audience' | 'sendHour' | 'hrSignoff' | 'landing' | 'templateId'>;
  lure: Lure | undefined;
  recipients: number;
  excluded: number;
  previousTemplateId?: string;
}

/**
 * The program rules, checked before any campaign can launch. "block" stops the launch;
 * "warn" is allowed but shown to the program owner.
 */
export function preflight(input: PreflightInput): PreflightCheck[] {
  const { config, lure, recipients, excluded } = input;
  const checks: PreflightCheck[] = [];

  checks.push(
    lure
      ? {
          id: 'template',
          status: 'pass',
          title: 'Lure selected',
          detail: `${lure.name}, difficulty ${lure.difficulty} of 5.`,
        }
      : { id: 'template', status: 'block', title: 'Choose a lure', detail: 'A campaign needs a template.' },
  );

  checks.push(
    recipients >= MIN_GROUP_SIZE
      ? {
          id: 'audience-size',
          status: 'pass',
          title: `${recipients} recipients`,
          detail: 'Large enough to report without pointing at individuals.',
        }
      : {
          id: 'audience-size',
          status: 'block',
          title: 'Audience too small',
          detail: `Fewer than ${MIN_GROUP_SIZE} people would make results identifiable. Widen the audience.`,
        },
  );

  checks.push(
    config.audience.departments.includes('Leadership')
      ? {
          id: 'leadership',
          status: 'pass',
          title: 'Leadership included',
          detail: 'Leaders are tested like everyone else.',
        }
      : {
          id: 'leadership',
          status: 'warn',
          title: 'Leadership left out',
          detail:
            'Program rule: leaders are tested too. Excluding them is allowed for targeted campaigns, but say why.',
        },
  );

  checks.push({
    id: 'opt-outs',
    status: 'pass',
    title: excluded > 0 ? `${excluded} opted-out staff skipped` : 'No active opt-outs in this audience',
    detail: 'People on leave or with a wellbeing or accommodation opt-out never receive simulations.',
  });

  if (lure?.sensitive) {
    checks.push(
      config.hrSignoff
        ? {
            id: 'hr-signoff',
            status: 'pass',
            title: 'HR sign-off recorded',
            detail: 'Sensitive lure approved for use outside real enrollment periods.',
          }
        : {
            id: 'hr-signoff',
            status: 'block',
            title: 'HR sign-off needed',
            detail: 'This lure plays on pay or benefits. Record HR sign-off before launching.',
          },
    );
  }

  const h = config.sendHour;
  checks.push(
    h >= 7 && h <= 17
      ? {
          id: 'hours',
          status: 'pass',
          title: 'Sent in working hours',
          detail: 'Nobody is tested at home in the evening.',
        }
      : {
          id: 'hours',
          status: 'warn',
          title: 'Outside working hours',
          detail: 'Off-hours sends reach people at home. Use 7 AM to 5 PM.',
        },
  );

  if (input.previousTemplateId && input.previousTemplateId === config.templateId) {
    checks.push({
      id: 'repeat-lure',
      status: 'warn',
      title: 'Same lure as last quarter',
      detail: 'Staff talk. A repeated lure measures memory, not judgement.',
    });
  }

  checks.push({
    id: 'no-passwords',
    status: 'pass',
    title: 'Passwords are never read',
    detail:
      config.landing === 'credential'
        ? 'The lookalike page records only that a form was submitted. Field values are discarded unread.'
        : 'This landing page has no form at all.',
  });
  return checks;
}

export function canLaunch(checks: readonly PreflightCheck[]): boolean {
  return checks.every((c) => c.status !== 'block');
}
