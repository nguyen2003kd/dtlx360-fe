import { z } from 'zod';
export const TOPICS: Record<number, string> = {
  1: 'Khái niệm và quy tắc giao thông',
  2: 'Văn hoá giao thông và đạo đức người lái xe',
  3: 'Kỹ thuật lái xe',
  4: 'Cấu tạo và sửa chữa',
  5: 'Báo hiệu đường bộ',
  6: 'Giải thế sa hình và tình huống giao thông',
};
const questionSchema = z
  .object({
    n: z.number().int().positive(),
    chuong: z.number().int().min(1).max(6),
    q: z.string().min(1),
    a: z.array(z.string().min(1)).min(2).max(6),
    c: z.number().int().nonnegative(),
    l: z.union([z.literal(0), z.literal(1)]),
    e: z.string().default(''),
    img: z
      .string()
      .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/)
      .optional(),
  })
  .refine((x) => x.c < x.a.length, 'Đáp án vượt quá số lựa chọn');
export type Question = z.infer<typeof questionSchema>;
export function parseBank(value: unknown): Question[] {
  const bank = z.array(questionSchema).min(1).max(2000).parse(value);
  if (new Set(bank.map((q) => q.n)).size !== bank.length) throw new Error('Trùng số câu hỏi.');
  return bank.sort((a, b) => a.n - b.n);
}
// Configuration from the supplied prototypes, not a verified official examination specification.
// C1 pass threshold is from the old admin settings; the client leaves it unset.
export const EXAM = {
  B: { n: 30, minutes: 20, pass: 27 },
  C1: { n: 35, minutes: 22, pass: 32 },
} as const;
export type ExamClass = keyof typeof EXAM;
export function shuffle<T>(items: T[], random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function createExam(bank: Question[], kind: ExamClass, random = Math.random) {
  const spec = EXAM[kind],
    critical = shuffle(
      bank.filter((q) => q.l === 1),
      random,
    ),
    rest = bank.filter((q) => q.l === 0);
  if (!critical.length || rest.length < spec.n - 1)
    throw new Error('Ngân hàng chưa đủ câu để tạo đề theo cấu hình này.');
  const slots = spec.n - 1;
  const groups = Object.keys(TOPICS).map((k) =>
    shuffle(
      rest.filter((q) => q.chuong === Number(k)),
      random,
    ),
  );
  const raw = groups.map((g) => (slots * g.length) / rest.length),
    quota = raw.map(Math.floor);
  let left = slots - quota.reduce((s, n) => s + n, 0);
  raw
    .map((n, i) => ({ i, remainder: n - Math.floor(n) }))
    .sort((a, b) => b.remainder - a.remainder)
    .forEach(({ i }) => {
      if (left > 0 && quota[i] < groups[i].length) {
        quota[i]++;
        left--;
      }
    });
  const chosen = [critical[0], ...groups.flatMap((g, i) => g.slice(0, quota[i]))];
  if (chosen.length !== spec.n) throw new Error('Không đủ câu theo chủ đề.');
  return chosen.sort((a, b) => a.n - b.n);
}
export function scoreExam(questions: Question[], answers: Record<number, number>, kind: ExamClass) {
  const correct = questions.filter((q) => answers[q.n] === q.c).length;
  const criticalFailed = questions.some((q) => q.l === 1 && answers[q.n] !== q.c);
  return {
    correct,
    total: questions.length,
    criticalFailed,
    pass: questions.length === EXAM[kind].n && correct >= EXAM[kind].pass && !criticalFailed,
  };
}
