import { describe, expect, it } from 'vitest';
import { buildQuiz, gradeQuiz, PASS_MARK, QUESTION_BANK, QUESTIONS_PER_QUIZ } from './quiz';

describe('question bank', () => {
  it('has unique ids and every correct answer exists among the options', () => {
    expect(new Set(QUESTION_BANK.map((q) => q.id)).size).toBe(QUESTION_BANK.length);
    for (const q of QUESTION_BANK) {
      expect(q.options.map((o) => o.id)).toContain(q.correct);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      expect(q.explanation.length).toBeGreaterThan(10);
    }
  });
});

describe('buildQuiz', () => {
  it('draws the right number of distinct questions', () => {
    const quiz = buildQuiz('seed-1');
    expect(quiz.questions).toHaveLength(QUESTIONS_PER_QUIZ);
    expect(new Set(quiz.questions.map((q) => q.id)).size).toBe(QUESTIONS_PER_QUIZ);
  });

  it('is deterministic per seed and shuffles between seeds', () => {
    expect(buildQuiz('same')).toEqual(buildQuiz('same'));
    const orders = new Set(
      Array.from({ length: 20 }, (_, i) =>
        buildQuiz(`s-${i}`)
          .questions.map((q) => q.id)
          .join(','),
      ),
    );
    expect(orders.size).toBeGreaterThan(10);
  });

  it('shuffles options but keeps the same set', () => {
    let moved = false;
    for (let i = 0; i < 20; i++) {
      for (const q of buildQuiz(`o-${i}`).questions) {
        const original = QUESTION_BANK.find((b) => b.id === q.id)!;
        expect([...q.options].map((o) => o.id).sort()).toEqual([...original.options].map((o) => o.id).sort());
        if (q.options.map((o) => o.id).join() !== original.options.map((o) => o.id).join()) moved = true;
      }
    }
    expect(moved).toBe(true);
  });

  it('rejects impossible sizes', () => {
    expect(() => buildQuiz('x', 0)).toThrow();
    expect(() => buildQuiz('x', QUESTION_BANK.length + 1)).toThrow();
  });
});

describe('gradeQuiz', () => {
  const quiz = buildQuiz('grade');
  const allRight = Object.fromEntries(quiz.questions.map((q) => [q.id, q.correct]));

  it('gives 100% for all correct', () => {
    const g = gradeQuiz(quiz, allRight);
    expect(g).toMatchObject({ correct: 5, total: 5, percent: 100, passed: true });
  });

  it('passes at exactly the pass mark and fails below it', () => {
    expect(PASS_MARK).toBe(0.8);
    const wrongOption = (i: number) =>
      quiz.questions[i]!.options.find((o) => o.id !== quiz.questions[i]!.correct)!.id;
    const oneWrong = { ...allRight, [quiz.questions[0]!.id]: wrongOption(0) };
    expect(gradeQuiz(quiz, oneWrong)).toMatchObject({ correct: 4, percent: 80, passed: true });
    const twoWrong = { ...oneWrong, [quiz.questions[1]!.id]: wrongOption(1) };
    expect(gradeQuiz(quiz, twoWrong)).toMatchObject({ correct: 3, percent: 60, passed: false });
  });

  it('treats unanswered and invalid answers as wrong', () => {
    const { [quiz.questions[0]!.id]: _skip, ...rest } = allRight;
    void _skip;
    expect(gradeQuiz(quiz, rest).correct).toBe(4);
    expect(gradeQuiz(quiz, { ...allRight, [quiz.questions[1]!.id]: 'not-an-option' }).correct).toBe(4);
    expect(gradeQuiz(quiz, {}).passed).toBe(false);
  });

  it('reports a result per question in quiz order', () => {
    const g = gradeQuiz(quiz, allRight);
    expect(g.results.map((r) => r.questionId)).toEqual(quiz.questions.map((q) => q.id));
  });
});
