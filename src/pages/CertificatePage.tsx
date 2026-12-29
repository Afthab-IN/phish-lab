import { ArrowLeft, Printer } from '@phosphor-icons/react';
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Logo } from '../components/Shell';
import { Riso } from '../components/Riso';
import { Scribble } from '../components/Marks';
import { parseCertificateId } from '../domain/certificate';
import { fmtDate } from '../lib/format';
import { useProgram } from '../lib/program-store';

function QrCode({ value, size = 112 }: { value: string; size?: number }) {
  const { path, count } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { path: d, count: n };
  }, [value]);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${count + 4} ${count + 4}`}
      role="img"
      aria-label={`QR code linking to ${value}`}
      shapeRendering="crispEdges"
    >
      <rect x={-2} y={-2} width={count + 4} height={count + 4} fill="#fffdf7" />
      <path d={path} fill="var(--ink)" />
    </svg>
  );
}

export default function CertificatePage() {
  const { id = '' } = useParams();
  const { certificates } = useProgram();
  const parsed = parseCertificateId(id);
  const cert = parsed.ok ? certificates.find((c) => c.id === parsed.id) : undefined;
  const verifyUrl = `${window.location.origin}/verify/${cert?.id ?? id}`;

  return (
    <div className="cert-page">
      <div className="cert-toolbar no-print">
        <Link className="btn btn--sm" to="/training">
          <ArrowLeft size={16} weight="bold" aria-hidden="true" />
          Training
        </Link>
        {cert && (
          <button type="button" className="btn btn--sm btn--primary" onClick={() => window.print()}>
            <Printer size={16} weight="bold" aria-hidden="true" />
            Print
          </button>
        )}
      </div>
      {!cert ? (
        <main className="sheet empty cert-missing">
          <h1>Certificate not found</h1>
          <p>
            There is no certificate <span className="mono">{id}</span> in this registry. If you were given
            this id, check it on the <Link to={`/verify/${encodeURIComponent(id)}`}>verification page</Link>.
          </p>
        </main>
      ) : (
        <main className="cert" aria-label="Certificate of completion">
          <div className="cert__frame">
            <header className="cert__head">
              <Logo />
              <span className="cert__org">Cedarline Health security awareness program</span>
            </header>
            <p className="cert__kicker">Certificate of completion</p>
            <Riso as="h1" className="cert__name">
              {cert.holderName}
            </Riso>
            <Scribble seed={cert.id} className="cert__scribble" />
            <p className="cert__text">
              completed <strong>{cert.lessonTitle}</strong>, a micro lesson on spotting and reporting
              phishing, and passed the quiz with a score of <strong>{cert.score}%</strong>.
            </p>
            <footer className="cert__foot">
              <dl>
                <div>
                  <dt>Issued</dt>
                  <dd>{fmtDate(cert.issuedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</dd>
                </div>
                <div>
                  <dt>Certificate id</dt>
                  <dd className="mono">{cert.id}</dd>
                </div>
                <div>
                  <dt>Verify at</dt>
                  <dd className="mono cert__url">{verifyUrl}</dd>
                </div>
              </dl>
              <QrCode value={verifyUrl} />
            </footer>
          </div>
          <p className="small muted no-print cert__note">
            Cedarline Health is a fictional organisation. This certificate belongs to the Phish Lab demo.
          </p>
        </main>
      )}
    </div>
  );
}
