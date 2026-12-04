import { describe, it, expect } from 'vitest';
import { fixedSets, examSpec, questionPool, scoreV16 } from '@/components/features/practice/v16j-domain';
import type { Question } from '@/components/features/practice/domain';
const bank: Question[] = Array.from({ length: 600 }, (_, i) => ({
  n: i + 1,
  chuong: (i % 6) + 1,
  q: 'Q',
  a: ['A', 'B'],
  c: 0,
  l: i < 60 ? 1 : 0,
  e: '',
}));
describe('v16j exam compatibility', () => {
  it('generates 19 stable B sets with 30 distinct questions and exactly one critical question', () => {
    const sets = fixedSets(bank, 'B', 'cur');
    expect(sets).toHaveLength(19);
    expect(sets).toEqual(fixedSets(bank, 'B', 'cur'));
    for (const qs of sets) {
      expect(qs).toHaveLength(30);
      expect(new Set(qs.map((q) => q.n)).size).toBe(30);
      expect(qs.filter((q) => q.l)).toHaveLength(1);
    }
  });
  it('applies source future B spec and marks unknown thresholds as estimated', () => {
    expect(examSpec('B', 'nw', 600)).toMatchObject({
      n: 50,
      minutes: 33,
      pass: 45,
      estimated: false,
    });
    expect(examSpec('C1', 'cur', 600)).toMatchObject({
      n: 35,
      minutes: 22,
      pass: 32,
      estimated: true,
    });
  });
  it('excludes vehicle construction from motorcycle pool', () =>
    expect(questionPool(bank, 'A1').every((q) => q.chuong !== 4)).toBe(true));
  it('fails even with enough correct answers if the critical question is unanswered', () => {
    const qs = fixedSets(bank, 'B', 'cur')[0];
    expect(
      scoreV16(
        qs,
        Object.fromEntries(qs.filter((q) => !q.l).map((q) => [q.n, q.c])),
        examSpec('B', 'cur', 600),
      ),
    ).toMatchObject({ correct: 29, pass: false, criticalFailed: true });
  });
});
