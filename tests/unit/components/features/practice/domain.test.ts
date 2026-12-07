import { describe, it, expect } from 'vitest';
import { parseBank, createExam, scoreExam } from '@/components/features/practice/domain';
const bank = parseBank(
  Array.from({ length: 60 }, (_, i) => ({
    n: i + 1,
    chuong: (i % 6) + 1,
    q: 'Q' + i,
    a: ['a', 'b'],
    c: 0,
    l: i < 3 ? 1 : 0,
    e: '',
  })),
);
describe('practice bank', () => {
  it('creates a full B exam with one critical question', () => {
    const exam = createExam(bank, 'B', () => 0.5);
    expect(exam).toHaveLength(30);
    expect(exam.filter((q) => q.l)).toHaveLength(1);
  });
  it('fails an otherwise passing exam if the critical question is wrong', () => {
    const exam = createExam(bank, 'B', () => 0.5);
    const answers = Object.fromEntries(exam.map((q) => [q.n, q.l ? 1 : 0]));
    expect(scoreExam(exam, answers, 'B')).toMatchObject({
      correct: 29,
      criticalFailed: true,
      pass: false,
    });
  });
  it('rejects duplicate question IDs', () => expect(() => parseBank([bank[0], bank[0]])).toThrow());
});
