import { getLure, type Lure, type MailMessage } from '../domain/lures';

export interface SafeMail extends MailMessage {
  safe: true;
  whySafe: string[];
  /** What the visitor sees if they open the link: a plain internal page. */
  landingTitle?: string;
  landingBody?: string;
}

export type InboxItem =
  { kind: 'lure'; lure: Lure; time: string } | { kind: 'safe'; mail: SafeMail; time: string };

export const PERSONA = {
  name: 'Sam Rivera',
  email: 'sam.rivera@cedarlinehealth.example',
  role: 'Patient Access Rep, Charlotte clinic',
};

const SAFE: SafeMail[] = [
  {
    id: 'safe-wifi',
    safe: true,
    from: { name: 'Cedarline IT', address: 'it@cedarlinehealth.example' },
    subject: 'Charlotte clinic: new staff Wi-Fi name from Monday',
    preview:
      'From Monday the staff Wi-Fi at the Charlotte clinic will be called CLH-Staff. You do not need to do anything.',
    body: [
      ['Hi Charlotte team,'],
      [
        'From Monday the staff Wi-Fi at the Charlotte clinic will be called CLH-Staff. Clinic laptops switch over automatically, so you do not need to do anything. Instructions for phones are on the intranet:',
      ],
      [{ text: 'IT notices', href: 'https://intranet.cedarlinehealth.example/it/notices' }],
      ['Questions? Call the Service Desk on ext. 4357 or reply to this email.'],
    ],
    signature: ['Priya', 'Cedarline IT'],
    whySafe: [
      'Sent from cedarlinehealth.example, our real domain.',
      'Asks you to do nothing, and the link goes to our own intranet.',
      'Offers a phone extension you can check independently.',
    ],
    landingTitle: 'IT notices',
    landingBody:
      'Charlotte clinic Wi-Fi changes on Monday. Phones: open Settings, choose CLH-Staff, sign in with your usual account. Nothing else changes.',
  },
  {
    id: 'safe-lunch',
    safe: true,
    from: { name: 'Marisol Vega', address: 'marisol.vega@cedarlinehealth.example' },
    subject: 'Friday lunch rota',
    preview: "I swapped you onto Friday's 12:30 lunch slot so Owen can take his appointment.",
    body: [
      ['Hi Sam,'],
      [
        "I swapped you onto Friday's 12:30 lunch slot so Owen can take his appointment. Shout if that doesn't work and I'll sort something else.",
      ],
    ],
    signature: ['M.'],
    whySafe: [
      'A colleague you know, from our domain.',
      'No links, no attachments, no request beyond a reply.',
    ],
  },
  {
    id: 'safe-payroll',
    safe: true,
    from: { name: 'Cedarline Payroll', address: 'payroll@cedarlinehealth.example' },
    subject: 'Your December pay statement is ready',
    preview: 'Your pay statement for the period ending 27 December is available in the Employee Portal.',
    body: [
      ['Hi Sam,'],
      [
        'Your pay statement for the period ending 27 December is available in the Employee Portal. Open the portal from the intranet or the bookmark on your workstation.',
      ],
      ['We never ask you to sign in through a link in an email.'],
    ],
    signature: ['Cedarline Payroll'],
    whySafe: [
      'Real domain, your real name, no deadline.',
      'No link at all: it sends you to a bookmark you already trust.',
      'It looks like a classic phishing topic, which is why reporting it would still have been fine.',
    ],
  },
];

function lure(id: string): Lure {
  const l = getLure(id);
  if (!l) throw new Error(`Missing lure ${id}`);
  return l;
}

/** Newest first, as a mail client shows them. Three lures of rising difficulty, three genuine emails. */
export const INBOX: InboxItem[] = [
  { kind: 'lure', lure: lure('parcel'), time: '9:41 AM' },
  { kind: 'safe', mail: SAFE[2] as SafeMail, time: '9:12 AM' },
  { kind: 'lure', lure: lure('ehr-downtime'), time: '8:57 AM' },
  { kind: 'safe', mail: SAFE[1] as SafeMail, time: '8:30 AM' },
  { kind: 'lure', lure: lure('password-expiry'), time: '8:04 AM' },
  { kind: 'safe', mail: SAFE[0] as SafeMail, time: '7:46 AM' },
];

export function itemId(item: InboxItem): string {
  return item.kind === 'lure' ? item.lure.id : item.mail.id;
}

export function itemMessage(item: InboxItem): MailMessage {
  return item.kind === 'lure' ? item.lure : item.mail;
}
