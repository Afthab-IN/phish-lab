# Phish Lab

A phishing awareness program for a 162-person clinic group: realistic healthcare lures, a seeded behavioural simulation of every campaign, a hands-on inbox you can try yourself, and a training loop that ends in a verifiable certificate.

**Live demo:** https://afthab-phish-lab.vercel.app

Everything runs in your browser. No real email is sent, no server stores anything, and the clinic group (Cedarline Health) and its staff are fictional.

![Overview: human risk score, start here panel and quarter over quarter trend](docs/screenshots/overview.png)

## The problem

Most healthcare breaches start with an email. A clinic's front desk, billing team and care coordinators read hundreds of messages a day from vendors, payers, HR and the EHR, under time pressure, with patients waiting. Buying a phishing tool is easy. Running a program well is not:

- Click rate alone tells leadership very little. What matters is how fast someone reports a phish, whether clicks turn into handed-over passwords, and whether the same people keep falling for it.
- Programs that shame people or hand click lists to HR make staff hide mistakes, which is the opposite of what security needs.
- Auditors (HIPAA, SOC 2, ISO 27001) want evidence that training happens and works, not a slide that says "we did phishing".

Phish Lab shows how I would run that program: plan it, measure it honestly, teach instead of blame, and report it in a way a CEO or auditor can read in two minutes.

## What it does

| Area                  | What you can do                                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Lure library**      | Eight healthcare lures (password expiry, voicemail, vendor bank change, HR policy, shared document, EHR downtime, parcel, benefits enrollment), each rated 1 to 5 for difficulty with hand-annotated red flags drawn on the actual email. All senders and links use reserved `.example` domains. |
| **Campaign builder**  | Pick a lure, an audience by department and location, a send hour, staggered batches and a landing page (lookalike sign-in, fake file, or straight to the lesson). A pre-flight panel applies the program rules before launch, and a model forecast shows the expected outcome.                   |
| **Time-lapse**        | Each campaign replays as a time-lapse: 160 dots by department turning opened, clicked, submitted or reported, with a scrubber, event log, funnel and a "clicks against reports" race chart.                                                                                                      |
| **Try it yourself**   | A six-email inbox as a Patient Access Rep. Three emails are genuine, three are practice phish. Hover links to see where they go, report, delete or click. Fall for one and you get a debrief with the red flags circled on the email you just read. Scored at the end.                           |
| **Analytics**         | Funnel (sent, opened, clicked, submitted, reported), time to first click against time to first report per quarter, a department heat map with small groups suppressed, repeat clickers as pseudonyms, quarter over quarter trend, and a human risk score with its formula and every input shown. |
| **Training loop**     | Everyone who clicks is enrolled in a three minute lesson with a five-question shuffled quiz (80% pass mark). Passing issues a printable certificate with a QR code and a unique check-digit id that anyone can verify at `/verify/:id`.                                                          |
| **Ethics and safety** | The program rules in plain English, what data is and is not kept, an opt-out register (a category such as Leave, never the personal detail), and an audit log of every sensitive action such as revealing names.                                                                                 |
| **Leadership report** | A one-page, print-ready report: summary, KPIs, trend, departments, recommendations and a control evidence table. Campaign and training data export as CSV.                                                                                                                                       |

![Try it yourself: the debrief circles each red flag on the email you just fell for](docs/screenshots/try-it-debrief.png)

The seeded year tells a believable story: click rate falls from 28.0% in Q1 to 12.5% in Q4 while the report rate rises from 5.6% to 35.0%, and the human risk score drops from 49.4 to 33.8. These are simulated numbers from the model below, not real results.

![Campaign time-lapse for the Q4 EHR downtime lure](docs/screenshots/campaign-timelapse.png)

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages] --> Store[(IndexedDB via Dexie)]
    Store --> Program[runProgram]
    Program --> Sim[simulateCampaign]
    Sim --> Model[behavioural model]
    Program --> Funnel[funnel + risk score]
    Program --> Enrol[enrolments]
    Enrol --> Quiz[quiz + certificate ids]
  end
  Seed[deterministic seed] --> Store
```

All logic lives in pure TypeScript modules under `src/domain/`, with no React and no storage, so it is easy to test.

**Behavioural model** (`behavior.ts`). Every recipient gets four probabilities: open, click given open, submit given click, report given open. Click starts from a department baseline (Front Desk clicks most, IT least) and is multiplied by lure difficulty, time of day, a personal susceptibility trait, previous clicks, completed lessons and program maturity. Every value is clamped to sensible bounds.

**Simulation** (`simulate.ts`). Random draws come from a seeded generator keyed by campaign seed and staff id, so the same campaign always replays the same way. Mail arrives in staggered batches, actions that would fall overnight move to the next working morning, and the results feed the time-lapse.

**Program fold** (`program.ts`). Campaigns run in date order. Each one sees who clicked before and who finished training before it started, which is how lessons visibly change the next quarter. Clickers are enrolled with a 14-day due date. Department and location stats hide any group under five people.

**Human risk score** (`risk.ts`). Shown in full in the app:

```
score = 100 x ( 0.35 x click + 0.30 x submit + 0.15 x repeat + 0.10 x untrained + 0.10 x reporting gap )
```

Each input is scaled from 0 to 1 against a ceiling (40% clicks, 20% submissions, 15% repeat clickers, a 60% reporting target). Bands: Low under 25, Moderate under 45, Elevated under 65, High above.

**Certificate ids** (`certificate.ts`). Ids look like `PL-7K2M-QX4D-R`: eight Crockford base32 characters from a hash of holder, lesson and time, plus a Luhn mod 32 check character. The verifier forgives case, spaces, hyphens and O/0, I/1 and L/1 mix-ups, and catches every single-character typo before it looks anything up.

**Pre-flight rules** (`ethics.ts`). Audiences under five people are blocked, sensitive lures need recorded HR sign-off, leaving leadership out raises a warning, sends outside 7 AM to 5 PM raise a warning, and opted-out staff are always skipped.

![Analytics: risk formula, funnel, heat map and repeat clickers](docs/screenshots/analytics.png)

## Framework mapping

| Framework           | Control                                                      | Evidence in Phish Lab                                    |
| ------------------- | ------------------------------------------------------------ | -------------------------------------------------------- |
| HIPAA Security Rule | 45 CFR 164.308(a)(5)(i) Security awareness and training      | Quarterly simulations, micro lessons, completion records |
| HIPAA Security Rule | 164.308(a)(5)(ii)(A) Security reminders                      | Teachable moment on every click, quarterly cadence       |
| HIPAA Security Rule | 164.308(a)(5)(ii)(B) Protection from malicious software      | Attachment and download lures, report rate trend         |
| HIPAA Security Rule | 164.308(a)(5)(ii)(D) Password management                     | Credential submission rate, MFA recommendation           |
| SOC 2 (2017 TSC)    | CC1.4 Commitment to competence; CC2.2 Internal communication | Training loop, certificates, leadership report           |
| ISO/IEC 27001:2022  | A.6.3 Awareness, education and training                      | Assigned lessons, quiz results, verifiable certificates  |
| NIST CSF 2.0        | PR.AT-01 Awareness and training                              | Human risk score trend, department heat map              |

## Run it locally

You need Node 22 and pnpm.

```bash
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 pnpm install
pnpm dev          # http://localhost:5403
```

Other scripts: `pnpm build`, `pnpm preview`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm screenshots`.

Use **Reset demo data** in the footer at any time to restore the seeded year.

## Tests

- **138 unit tests** (Vitest) across the domain layer: generator determinism, model bounds across every input combination and the direction of each effect, simulation causality and batching, funnel maths on a hand-built campaign, the risk formula against a hand calculation plus monotonicity, quiz shuffling and grading at the pass mark, certificate ids (every single-character typo is caught, every adjacent swap except the one Luhn blind spot of 0 and Z, no collisions in 5,000 ids), CSV escaping and formula injection, pre-flight rules, inbox scoring, lure data integrity (every red flag defined and used, every domain `.example`) and the seeded year as a whole.
- **14 end-to-end smoke tests** (Playwright, system Chrome): every page renders with no console or CSP errors; a password typed into the lookalike page never reaches IndexedDB or local storage; the builder launches and replays a campaign; sensitive lures stay blocked until HR signs off; lesson to quiz to certificate to public verification, including a tampered id; revealing names needs a reason and lands in the audit log; CSV export; reset; and no sideways scrolling at 375 px.

CI runs lint, typecheck, unit tests, build and the smoke tests on every push.

## Security notes

- **Nothing leaves the browser.** No backend, no analytics, no third-party scripts or fonts. Data lives in IndexedDB on your machine.
- **Passwords are never read.** The lookalike sign-in field has no name, its form is reset on submit, and only the fact that a form was sent is recorded. An end-to-end test checks that a typed password is not stored anywhere.
- **Strict headers** in `vercel.json`: a Content Security Policy with `script-src 'self'` and `style-src 'self'` (no inline scripts or styles, no `unsafe-eval`), `frame-ancestors 'none'`, HSTS, `X-Content-Type-Options: nosniff`, a strict Referrer-Policy, a Permissions-Policy that turns off camera, microphone, geolocation and payment, and same-origin opener and resource policies. The preview server sends the same policy, so the e2e tests run under it.
- **CSV exports** escape quotes and neutralise cells that start with `=`, `+`, `-` or `@`, so a file opened in Excel cannot run a formula.
- **Privacy by default.** Individuals are pseudonyms ("Staff 7G21"); showing names asks for a reason and writes it to the audit log. Groups under five people are hidden.

## Built by Syed Afthab

[afthab-in.github.io](https://afthab-in.github.io/)

Released under the MIT License.
