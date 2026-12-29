import { ArrowLeft, Flag, LockSimple, Tray, Trash, WarningOctagon } from '@phosphor-icons/react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnnotatedEmail } from '../components/AnnotatedEmail';
import { EmailView } from '../components/EmailView';
import { Riso } from '../components/Riso';
import { INBOX, PERSONA, itemId, itemMessage, type InboxItem } from '../data/inbox';
import { domainOf } from '../domain/lures';
import { EMPTY_OUTCOME, scoreAttempt, scoreEmail, type EmailOutcome, type Verdict } from '../domain/tryit';
import { db } from '../lib/db';

type Phase = 'intro' | 'inbox' | 'results';
type View = 'mail' | 'landing' | 'debrief' | 'safe-landing';
type Folder = 'inbox' | 'reported' | 'deleted';

const VERDICT_TEXT: Record<Verdict, string> = {
  caught: 'Reported a phish',
  avoided: 'Deleted a phish',
  missed: 'Left a phish in the inbox',
  'fell-for': 'Fell for it',
  recovered: 'Fell for it, then reported',
  trusted: 'Trusted a genuine email',
  'false-alarm': 'Reported a genuine email',
  deleted: 'Deleted a genuine email',
};

function SignInLookalike({
  host,
  onSubmit,
  onBack,
}: {
  host: string;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  function submit(e: FormEvent) {
    e.preventDefault();
    // The program rule, enforced in code: the password field has no name, no state and no
    // handler that reads it. Only the fact that the form was submitted is recorded, and the
    // form is cleared before anything else happens.
    formRef.current?.reset();
    onSubmit();
  }
  return (
    <div className="landing">
      <div className="fakebrowser" aria-label="Simulated web page">
        <div className="fakebrowser__bar mono">
          <LockSimple size={14} weight="bold" aria-hidden="true" />
          <span>{host}</span>
        </div>
        <form ref={formRef} className="sso" onSubmit={submit} autoComplete="off">
          <div className="sso__brand">Cedarline Health</div>
          <h3>Sign in to continue</h3>
          <div className="field">
            <label htmlFor="sso-email">Email</label>
            <input id="sso-email" type="email" defaultValue={PERSONA.email} readOnly />
          </div>
          <div className="field">
            <label htmlFor="sso-pass">Password</label>
            <input id="sso-pass" type="password" autoComplete="off" data-testid="lookalike-password" />
          </div>
          <button type="submit" className="btn btn--primary btn--block">
            Sign in
          </button>
        </form>
      </div>
      <div className="row">
        <button type="button" className="btn" onClick={onBack}>
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          Leave this page
        </button>
        <span className="small muted">A simulated page inside Phish Lab.</span>
      </div>
    </div>
  );
}

export default function TryIt() {
  const [phase, setPhase] = useState<Phase>('intro');
  const [folder, setFolder] = useState<Folder>('inbox');
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>('mail');
  const [hoverHref, setHoverHref] = useState<string | null>(null);
  const [landingHref, setLandingHref] = useState('');
  const [outcomes, setOutcomes] = useState<Record<string, EmailOutcome>>({});
  const [notice, setNotice] = useState<{ tone: 'good' | 'neutral'; text: string } | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);

  const out = (id: string) => outcomes[id] ?? EMPTY_OUTCOME;
  const patch = (id: string, p: Partial<EmailOutcome>) =>
    setOutcomes((o) => ({ ...o, [id]: { ...(o[id] ?? EMPTY_OUTCOME), ...p } }));

  const inFolder = INBOX.filter((item) => {
    const o = out(itemId(item));
    if (folder === 'reported') return o.reported;
    if (folder === 'deleted') return o.deleted && !o.reported;
    return !o.reported && !o.deleted;
  });
  const item = INBOX.find((i) => itemId(i) === selected) ?? null;
  const dealt = INBOX.filter((i) => {
    const o = out(itemId(i));
    return o.reported || o.deleted || o.clicked || o.opened;
  }).length;

  function open(it: InboxItem) {
    setSelected(itemId(it));
    patch(itemId(it), { opened: true });
    setView('mail');
    setNotice(null);
    setHoverHref(null);
    requestAnimationFrame(() => paneRef.current?.focus());
  }

  function onLink(href: string) {
    if (!item) return;
    const id = itemId(item);
    if (item.kind === 'safe') {
      patch(id, { opened: true });
      setLandingHref(href);
      setView('safe-landing');
      return;
    }
    patch(id, { clicked: true, opened: true });
    setLandingHref(href);
    setView(item.lure.landing === 'click-only' ? 'debrief' : 'landing');
  }

  function report() {
    if (!item) return;
    const id = itemId(item);
    patch(id, { reported: true });
    if (item.kind === 'lure') {
      setNotice({
        tone: 'good',
        text: out(id).clicked
          ? 'Reported after clicking. That is exactly right: it lets IT reset your password and warn others.'
          : 'Reported. Correct: this was a simulated phish.',
      });
    } else {
      setNotice({
        tone: 'neutral',
        text: 'Reported. This one was genuine, and that is fine: the security team checks a report in seconds.',
      });
    }
  }

  function remove() {
    if (!item) return;
    patch(itemId(item), { deleted: true });
    setNotice({ tone: 'neutral', text: 'Moved to Deleted.' });
  }

  async function finish() {
    const score = scoreAttempt(
      INBOX.map((i) => ({ id: itemId(i), isLure: i.kind === 'lure' })),
      outcomes,
    );
    setPhase('results');
    await db.attempts.add({
      at: new Date().toISOString(),
      score: score.points,
      max: score.max,
      caught: score.caught,
      fellFor: score.fellFor,
    });
  }

  function restart() {
    setOutcomes({});
    setSelected(null);
    setView('mail');
    setNotice(null);
    setFolder('inbox');
    setPhase('inbox');
  }

  if (phase === 'intro') {
    return (
      <div className="tryit-intro">
        <div>
          <Riso>Could you spot the phish?</Riso>
          <p className="hero__sub">
            You are <strong>{PERSONA.name}</strong>, {PERSONA.role}. Six emails arrived this morning. Some are
            genuine, some are practice phishing.
          </p>
          <ul className="plain intro-list">
            <li>Open an email and read it like you would on a busy morning.</li>
            <li>
              Hover or focus a link to see where it really goes, shown at the bottom of the reading pane.
            </li>
            <li>Report what looks wrong, delete what you do not need, click what you trust.</li>
          </ul>
          <p className="small muted">
            Nothing leaves your browser. If a page asks for a password, what you type is never read.
          </p>
          <button type="button" className="btn btn--primary" onClick={() => setPhase('inbox')}>
            Open the inbox
          </button>
        </div>
        <div className="envelope-stack" aria-hidden="true">
          {INBOX.slice(0, 4).map((it, i) => (
            <div key={itemId(it)} className={`envelope envelope--${i}`}>
              <span className="envelope__from">{itemMessage(it).from.name}</span>
              <span className="envelope__subject">{itemMessage(it).subject}</span>
              <span className="envelope__addr mono">{itemMessage(it).from.address}</span>
            </div>
          ))}
          <span className="envelope-stack__q">real or fake?</span>
        </div>
      </div>
    );
  }

  if (phase === 'results') {
    const emails = INBOX.map((i) => ({ id: itemId(i), isLure: i.kind === 'lure' }));
    const score = scoreAttempt(emails, outcomes);
    return (
      <div className="stack" data-gap="lg">
        <header className="page-head">
          <div>
            <Riso>{score.rating}</Riso>
            <p className="page-head__sub">
              You scored <strong className="num">{Math.max(0, score.points)}</strong> of {score.max}. Caught{' '}
              {score.caught} of 3 phish by reporting them
              {score.fellFor > 0 ? `, and fell for ${score.fellFor}` : ''}.
            </p>
          </div>
          <div className="row">
            <button type="button" className="btn" onClick={restart}>
              Try again
            </button>
            <Link className="btn btn--primary" to="/training/lesson">
              Take the 3 minute lesson
            </Link>
          </div>
        </header>
        <section className="sheet">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>It was</th>
                  <th>What you did</th>
                  <th className="r">Points</th>
                  <th>
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {INBOX.map((i) => {
                  const id = itemId(i);
                  const s = scoreEmail(i.kind === 'lure', out(id));
                  return (
                    <tr key={id}>
                      <td>{itemMessage(i).subject}</td>
                      <td>
                        {i.kind === 'lure' ? (
                          <span className="tag tag--pink">Phish</span>
                        ) : (
                          <span className="tag tag--ok">Genuine</span>
                        )}
                      </td>
                      <td className="small">{VERDICT_TEXT[s.verdict]}</td>
                      <td className="r num">
                        {s.points > 0 ? '+' : ''}
                        {s.points}
                      </td>
                      <td className="small">
                        {i.kind === 'lure' ? (
                          <Link to={`/lures/${i.lure.id}`}>Red flags</Link>
                        ) : (
                          <span className="muted">{i.mail.whySafe[0]}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            Scoring: report a phish +3, delete it +1, click -2, submit a password -3, report after clicking
            wins 1 back. Genuine emails: +1 for trusting them, 0 for reporting (never punished).
          </p>
        </section>
      </div>
    );
  }

  const msg = item ? itemMessage(item) : null;
  const o = selected ? out(selected) : EMPTY_OUTCOME;

  return (
    <div className="tryit">
      <div className="tryit__bar">
        <p className="small">
          Signed in as <strong>{PERSONA.name}</strong>. <span className="num">{dealt}</span> of {INBOX.length}{' '}
          emails dealt with.
        </p>
        <button type="button" className="btn btn--primary btn--sm" onClick={() => void finish()}>
          Finish and score
        </button>
      </div>
      <div className={`mailclient${selected ? ' has-selection' : ''}`}>
        <nav className="mailclient__rail" aria-label="Folders">
          <span className="mailclient__app">Cedarline Mail</span>
          {(['inbox', 'reported', 'deleted'] as Folder[]).map((f) => {
            const n = INBOX.filter((it) => {
              const oo = out(itemId(it));
              return f === 'reported'
                ? oo.reported
                : f === 'deleted'
                  ? oo.deleted && !oo.reported
                  : !oo.reported && !oo.deleted;
            }).length;
            return (
              <button
                key={f}
                type="button"
                className={`folder${folder === f ? ' is-on' : ''}`}
                aria-pressed={folder === f}
                onClick={() => setFolder(f)}
              >
                {f === 'inbox' ? (
                  <Tray size={16} aria-hidden="true" />
                ) : f === 'reported' ? (
                  <Flag size={16} aria-hidden="true" />
                ) : (
                  <Trash size={16} aria-hidden="true" />
                )}
                <span>{f[0]?.toUpperCase() + f.slice(1)}</span>
                <span className="num folder__n">{n}</span>
              </button>
            );
          })}
        </nav>
        <ul className="mailclient__list" aria-label={`${folder} messages`}>
          {inFolder.length === 0 && <li className="mailclient__empty small muted">Nothing in {folder}.</li>}
          {inFolder.map((it) => {
            const m = itemMessage(it);
            const id = itemId(it);
            const oo = out(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  className={`msg${selected === id ? ' is-selected' : ''}${oo.opened || selected === id ? '' : ' is-unread'}`}
                  onClick={() => open(it)}
                >
                  <span className="msg__from">{m.from.name}</span>
                  <span className="msg__time small">{it.time}</span>
                  <span className="msg__subject">{m.subject}</span>
                  <span className="msg__preview small">{m.preview}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mailclient__pane" ref={paneRef} tabIndex={-1} aria-live="polite">
          {!item || !msg ? (
            <div className="mailclient__placeholder">
              <p>Select an email to read it.</p>
            </div>
          ) : view === 'mail' ? (
            <>
              <div className="pane-toolbar">
                <button type="button" className="btn btn--sm pane-back" onClick={() => setSelected(null)}>
                  <ArrowLeft size={16} weight="bold" aria-hidden="true" />
                  Messages
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--pink"
                  onClick={report}
                  disabled={o.reported}
                >
                  <WarningOctagon size={16} weight="bold" aria-hidden="true" />
                  {o.reported ? 'Reported' : 'Report phishing'}
                </button>
                <button type="button" className="btn btn--sm" onClick={remove} disabled={o.deleted}>
                  <Trash size={16} weight="bold" aria-hidden="true" />
                  Delete
                </button>
              </div>
              {notice && (
                <div className={`notice notice--${notice.tone}`} role="status">
                  <span>{notice.text}</span>
                  {item.kind === 'lure' && o.reported && (
                    <button type="button" className="btn btn--sm" onClick={() => setView('debrief')}>
                      See the red flags
                    </button>
                  )}
                </div>
              )}
              <div className="pane-mail">
                <EmailView
                  message={msg}
                  recipient={{ name: PERSONA.name, email: PERSONA.email }}
                  onLinkClick={onLink}
                  onLinkHover={setHoverHref}
                  receivedLabel={`Today, ${item.time}`}
                />
              </div>
              <div className="statusbar mono" aria-live="polite">
                {hoverHref ? (
                  hoverHref
                ) : (
                  <span className="muted">Hover or focus a link to see its address</span>
                )}
              </div>
            </>
          ) : view === 'landing' && item.kind === 'lure' ? (
            <SignInLookalike
              host={`${domainOf(landingHref)}${new URL(landingHref).pathname}`}
              onSubmit={() => {
                patch(itemId(item), { submitted: true });
                setView('debrief');
              }}
              onBack={() => setView('debrief')}
            />
          ) : view === 'safe-landing' && item.kind === 'safe' ? (
            <div className="landing">
              <div className="fakebrowser">
                <div className="fakebrowser__bar mono">
                  <LockSimple size={14} weight="bold" aria-hidden="true" />
                  <span>{domainOf(landingHref)}</span>
                </div>
                <div className="intranet">
                  <div className="sso__brand">Cedarline intranet</div>
                  <h3>{item.mail.landingTitle}</h3>
                  <p>{item.mail.landingBody}</p>
                </div>
              </div>
              <p className="small">This was a genuine link to our own intranet. Nothing to report.</p>
              <button type="button" className="btn" onClick={() => setView('mail')}>
                <ArrowLeft size={16} weight="bold" aria-hidden="true" />
                Back to the email
              </button>
            </div>
          ) : view === 'debrief' && item.kind === 'lure' ? (
            <div className="debrief">
              <div className="debrief__head">
                <Riso as="h2">{o.clicked ? 'This was a practice phish.' : 'Well caught.'}</Riso>
                {o.clicked ? (
                  <p>
                    {o.submitted
                      ? 'You submitted the sign-in form. In a real attack that would hand over your password. '
                      : 'You clicked the link. In a real attack that alone can be enough to start. '}
                    It happens to careful people every day, which is why we practise.{' '}
                    {o.submitted && (
                      <strong>
                        What you typed was never read or stored: the page records only that the form was sent.
                      </strong>
                    )}
                  </p>
                ) : (
                  <p>You reported it without clicking. These are the signs that gave it away.</p>
                )}
              </div>
              <AnnotatedEmail
                lure={item.lure}
                recipient={{ name: PERSONA.name, email: PERSONA.email }}
                receivedLabel={`Today, ${item.time}`}
              />
              <div className="row">
                {o.clicked && !o.reported && (
                  <button
                    type="button"
                    className="btn btn--pink"
                    onClick={() => {
                      report();
                      setView('mail');
                    }}
                  >
                    <WarningOctagon size={16} weight="bold" aria-hidden="true" />
                    Report it now
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setView('mail');
                    setSelected(null);
                  }}
                >
                  Back to the inbox
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
