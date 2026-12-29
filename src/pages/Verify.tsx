import { CheckCircle, Question, XCircle } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Logo } from '../components/Shell';
import { verifyCertificate } from '../domain/certificate';
import { fmtDate } from '../lib/format';
import { useProgram } from '../lib/program-store';

/** Public verification page. Deliberately minimal: no program data beyond the certificate itself. */
export default function Verify() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { certificates } = useProgram();
  const [input, setInput] = useState(id ?? '');
  const outcome = id ? verifyCertificate(id, (cid) => certificates.find((c) => c.id === cid)) : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (input.trim()) navigate(`/verify/${encodeURIComponent(input.trim())}`);
  }

  return (
    <div className="verify">
      <header className="verify__head">
        <Link to="/" className="brand">
          <Logo />
          <span className="brand__text">
            <span className="brand__name">Phish Lab</span>
            <span className="brand__org">Certificate verification</span>
          </span>
        </Link>
      </header>
      <main id="main" className="verify__main">
        <h1>Verify a certificate</h1>
        <form className="verify__form" onSubmit={onSubmit}>
          <label htmlFor="verify-id" className="sr-only">
            Certificate id
          </label>
          <input
            id="verify-id"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="PL-XXXX-XXXX-X"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="btn btn--primary">
            Verify
          </button>
        </form>

        {outcome?.status === 'valid' && (
          <section className="verdict verdict--valid sheet" role="status">
            <CheckCircle size={40} weight="fill" aria-hidden="true" />
            <div>
              <h2>Valid certificate</h2>
              <dl className="verdict__facts">
                <div>
                  <dt>Holder</dt>
                  <dd>{outcome.certificate.holderName}</dd>
                </div>
                <div>
                  <dt>Lesson</dt>
                  <dd>{outcome.certificate.lessonTitle}</dd>
                </div>
                <div>
                  <dt>Score</dt>
                  <dd>{outcome.certificate.score}%</dd>
                </div>
                <div>
                  <dt>Issued</dt>
                  <dd>
                    {fmtDate(outcome.certificate.issuedAt, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
                <div>
                  <dt>Id</dt>
                  <dd className="mono">{outcome.certificate.id}</dd>
                </div>
              </dl>
            </div>
          </section>
        )}
        {outcome?.status === 'not-found' && (
          <section className="verdict verdict--unknown sheet" role="status">
            <Question size={40} weight="bold" aria-hidden="true" />
            <div>
              <h2>Well formed, but not in this registry</h2>
              <p>
                <span className="mono">{outcome.id}</span> passes the check character, so it is not a typo. It
                was not issued by this registry. Certificates earned by visitors live in their own browser in
                this demo; a production deployment would keep the registry on a server.
              </p>
            </div>
          </section>
        )}
        {outcome?.status === 'malformed' && (
          <section className="verdict verdict--invalid sheet" role="alert">
            <XCircle size={40} weight="fill" aria-hidden="true" />
            <div>
              <h2>Not a valid certificate id</h2>
              <p>
                {outcome.reason === 'checksum'
                  ? 'The check character does not match. This usually means one character was mistyped or two were swapped.'
                  : 'Certificate ids look like PL-7K3M-Q9XA-R: the letters PL, eight characters, then one check character.'}
              </p>
            </div>
          </section>
        )}
        <p className="small muted verify__note">
          Ids use Crockford base32 (no I, L, O or U) with a Luhn mod 32 check character. Lowercase, spaces and
          the letter O typed for zero are all accepted.
        </p>
      </main>
    </div>
  );
}
