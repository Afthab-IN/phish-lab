import { useState } from 'react';
import { FLAG_KIND_LABEL, orderedFlags, type Lure } from '../domain/lures';
import { EmailView } from './EmailView';
import { DrawnArrow } from './Marks';

interface Props {
  lure: Lure;
  recipient?: { name: string; email: string };
  annotate?: boolean;
  receivedLabel?: string;
}

/** The email with hand-drawn marks on each red flag, and numbered margin notes that explain them. */
export function AnnotatedEmail({ lure, recipient, annotate = true, receivedLabel }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [hoverHref, setHoverHref] = useState<string | null>(null);
  const flags = orderedFlags(lure);
  return (
    <div className={`annotated${annotate ? ' is-annotated' : ''}`}>
      <div className="annotated__mail mail-frame">
        <EmailView
          message={lure}
          recipient={recipient}
          annotate={annotate}
          activeFlag={active}
          flags={flags}
          onLinkHover={setHoverHref}
          onLinkClick={(href) => setHoverHref(href)}
          receivedLabel={receivedLabel}
        />
        <div className="statusbar mono" aria-live="polite">
          {hoverHref ? (
            <>
              <span className="muted">Link goes to </span>
              {hoverHref}
            </>
          ) : (
            <span className="muted">Hover or focus a link to see where it really goes</span>
          )}
        </div>
      </div>
      {annotate && (
        <ol className="notes" aria-label="Red flags">
          {flags.map((f, i) => (
            <li
              key={f.id}
              className={`note${active === f.id ? ' is-active' : ''}`}
              onMouseEnter={() => setActive(f.id)}
              onMouseLeave={() => setActive(null)}
            >
              <button
                type="button"
                className="note__btn"
                onFocus={() => setActive(f.id)}
                onBlur={() => setActive(null)}
                onClick={() => setActive((a) => (a === f.id ? null : f.id))}
                aria-pressed={active === f.id}
              >
                <span className="note__num">{i + 1}</span>
                <DrawnArrow className="note__arrow" />
                <span className="note__kind">{FLAG_KIND_LABEL[f.kind]}</span>
              </button>
              <h4 className="note__title">{f.title}</h4>
              <p className="note__detail">{f.detail}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
