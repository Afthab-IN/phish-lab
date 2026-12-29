import { Paperclip } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { MailMessage, RedFlag, Segment } from '../domain/lures';
import { Flagged } from './Marks';

interface EmailViewProps {
  message: MailMessage;
  /** Shown in the To: line and used for {first}. */
  recipient?: { name: string; email: string };
  annotate?: boolean;
  activeFlag?: string | null;
  flags?: RedFlag[];
  onLinkClick?: (href: string, text: string) => void;
  onLinkHover?: (href: string | null) => void;
  receivedLabel?: string;
}

export function EmailView({
  message,
  recipient = { name: 'Sam Rivera', email: 'sam.rivera@cedarlinehealth.example' },
  annotate = false,
  activeFlag = null,
  flags = [],
  onLinkClick,
  onLinkHover,
  receivedLabel,
}: EmailViewProps) {
  const numberOf = new Map(flags.map((f, i) => [f.id, i + 1]));
  const first = recipient.name.split(' ')[0] ?? 'there';

  const wrap = (flagId: string | undefined, node: ReactNode, long = false): ReactNode => {
    if (!annotate || !flagId) return node;
    const n = numberOf.get(flagId);
    const flag = flags.find((f) => f.id === flagId);
    if (!n || !flag) return node;
    return (
      <Flagged
        n={n}
        seed={`${message.id}-${flagId}`}
        active={activeFlag === flagId}
        long={long}
        label={flag.title}
      >
        {node}
      </Flagged>
    );
  };

  const renderSegment = (seg: string | Segment, key: number): ReactNode => {
    if (typeof seg === 'string') {
      if (seg === '\n') return <br key={key} />;
      return <span key={key}>{seg.replace('{first}', first)}</span>;
    }
    const text = seg.text.replace('{first}', first);
    const content = seg.href ? (
      <a
        className="mail-link"
        href={seg.href}
        rel="nofollow noreferrer noopener"
        onClick={(e) => {
          e.preventDefault();
          onLinkClick?.(seg.href as string, text);
        }}
        onMouseEnter={() => onLinkHover?.(seg.href as string)}
        onMouseLeave={() => onLinkHover?.(null)}
        onFocus={() => onLinkHover?.(seg.href as string)}
        onBlur={() => onLinkHover?.(null)}
      >
        {text}
      </a>
    ) : (
      text
    );
    return <span key={key}>{wrap(seg.flag, content, !seg.href && text.length > 38)}</span>;
  };

  return (
    <article className="mail" aria-label={`Email: ${message.subject}`}>
      <header className="mail__head">
        <h3 className="mail__subject">{wrap(message.subjectFlag, message.subject, true)}</h3>
        <dl className="mail__meta">
          <div>
            <dt>From</dt>
            <dd>
              <strong>{message.from.name}</strong>
              <br />
              <span className="mail__addr">&lt;{wrap(message.from.flag, message.from.address)}&gt;</span>
            </dd>
          </div>
          {message.replyTo && (
            <div>
              <dt>Reply-To</dt>
              <dd className="mail__addr">{wrap(message.replyTo.flag, message.replyTo.address)}</dd>
            </div>
          )}
          <div>
            <dt>To</dt>
            <dd className="mail__addr">
              {recipient.name} &lt;{recipient.email}&gt;
            </dd>
          </div>
          {receivedLabel && (
            <div>
              <dt>Date</dt>
              <dd>{receivedLabel}</dd>
            </div>
          )}
        </dl>
      </header>
      {message.attachment && (
        <div className="mail__attachment">
          <Paperclip size={18} weight="bold" aria-hidden="true" />
          {wrap(message.attachment.flag, <span className="mono">{message.attachment.name}</span>)}
          <span className="muted small">{message.attachment.size}</span>
        </div>
      )}
      <div className="mail__body">
        {message.body.map((p, i) => (
          <p key={i}>{p.map(renderSegment)}</p>
        ))}
        {message.signature && (
          <p className="mail__sig">
            {message.signature.map((line, i) => (
              <span key={i}>
                {line}
                <br />
              </span>
            ))}
          </p>
        )}
      </div>
    </article>
  );
}
