/**
 * Lure templates. Every sender and link uses a reserved .example domain so nothing here can ever
 * point at a real site. Cedarline's genuine domain is cedarlinehealth.example; every lure is built
 * around a believable deviation from it.
 */

export type FlagKind =
  'sender' | 'reply-to' | 'urgency' | 'link' | 'greeting' | 'request' | 'context' | 'attachment' | 'pressure';

export const FLAG_KIND_LABEL: Record<FlagKind, string> = {
  sender: 'Lookalike sender',
  'reply-to': 'Reply-to mismatch',
  urgency: 'Manufactured urgency',
  link: 'Mismatched link',
  greeting: 'Generic greeting',
  request: 'Unusual request',
  context: 'Out of context',
  attachment: 'Suspicious file',
  pressure: 'Pressure or threat',
};

export interface RedFlag {
  id: string;
  kind: FlagKind;
  title: string;
  detail: string;
}

/** A run of body text. Links carry their real destination, which may differ from what they claim. */
export interface Segment {
  text: string;
  flag?: string;
  href?: string;
}
export type Paragraph = (string | Segment)[];

export type LandingKind = 'credential' | 'attachment' | 'click-only';

export const LANDING_LABEL: Record<LandingKind, string> = {
  credential: 'Lookalike sign-in page (submission recorded, password never read)',
  attachment: 'Fake file download (opening recorded, nothing downloads)',
  'click-only': 'Straight to the teachable moment',
};

export type Difficulty = 1 | 2 | 3 | 4 | 5;

export interface MailMessage {
  id: string;
  from: { name: string; address: string; flag?: string };
  replyTo?: { address: string; flag?: string };
  subject: string;
  subjectFlag?: string;
  preview: string;
  /** Paragraphs. `{first}` is replaced with the recipient's first name. */
  body: Paragraph[];
  signature?: string[];
  /** Optional file card shown above the body (shared documents, invoices). */
  attachment?: { name: string; size: string; flag?: string };
}

export interface Lure extends MailMessage {
  name: string;
  category: 'Credential harvest' | 'Payment fraud' | 'Malicious file' | 'Delivery scam';
  difficulty: Difficulty;
  landing: LandingKind;
  /** Lures that play on pay, benefits or job security need HR sign-off before use. */
  sensitive?: boolean;
  flags: RedFlag[];
  whyItWorks: string;
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  1: 'Obvious',
  2: 'Easy',
  3: 'Moderate',
  4: 'Hard',
  5: 'Expert',
};

export const LURES: readonly Lure[] = [
  {
    id: 'password-expiry',
    name: 'Password expiry notice',
    category: 'Credential harvest',
    difficulty: 2,
    landing: 'credential',
    from: {
      name: 'Cedarline IT Service Desk',
      address: 'it-servicedesk@cedarline-health.example',
      flag: 'pe-sender',
    },
    subject: 'Your password expires in 24 hours: action required',
    subjectFlag: 'pe-urgency',
    preview: 'Our records show the password for your Cedarline account will expire in 24 hours.',
    body: [
      [{ text: 'Dear user,', flag: 'pe-greeting' }],
      [
        'Our records show the password for your Cedarline account will expire in 24 hours. To avoid losing access to email, ChartWell EHR and the time clock, please keep your current password using the secure link below.',
      ],
      [
        {
          text: 'Keep my current password',
          href: 'https://sso-cedarline-health.example/keep-password',
          flag: 'pe-link',
        },
      ],
      [
        {
          text: 'If no action is taken your account will be locked and you will need to visit the IT office in person to restore access.',
          flag: 'pe-threat',
        },
      ],
    ],
    signature: ['Thank you,', 'IT Service Desk'],
    flags: [
      {
        id: 'pe-sender',
        kind: 'sender',
        title: 'The hyphen gives it away',
        detail:
          'Cedarline mail comes from cedarlinehealth.example. This sender uses cedarline-health.example, a domain anyone could register.',
      },
      {
        id: 'pe-urgency',
        kind: 'urgency',
        title: 'A 24 hour clock',
        detail: 'Short deadlines are there to stop you thinking. Real expiry notices arrive two weeks ahead.',
      },
      {
        id: 'pe-greeting',
        kind: 'greeting',
        title: '"Dear user"',
        detail: 'Our IT team knows your name. Mass phishing kits do not.',
      },
      {
        id: 'pe-link',
        kind: 'link',
        title: 'The link is not our sign-in page',
        detail:
          'Hover first. It points to sso-cedarline-health.example, not sso.cedarlinehealth.example. And "keep your current password" is not something any real system offers.',
      },
      {
        id: 'pe-threat',
        kind: 'pressure',
        title: 'A threat of lockout',
        detail:
          'Fear of losing access is the oldest lever there is. IT will never lock you out for ignoring an email.',
      },
    ],
    whyItWorks:
      'Password notices are routine, so people act on autopilot. The lockout threat targets clinical staff who cannot afford to lose EHR access mid-shift.',
  },
  {
    id: 'voicemail',
    name: 'Missed voicemail',
    category: 'Credential harvest',
    difficulty: 3,
    landing: 'credential',
    from: { name: 'Cedarline Phone System', address: 'voicemail@cedarline-voip.example', flag: 'vm-sender' },
    subject: 'Voicemail from (828) 555-0142 (0:47)',
    preview: 'You have a new voicemail message. From (828) 555-0142, duration 0:47.',
    body: [
      ['You have a new voicemail message.'],
      ['From: (828) 555-0142', '\n', 'Duration: 0:47', '\n', 'Received: Today, 7:52 AM'],
      [{ text: 'Play message', href: 'https://voip-cedarline.example/vm/play?id=88213', flag: 'vm-link' }],
      [
        {
          text: 'For your privacy, sign in with your Cedarline email account to play the recording.',
          flag: 'vm-request',
        },
        ' ',
        { text: 'Messages are deleted from the server after 48 hours.', flag: 'vm-urgency' },
      ],
    ],
    signature: ['Unified Messaging'],
    flags: [
      {
        id: 'vm-sender',
        kind: 'sender',
        title: 'Not our phone system',
        detail:
          'Cedarline voicemail is sent by phones.cedarlinehealth.example. This one comes from a separate domain made to look related.',
      },
      {
        id: 'vm-link',
        kind: 'link',
        title: 'A link instead of an audio file',
        detail:
          'Our phones attach voicemail as a short audio file. A "play" link that leaves our domain is a lure.',
      },
      {
        id: 'vm-request',
        kind: 'request',
        title: 'Email password to hear a voicemail',
        detail:
          'There is no reason a voicemail needs your email password. That request is the whole point of the message.',
      },
      {
        id: 'vm-urgency',
        kind: 'urgency',
        title: 'A quiet deadline',
        detail:
          'Mild urgency ("deleted after 48 hours") is less obvious than a red banner, and that is why it works.',
      },
    ],
    whyItWorks:
      'Front desk and care coordination staff live on the phone. A missed call from a local area code feels like a patient waiting for a call back.',
  },
  {
    id: 'vendor-invoice',
    name: 'Vendor invoice and bank change',
    category: 'Payment fraud',
    difficulty: 4,
    landing: 'attachment',
    from: {
      name: 'Dana Whitfield, Northgate Billing Services',
      address: 'dana.whitfield@northgate-billing.example',
      flag: 'vi-sender',
    },
    replyTo: { address: 'remittance@ngbs-payments.example', flag: 'vi-replyto' },
    subject: 'RE: Invoice NGB-20931, updated remittance details',
    preview: 'Following up on invoice NGB-20931 for November clearinghouse services ($4,870.00).',
    attachment: { name: 'NGB-20931_updated.pdf.html', size: '38 KB', flag: 'vi-file' },
    body: [
      ['Hi team,'],
      [
        'Following up on invoice NGB-20931 for November clearinghouse services ($4,870.00). ',
        {
          text: 'Our bank has changed and payments sent to the old account will be returned from this month.',
          flag: 'vi-bank',
        },
      ],
      [
        'Please review the updated invoice and remittance form attached, or open it here: ',
        {
          text: 'NGB-20931_updated.pdf',
          href: 'https://files-northgate.example/d/NGB-20931_updated.pdf.html',
          flag: 'vi-file',
        },
      ],
      [
        {
          text: "We need this processed before Friday's cut-off to avoid a late fee on your account.",
          flag: 'vi-urgency',
        },
      ],
    ],
    signature: ['Thanks so much,', 'Dana Whitfield', 'Accounts Receivable, Northgate Billing Services'],
    flags: [
      {
        id: 'vi-sender',
        kind: 'sender',
        title: 'One hyphen from the real vendor',
        detail:
          'Northgate Billing writes from northgatebilling.example. This is northgate-billing.example, registered to look the same at a glance.',
      },
      {
        id: 'vi-replyto',
        kind: 'reply-to',
        title: 'Replies go somewhere else',
        detail:
          'The reply-to address is a third domain. If you hit reply, the conversation leaves Northgate entirely.',
      },
      {
        id: 'vi-bank',
        kind: 'request',
        title: 'Bank detail change by email',
        detail:
          'This is the core of business email compromise. Cedarline policy: bank changes are confirmed by phone using the number already on file, never the one in the email.',
      },
      {
        id: 'vi-file',
        kind: 'attachment',
        title: '.pdf.html is not a PDF',
        detail: 'A double extension hides a web page that will ask you to sign in to "view the document".',
      },
      {
        id: 'vi-urgency',
        kind: 'urgency',
        title: 'Late fee pressure',
        detail: 'A cut-off and a fee push finance staff to skip the call-back step.',
      },
    ],
    whyItWorks:
      'It looks like a reply in an existing thread, quotes a plausible invoice number and amount, and asks for something finance teams do every week.',
  },
  {
    id: 'hr-policy',
    name: 'HR policy acknowledgment',
    category: 'Credential harvest',
    difficulty: 3,
    landing: 'credential',
    from: { name: 'Cedarline People Team', address: 'people@cedar1inehealth.example', flag: 'hr-sender' },
    subject: 'Acknowledge the updated Remote Work Policy by Friday',
    preview:
      'As part of our annual compliance review, all staff must read and acknowledge the updated policy.',
    body: [
      [{ text: 'Hello,', flag: 'hr-greeting' }],
      [
        'As part of our annual compliance review, all staff must read and acknowledge the updated Remote Work and Device Policy (v4.2). Acknowledgments are tracked for our HIPAA audit.',
      ],
      [
        {
          text: 'Review and acknowledge',
          href: 'https://cedar1inehealth.example/policy/ack',
          flag: 'hr-link',
        },
      ],
      [
        {
          text: 'Staff who have not acknowledged by Friday 5:00 PM will be reported to their manager.',
          flag: 'hr-pressure',
        },
      ],
    ],
    signature: ['People Team'],
    flags: [
      {
        id: 'hr-sender',
        kind: 'sender',
        title: 'A one where the l should be',
        detail:
          'cedar1inehealth.example swaps the letter l for the digit 1. In many fonts you cannot tell them apart.',
      },
      {
        id: 'hr-greeting',
        kind: 'greeting',
        title: 'No name',
        detail: 'Our HR system addresses you by name. A bare "Hello" suggests a mass send.',
      },
      {
        id: 'hr-link',
        kind: 'link',
        title: 'Policies live in the Policy Hub',
        detail:
          'Real acknowledgments happen in the Policy Hub on the intranet, which you reach from your bookmarks. This link goes to the lookalike domain.',
      },
      {
        id: 'hr-pressure',
        kind: 'pressure',
        title: 'Compliance used as a threat',
        detail: '"Reported to your manager" turns a routine task into fear of getting in trouble.',
      },
    ],
    whyItWorks:
      'Healthcare staff are trained to take compliance seriously. Mentioning HIPAA makes the request feel official.',
  },
  {
    id: 'shared-document',
    name: 'Shared document',
    category: 'Credential harvest',
    difficulty: 2,
    landing: 'credential',
    from: {
      name: 'Dr. Imani Okafor (via DocShare)',
      address: 'no-reply@docshare-notify.example',
      flag: 'sd-sender',
    },
    subject: 'Dr. Imani Okafor shared "Q1 Coverage Schedule.xlsx" with you',
    preview: 'Dr. Imani Okafor has shared a file with you. Q1 Coverage Schedule.xlsx',
    attachment: { name: 'Q1 Coverage Schedule.xlsx', size: 'Shared file', flag: 'sd-context' },
    body: [
      ['Dr. Imani Okafor has shared a file with you.'],
      [{ text: 'Open in DocShare', href: 'https://docshare-notify.example/s/8fK2pq', flag: 'sd-link' }],
      [{ text: 'This link will expire in 24 hours.', flag: 'sd-urgency' }],
      ["You're receiving this because someone shared a file with you."],
    ],
    flags: [
      {
        id: 'sd-sender',
        kind: 'sender',
        title: 'A colleague "via" a service we do not use',
        detail:
          'The display name borrows a real-sounding colleague, but the address is an external sharing service. Cedarline shares files inside its own workspace.',
      },
      {
        id: 'sd-context',
        kind: 'context',
        title: 'A file you were not expecting',
        detail:
          'Schedules come from your clinic manager. If a file is unexpected, ask the sender on chat first.',
      },
      {
        id: 'sd-link',
        kind: 'link',
        title: 'Sign in to an outside site',
        detail:
          'Opening it leads to a sign-in page on docshare-notify.example that wants your Cedarline password.',
      },
      {
        id: 'sd-urgency',
        kind: 'urgency',
        title: 'Expiring link',
        detail: 'Expiry is invented so you open it now rather than check later.',
      },
    ],
    whyItWorks:
      'File-share notifications look the same everywhere and people click them dozens of times a week. Using a colleague name lowers suspicion.',
  },
  {
    id: 'ehr-downtime',
    name: 'EHR downtime notice',
    category: 'Credential harvest',
    difficulty: 4,
    landing: 'credential',
    from: {
      name: 'ChartWell EHR Support',
      address: 'support@chartwell-ehr-status.example',
      flag: 'eh-sender',
    },
    subject: 'Planned ChartWell downtime Saturday 2:00 to 4:00 AM: re-validate your access',
    preview:
      'ChartWell EHR will be unavailable on Saturday from 2:00 to 4:00 AM ET for a scheduled security upgrade.',
    body: [
      [{ text: 'Hi Cedarline Health team,', flag: 'eh-context' }],
      [
        'ChartWell EHR will be unavailable on Saturday from 2:00 to 4:00 AM ET for a scheduled security upgrade. ',
        {
          text: 'After the upgrade, accounts that have not been re-validated will need to be reset by your administrator, which may delay patient check-in on Monday.',
          flag: 'eh-pressure',
        },
      ],
      ['Re-validation takes under a minute:'],
      [
        {
          text: 'Re-validate my ChartWell access',
          href: 'https://chartwell-ehr-status.example/revalidate',
          flag: 'eh-link',
        },
      ],
      [
        { text: 'Please complete this before Friday at 6:00 PM.', flag: 'eh-urgency' },
        ' Downtime procedures (paper forms) will be shared by your clinic manager.',
      ],
    ],
    signature: ['ChartWell Customer Success'],
    flags: [
      {
        id: 'eh-sender',
        kind: 'sender',
        title: 'Status domain, not the vendor',
        detail:
          'ChartWell talks to our IT team, not to every user. chartwell-ehr-status.example is not a domain the vendor uses.',
      },
      {
        id: 'eh-context',
        kind: 'context',
        title: 'Vendors do not email all staff',
        detail:
          'Downtime notices come from Cedarline IT on the intranet and in the daily huddle, never straight from a vendor.',
      },
      {
        id: 'eh-pressure',
        kind: 'pressure',
        title: 'Patient care as leverage',
        detail: 'Hinting that patients will wait on Monday makes conscientious staff act fast.',
      },
      {
        id: 'eh-link',
        kind: 'link',
        title: '"Re-validate" means "type your password"',
        detail:
          'No upgrade requires you to re-enter credentials on a separate site. Hover to see where it really goes.',
      },
      {
        id: 'eh-urgency',
        kind: 'urgency',
        title: 'A deadline before the weekend',
        detail: 'Friday evening deadlines catch people rushing out and IT short-staffed.',
      },
    ],
    whyItWorks:
      'It is specific, polite and mostly true to how downtime works, including the detail about paper forms. The only ask is a quick sign-in.',
  },
  {
    id: 'parcel',
    name: 'Parcel delivery failure',
    category: 'Delivery scam',
    difficulty: 1,
    landing: 'click-only',
    from: { name: 'SwiftParcel Delivery', address: 'tracking@swiftparcel-alerts.example', flag: 'pc-sender' },
    subject: 'Delivery failed: parcel for CEDARLINE HEALTH held at depot',
    preview:
      'We attempted to deliver your parcel (medical supplies, 2 boxes) today but nobody was available to sign.',
    body: [
      [{ text: 'Dear Customer,', flag: 'pc-greeting' }],
      [
        'We attempted to deliver your parcel (medical supplies, 2 boxes) today but nobody was available to sign.',
      ],
      [
        {
          text: 'To reschedule, confirm your address and pay the $1.99 redelivery fee within 12 hours',
          flag: 'pc-request',
        },
        ' or the parcel will be returned to sender.',
      ],
      [
        {
          text: 'Reschedule delivery',
          href: 'http://swiftparcel-redeliver.example/r?c=CLH8812',
          flag: 'pc-link',
        },
      ],
    ],
    signature: ['SwiftParcel Customer Care'],
    flags: [
      {
        id: 'pc-sender',
        kind: 'sender',
        title: 'Unknown carrier',
        detail: 'Our clinics receive supplies through two known carriers. "SwiftParcel" is not one of them.',
      },
      {
        id: 'pc-greeting',
        kind: 'greeting',
        title: '"Dear Customer"',
        detail: 'A carrier with a real parcel knows who it is addressed to.',
      },
      {
        id: 'pc-request',
        kind: 'request',
        title: 'A tiny fee, a big ask',
        detail:
          'The $1.99 is a pretext to collect full card details. Carriers do not charge redelivery fees by email link.',
      },
      {
        id: 'pc-link',
        kind: 'link',
        title: 'Plain http and a different domain',
        detail: 'The link goes to yet another domain over unencrypted http.',
      },
    ],
    whyItWorks:
      'Clinics really do wait on deliveries, and front desk staff handle them. A small fee feels too minor to question.',
  },
  {
    id: 'benefits',
    name: 'Benefits enrollment deadline',
    category: 'Credential harvest',
    difficulty: 5,
    landing: 'credential',
    sensitive: true,
    from: {
      name: 'Cedarline Benefits',
      address: 'benefits@cedarlinehealth-benefits.example',
      flag: 'bn-sender',
    },
    subject: 'Final day: confirm your 2027 benefit elections',
    subjectFlag: 'bn-urgency',
    preview:
      'Open enrollment for 2027 closes tonight at 11:59 PM ET. Our records show your elections are incomplete.',
    body: [
      ['Hi {first},'],
      [
        'Open enrollment for 2027 closes tonight at 11:59 PM ET. Our records show your elections are incomplete. ',
        {
          text: 'Employees with incomplete elections will be defaulted to employee-only medical coverage, with no dental or vision.',
          flag: 'bn-pressure',
        },
      ],
      [
        {
          text: 'Review my elections',
          href: 'https://cedarlinehealth-benefits.example/enroll',
          flag: 'bn-link',
        },
      ],
      [{ text: 'If you already completed enrollment, you can ignore this message.', flag: 'bn-calm' }],
    ],
    signature: ['Cedarline Benefits Administration'],
    flags: [
      {
        id: 'bn-sender',
        kind: 'sender',
        title: 'Our name, plus a suffix',
        detail:
          'cedarlinehealth-benefits.example contains our real name, which is exactly why it works. Anything after the dot that is not ours is not ours.',
      },
      {
        id: 'bn-urgency',
        kind: 'urgency',
        title: '"Final day"',
        detail: 'A same-day deadline leaves no time to ask HR.',
      },
      {
        id: 'bn-pressure',
        kind: 'pressure',
        title: "Your family's coverage",
        detail:
          "Threatening dependants' coverage is an emotional lever. It is also why this lure needs HR sign-off.",
      },
      {
        id: 'bn-link',
        kind: 'link',
        title: 'Not the benefits portal',
        detail: 'The real portal is benefits.cedarlinehealth.example, linked from the intranet.',
      },
      {
        id: 'bn-calm',
        kind: 'context',
        title: 'The reassuring line',
        detail: '"You can ignore this" lowers your guard. Skilled attackers add it on purpose.',
      },
    ],
    whyItWorks:
      'It is personalised, timed to a real annual event and frightening in a way that bypasses careful reading. Use sparingly, never during actual enrollment.',
  },
];

export type LureId = (typeof LURES)[number]['id'];

export function getLure(id: string): Lure | undefined {
  return LURES.find((l) => l.id === id);
}

/** Domain part of an address or URL. */
export function domainOf(addressOrUrl: string): string {
  const at = addressOrUrl.lastIndexOf('@');
  if (at >= 0 && !addressOrUrl.includes('://')) return addressOrUrl.slice(at + 1).toLowerCase();
  try {
    return new URL(addressOrUrl).hostname.toLowerCase();
  } catch {
    return addressOrUrl.toLowerCase();
  }
}

export const TRUSTED_DOMAIN = 'cedarlinehealth.example';

/** True only for our own domain or a real subdomain of it, so cedarlinehealth-benefits.example fails. */
export function isTrustedDomain(domain: string): boolean {
  const d = domain.toLowerCase();
  return d === TRUSTED_DOMAIN || d.endsWith(`.${TRUSTED_DOMAIN}`);
}

/** Every flag id referenced inside a message must be defined, and every defined flag must be used. */
export function flagIdsUsed(msg: MailMessage): Set<string> {
  const ids = new Set<string>();
  if (msg.from.flag) ids.add(msg.from.flag);
  if (msg.replyTo?.flag) ids.add(msg.replyTo.flag);
  if (msg.subjectFlag) ids.add(msg.subjectFlag);
  if (msg.attachment?.flag) ids.add(msg.attachment.flag);
  for (const p of msg.body) for (const s of p) if (typeof s !== 'string' && s.flag) ids.add(s.flag);
  return ids;
}

/** Flags in the order they appear in the message, which is the order they are numbered. */
export function orderedFlags(lure: Lure): RedFlag[] {
  const order = [...flagIdsUsed(lure)];
  return order.map((id) => lure.flags.find((f) => f.id === id)).filter((f): f is RedFlag => Boolean(f));
}
