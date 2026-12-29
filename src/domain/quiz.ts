import { rngFor, shuffle } from './prng';

export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: QuizOption[];
  correct: string;
  explanation: string;
}

export const PASS_MARK = 0.8;
export const QUESTIONS_PER_QUIZ = 5;

export const QUESTION_BANK: readonly QuizQuestion[] = [
  {
    id: 'q-domain',
    prompt: 'Which sender address could genuinely belong to Cedarline Health?',
    options: [
      { id: 'a', text: 'it@cedarline-health.example' },
      { id: 'b', text: 'it@cedarlinehealth-support.example' },
      { id: 'c', text: 'it@helpdesk.cedarlinehealth.example' },
      { id: 'd', text: 'it@cedar1inehealth.example' },
    ],
    correct: 'c',
    explanation:
      'Only a real subdomain of cedarlinehealth.example is ours. Hyphens, suffixes and swapped letters are lookalikes.',
  },
  {
    id: 'q-hover',
    prompt: 'A link says "Open the Policy Hub". What should you do before clicking?',
    options: [
      { id: 'a', text: 'Hover over it (or long-press on a phone) and read the real address' },
      { id: 'b', text: 'Check that the button looks like our branding' },
      { id: 'c', text: 'Forward it to a colleague to see if they clicked it' },
      { id: 'd', text: 'Nothing, link text always matches the destination' },
    ],
    correct: 'a',
    explanation:
      'Link text can say anything. The address it points to is the only thing that matters, and branding is easy to copy.',
  },
  {
    id: 'q-report',
    prompt: 'You clicked a link and typed your password before realising it was fake. What now?',
    options: [
      { id: 'a', text: 'Say nothing, it was probably harmless' },
      { id: 'b', text: 'Report it right away with the Report button and call the Service Desk' },
      { id: 'c', text: 'Delete the email so nobody else sees it' },
      { id: 'd', text: 'Wait to see if anything strange happens' },
    ],
    correct: 'b',
    explanation:
      'Fast reporting lets IT reset your password and pull the email from other inboxes. You will not be in trouble for reporting.',
  },
  {
    id: 'q-bank',
    prompt: 'A known vendor emails new bank details for their invoices. What is the safe step?',
    options: [
      { id: 'a', text: 'Reply to the email and ask them to confirm' },
      { id: 'b', text: 'Update the details, the invoice number matches' },
      { id: 'c', text: 'Call the vendor on the number already on file before changing anything' },
      { id: 'd', text: 'Call the phone number in the email signature' },
    ],
    correct: 'c',
    explanation: 'Replies and numbers in the email may reach the attacker. Use a contact you already trust.',
  },
  {
    id: 'q-urgency',
    prompt: 'Why do phishing emails so often include a short deadline?',
    options: [
      { id: 'a', text: 'Because real systems really do expire quickly' },
      { id: 'b', text: 'To make you act before you think it through' },
      { id: 'c', text: 'Because email is slow' },
      { id: 'd', text: 'Deadlines are rare in phishing' },
    ],
    correct: 'b',
    explanation: 'Urgency is the most common lever. If a message rushes you, slow down.',
  },
  {
    id: 'q-voicemail',
    prompt: 'A voicemail notification asks you to sign in with your email password to listen. This is:',
    options: [
      { id: 'a', text: 'Normal for privacy' },
      { id: 'b', text: 'A red flag: voicemail never needs your email password' },
      { id: 'c', text: 'Fine if the caller number is local' },
      { id: 'd', text: 'Fine if it arrives during work hours' },
    ],
    correct: 'b',
    explanation:
      'Our phone system attaches voicemail as an audio file. A sign-in page in between is a credential trap.',
  },
  {
    id: 'q-attachment',
    prompt: 'Which file name is most likely to be dangerous?',
    options: [
      { id: 'a', text: 'Coverage_Q1.xlsx shared inside our workspace' },
      { id: 'b', text: 'Invoice_2093.pdf.html' },
      { id: 'c', text: 'Lunch_rota.docx from your manager' },
      { id: 'd', text: 'Wifi_notice.pdf from IT on the intranet' },
    ],
    correct: 'b',
    explanation: 'A double extension hides a web page or program behind a harmless looking name.',
  },
  {
    id: 'q-greeting',
    prompt: 'An email opens with "Dear user". On its own, what does that suggest?',
    options: [
      { id: 'a', text: 'Nothing, greetings never matter' },
      { id: 'b', text: 'The sender may not know who you are: a mass send' },
      { id: 'c', text: 'It is definitely from IT' },
      { id: 'd', text: 'It is a secure message' },
    ],
    correct: 'b',
    explanation: 'A generic greeting is a weak signal alone, but combined with other flags it adds up.',
  },
  {
    id: 'q-unsure',
    prompt: 'You are not sure whether an email is real. What is the best move?',
    options: [
      { id: 'a', text: 'Click the link to check' },
      { id: 'b', text: 'Report it. A false alarm costs IT seconds; a missed phish can cost days' },
      { id: 'c', text: 'Ignore it and hope' },
      { id: 'd', text: 'Reply asking if it is real' },
    ],
    correct: 'b',
    explanation: 'We would rather review a hundred safe emails than miss one real attack.',
  },
  {
    id: 'q-mfa',
    prompt: 'You get a sign-in approval prompt on your phone that you did not start. You should:',
    options: [
      { id: 'a', text: 'Approve it to make it go away' },
      { id: 'b', text: 'Deny it and tell the Service Desk, someone may have your password' },
      { id: 'c', text: 'Approve it if it shows our logo' },
      { id: 'd', text: 'Turn off your phone' },
    ],
    correct: 'b',
    explanation: 'An unexpected prompt means someone is trying your password right now. Deny and report.',
  },
];

export interface QuizInstance {
  seed: string;
  questions: QuizQuestion[];
}

/** Draws questions from the bank and shuffles both question and option order for the given seed. */
export function buildQuiz(
  seed: string,
  count = QUESTIONS_PER_QUIZ,
  bank: readonly QuizQuestion[] = QUESTION_BANK,
): QuizInstance {
  if (count < 1 || count > bank.length) throw new Error(`Quiz size must be between 1 and ${bank.length}`);
  const rng = rngFor('quiz', seed);
  const questions = shuffle(rng, bank)
    .slice(0, count)
    .map((q) => ({ ...q, options: shuffle(rng, q.options) }));
  return { seed, questions };
}

export interface QuizGrade {
  correct: number;
  total: number;
  percent: number;
  passed: boolean;
  results: { questionId: string; chosen: string | null; correct: boolean }[];
}

export function gradeQuiz(
  quiz: QuizInstance,
  answers: Readonly<Record<string, string | undefined>>,
): QuizGrade {
  const results = quiz.questions.map((q) => {
    const chosen = answers[q.id] ?? null;
    const valid = chosen !== null && q.options.some((o) => o.id === chosen);
    return { questionId: q.id, chosen, correct: valid && chosen === q.correct };
  });
  const correct = results.filter((r) => r.correct).length;
  const total = quiz.questions.length;
  const percent = total ? Math.round((correct / total) * 100) : 0;
  return { correct, total, percent, passed: total > 0 && correct / total >= PASS_MARK, results };
}
