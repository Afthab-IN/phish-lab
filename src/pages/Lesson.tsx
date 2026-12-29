import { CheckCircle, XCircle } from '@phosphor-icons/react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Riso } from '../components/Riso';
import { generateUniqueCertificateId, type Certificate } from '../domain/certificate';
import { PASS_MARK, buildQuiz, gradeQuiz, type QuizGrade } from '../domain/quiz';
import { LESSON_ID, LESSON_TITLE } from '../domain/seed';
import { db, logAudit } from '../lib/db';
import { quarterLabel } from '../lib/format';
import { useProgram } from '../lib/program-store';

const CARDS: { title: string; body: string; example?: { text: string; real: string } }[] = [
  {
    title: 'Five seconds, five questions',
    body: 'Most phishing gets caught by people who pause for five seconds before acting. This lesson gives you the five questions to ask in that pause. It takes about three minutes.',
  },
  {
    title: '1. Who really sent it?',
    body: 'Read the address, not the display name. Ours is cedarlinehealth.example, or a real subdomain like hr.cedarlinehealth.example. A hyphen, an extra word or a 1 where an l should be means it is not us.',
  },
  {
    title: '2. Where does the link really go?',
    body: 'Hover over a link (or press and hold on a phone) before you click. The words on a button can say anything. Try it on the link below.',
    example: { text: 'Open the Policy Hub', real: 'https://cedar1inehealth.example/policy/ack' },
  },
  {
    title: '3. Is it rushing or scaring me?',
    body: 'Deadlines in hours, lockouts, late fees and threats to tell your manager are there to stop you thinking. Real IT, HR and vendors give you time.',
  },
  {
    title: '4. Is the request normal?',
    body: "Typing your password to hear a voicemail, changing a vendor's bank details by email, paying a fee for a parcel: none of these are normal. Check through a channel you already trust.",
  },
  {
    title: '5. When unsure, report',
    body: 'Use the Report button. It takes two seconds, and a report that arrives before other people click lets IT remove the email from every inbox. You will never be in trouble for reporting, even after clicking.',
  },
];

export default function Lesson() {
  const [params] = useSearchParams();
  const { staffById, runs, certificates } = useProgram();
  const campaignId = params.get('campaign');
  const staffId = params.get('staff');
  const staff = staffId ? staffById.get(staffId) : undefined;
  const run = campaignId ? runs.find((r) => r.config.id === campaignId) : undefined;
  const enrollment = run?.enrollments.find((e) => e.staffId === staffId);
  const holderId = staff ? staff.id : 'visitor';

  const [step, setStep] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [grade, setGrade] = useState<QuizGrade | null>(null);
  const [visitorName, setVisitorName] = useState('');
  const [issued, setIssued] = useState<Certificate | null>(null);
  const [error, setError] = useState('');

  const quiz = useMemo(
    () => buildQuiz(`${holderId}-${campaignId ?? 'self'}-${attempt}`),
    [holderId, campaignId, attempt],
  );
  const inQuiz = step >= CARDS.length;
  const card = CARDS[step];

  if ((staffId && !staff) || (campaignId && !run)) {
    return (
      <div className="empty sheet">
        <h2>That enrolment does not exist</h2>
        <p>It may have been cleared by a demo reset.</p>
        <Link className="btn" to="/training">
          Back to training
        </Link>
      </div>
    );
  }
  if (enrollment?.completion) {
    return (
      <div className="empty sheet">
        <h2>Already completed</h2>
        <p>{staff?.pseudonym} finished this lesson and holds a certificate.</p>
        <Link className="btn btn--primary" to={`/certificate/${enrollment.completion.certificateId}`}>
          View certificate
        </Link>
      </div>
    );
  }

  async function submitQuiz(e: FormEvent) {
    e.preventDefault();
    const unanswered = quiz.questions.filter((q) => !answers[q.id]).length;
    if (unanswered > 0) {
      setError(`Answer all ${quiz.questions.length} questions first (${unanswered} left).`);
      return;
    }
    setError('');
    const g = gradeQuiz(quiz, answers);
    setGrade(g);
    if (!g.passed) return;
    const issuedAt = new Date().toISOString();
    const taken = new Set(certificates.map((c) => c.id));
    const id = generateUniqueCertificateId({ holderId, lessonId: LESSON_ID, issuedAt }, (cid) =>
      taken.has(cid),
    );
    const cert: Certificate = {
      id,
      holderId,
      holderName: staff ? staff.name : visitorName.trim() || 'Demo visitor',
      lessonId: LESSON_ID,
      lessonTitle: LESSON_TITLE,
      score: g.percent,
      issuedAt,
      ...(campaignId ? { campaignId } : {}),
    };
    await db.certificates.add(cert);
    if (staff && campaignId) {
      await db.completions.add({
        id: `cmp-${campaignId}-${staff.id}`,
        staffId: staff.id,
        campaignId,
        completedAt: issuedAt,
        score: g.percent,
        certificateId: id,
        source: 'demo',
      });
      await logAudit(
        'lesson-completed',
        `${staff.pseudonym} completed the lesson for ${run?.config.name ?? campaignId} (${g.percent}%).`,
      );
    } else {
      await logAudit('lesson-completed', `A visitor completed the lesson (${g.percent}%).`);
    }
    setIssued(cert);
  }

  return (
    <div className="lesson stack" data-gap="lg">
      <header className="page-head">
        <div>
          <p className="crumbs small">
            <Link to="/training">Training</Link> / Lesson
          </p>
          <Riso>{LESSON_TITLE}</Riso>
          <p className="page-head__sub">
            {staff
              ? `Taking the lesson as ${staff.pseudonym} (${staff.department}), enrolled after the ${run ? quarterLabel(run.config.scheduledAt) : ''} campaign. In a real deployment each person takes it themselves.`
              : 'The same micro lesson every clicker gets. Pass the quiz to earn a verifiable certificate.'}
          </p>
        </div>
      </header>

      <div
        className="progress"
        aria-label={`Step ${Math.min(step + 1, CARDS.length + 1)} of ${CARDS.length + 1}`}
      >
        {[...CARDS, { title: 'Quiz' }].map((c, i) => (
          <span
            key={c.title}
            className={`progress__step${i <= step ? ' is-done' : ''}${i === step ? ' is-current' : ''}`}
          >
            <span className="sr-only">{c.title}</span>
          </span>
        ))}
      </div>

      {!inQuiz && card && (
        <section className="lesson-card sheet sheet--blue" aria-live="polite">
          <span className="fig">
            Card {step + 1} of {CARDS.length}
          </span>
          <h2>{card.title}</h2>
          <p className="lesson-card__body">{card.body}</p>
          {card.example && (
            <div className="hover-demo">
              <a
                href={card.example.real}
                className="mail-link"
                onClick={(e) => e.preventDefault()}
                onMouseEnter={() => setHovered(true)}
                onFocus={() => setHovered(true)}
              >
                {card.example.text}
              </a>
              <div className="statusbar mono">
                {hovered ? card.example.real : 'Hover or focus the link above'}
              </div>
              {hovered && (
                <p className="small callout">
                  Spotted it? cedar1inehealth.example uses the digit 1. Not ours.
                </p>
              )}
            </div>
          )}
          <div className="row">
            <button type="button" className="btn" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              Back
            </button>
            <button type="button" className="btn btn--primary" onClick={() => setStep((s) => s + 1)}>
              {step === CARDS.length - 1 ? 'Start the quiz' : 'Next'}
            </button>
          </div>
        </section>
      )}

      {inQuiz && !issued && (
        <form className="quiz sheet" onSubmit={submitQuiz} aria-labelledby="quiz-title">
          <div className="sheet__head">
            <h2 id="quiz-title">Quiz, attempt {attempt}</h2>
            <span className="small muted">
              Pass mark {PASS_MARK * 100}%. Questions and answers are shuffled each attempt.
            </span>
          </div>
          <ol className="quiz__list">
            {quiz.questions.map((q, qi) => {
              const result = grade?.results.find((r) => r.questionId === q.id);
              return (
                <li
                  key={q.id}
                  className={`quiz__q${result ? (result.correct ? ' is-right' : ' is-wrong') : ''}`}
                >
                  <fieldset disabled={Boolean(grade)}>
                    <legend>
                      <span className="num">{qi + 1}.</span> {q.prompt}
                    </legend>
                    {q.options.map((o) => (
                      <label key={o.id} className="check-row quiz__opt">
                        <input
                          type="radio"
                          name={q.id}
                          value={o.id}
                          checked={answers[q.id] === o.id}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))}
                        />
                        <span>{o.text}</span>
                      </label>
                    ))}
                  </fieldset>
                  {result && (
                    <p className="quiz__why small">
                      {result.correct ? (
                        <CheckCircle size={18} weight="fill" className="ic-pass" aria-hidden="true" />
                      ) : (
                        <XCircle size={18} weight="fill" className="ic-block" aria-hidden="true" />
                      )}
                      <span>
                        <strong>{result.correct ? 'Correct.' : 'Not quite.'}</strong> {q.explanation}
                      </span>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          {!staff && !grade && (
            <div className="field quiz__name">
              <label htmlFor="cert-name">Name on your certificate (optional)</label>
              <input
                id="cert-name"
                type="text"
                value={visitorName}
                maxLength={60}
                onChange={(e) => setVisitorName(e.target.value)}
                autoComplete="off"
              />
              <span className="hint">Stored only in this browser. Leave blank for "Demo visitor".</span>
            </div>
          )}
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {grade && !grade.passed ? (
            <div className="quiz__result is-fail" role="status">
              <p>
                <strong>
                  {grade.correct} of {grade.total} ({grade.percent}%).
                </strong>{' '}
                You need {PASS_MARK * 100}% to pass. Read the explanations, then try a fresh set.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setAttempt((a) => a + 1);
                  setAnswers({});
                  setGrade(null);
                }}
              >
                Try again
              </button>
            </div>
          ) : (
            !grade && (
              <button type="submit" className="btn btn--primary">
                Submit answers
              </button>
            )
          )}
        </form>
      )}

      {issued && grade && (
        <section
          className="sheet sheet--pink quiz__result is-pass"
          role="status"
          aria-labelledby="pass-title"
        >
          <h2 id="pass-title">Passed with {grade.percent}%</h2>
          <p>
            Certificate <span className="mono">{issued.id}</span> issued to {issued.holderName}.
          </p>
          <div className="row">
            <Link className="btn btn--primary" to={`/certificate/${issued.id}`}>
              View and print certificate
            </Link>
            <Link className="btn" to={`/verify/${issued.id}`}>
              Open the verification page
            </Link>
            <Link className="btn btn--ghost" to="/training">
              Back to training
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
