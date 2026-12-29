import { ArrowCounterClockwise, List, X } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { resetDemo } from '../lib/db';

const NAV = [
  { to: '/', label: 'Overview', end: true },
  { to: '/campaigns', label: 'Campaigns' },
  { to: '/lures', label: 'Lures' },
  { to: '/analytics', label: 'Analytics' },
  { to: '/training', label: 'Training' },
  { to: '/try', label: 'Try it yourself' },
  { to: '/ethics', label: 'Ethics' },
  { to: '/report', label: 'Report' },
];

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="20" cy="22" r="15" fill="var(--blue)" />
      <circle cx="24" cy="20" r="15" fill="var(--pink)" style={{ mixBlendMode: 'multiply' }} />
      <circle cx="25" cy="11.5" r="2.6" fill="none" stroke="var(--paper-hi)" strokeWidth="2.4" />
      <path
        d="M25 14 V27 a6 6 0 0 1 -12 0 V24 l3.5 3.5"
        fill="none"
        stroke="var(--paper-hi)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ResetButton({ className = 'btn btn--sm' }: { className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>
        <ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />
        Reset demo data
      </button>
      <dialog ref={ref} className="dialog" aria-labelledby="reset-title">
        <h2 id="reset-title">Reset the demo?</h2>
        <p>
          This puts back the seeded 2026 program for Cedarline Health. Campaigns you launched, lessons you
          took and certificates you earned in this browser will be removed.
        </p>
        <div className="row">
          <button
            type="button"
            className="btn btn--pink"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await resetDemo();
              setBusy(false);
              ref.current?.close();
            }}
          >
            {busy ? 'Resetting...' : 'Reset demo data'}
          </button>
          <button type="button" className="btn" onClick={() => ref.current?.close()}>
            Keep my changes
          </button>
        </div>
      </dialog>
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="masthead">
        <div className="masthead__inner">
          <NavLink to="/" className="brand" aria-label="Phish Lab, overview">
            <Logo />
            <span className="brand__text">
              <span className="brand__name">Phish Lab</span>
              <span className="brand__org">Cedarline Health</span>
            </span>
          </NavLink>
          <button
            type="button"
            className="btn btn--sm masthead__toggle"
            aria-expanded={open}
            aria-controls="primary-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? (
              <X size={18} weight="bold" aria-hidden="true" />
            ) : (
              <List size={18} weight="bold" aria-hidden="true" />
            )}
            Menu
          </button>
          <nav id="primary-nav" className={`nav${open ? ' is-open' : ''}`} aria-label="Primary">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) => `nav__link${isActive ? ' is-active' : ''}`}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" ref={mainRef} className="page" tabIndex={-1}>
        {children}
      </main>
      <footer className="footer">
        <div className="footer__inner">
          <p className="small">
            Cedarline Health is fictional and every person in it is synthetic. No real email is sent and
            nothing you do here leaves your browser.
          </p>
          <div className="row">
            <ResetButton />
            <a className="small" href="https://afthab-in.github.io/">
              Built by Syed Afthab
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
