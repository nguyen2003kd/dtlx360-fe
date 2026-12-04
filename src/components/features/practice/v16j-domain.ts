import { shuffle, type Question } from './domain';
export const LICENSES = [
  'A1',
  'A',
  'B1',
  'B',
  'C1',
  'C',
  'D1',
  'D2',
  'D',
  'BE',
  'C1E',
  'CE',
  'D1E',
  'D2E',
  'DE',
] as const;
export type License = (typeof LICENSES)[number];
export type Rule = 'cur' | 'nw';
export type Spec = {
  n: number;
  minutes: number;
  pass: number;
  estimated: boolean;
  scaled: boolean;
};
type Base = [number, number, number | null];
const rules: Partial<Record<License, [Base, Base]>> = {
  A1: [
    [25, 19, 21],
    [40, 27, 36],
  ],
  A: [
    [25, 19, 23],
    [40, 27, 36],
  ],
  B: [
    [30, 20, 27],
    [50, 33, 45],
  ],
  C1: [
    [35, 22, null],
    [60, 40, null],
  ],
  C: [
    [40, 24, null],
    [70, 47, null],
  ],
  D1: [
    [45, 26, null],
    [80, 53, null],
  ],
  D2: [
    [45, 26, null],
    [80, 53, null],
  ],
  D: [
    [45, 26, null],
    [80, 53, null],
  ],
};
export function isMoto(kind: License) {
  return ['A1', 'A', 'B1'].includes(kind);
}
export function questionPool(bank: Question[], kind: License) {
  return isMoto(kind) ? bank.filter((q) => q.chuong !== 4) : bank;
}
export function examSpec(kind: License, rule: Rule, available: number): Spec {
  const [baseN, baseT, baseP] = rules[kind]?.[rule === 'nw' ? 1 : 0] ?? [45, 26, null];
  const n = Math.min(baseN, available);
  return {
    n,
    minutes: Math.max(5, Math.round((baseT * n) / baseN)),
    pass: Math.ceil(n * (baseP ? baseP / baseN : 0.9)),
    estimated: baseP === null,
    scaled: n < baseN,
  };
}
export function seeded(str: string) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function compose(pool: Question[], n: number, random: () => number, count: number) {
  if (!n || pool.length < n) return [];
  const critical = shuffle(
      pool.filter((q) => q.l === 1),
      random,
    ),
    rest = pool.filter((q) => q.l === 0);
  const slots = n - (critical.length ? 1 : 0);
  if (!critical.length || rest.length < slots) return [];
  // Keep v16j grouping and quota ordering, with a guard for invalid custom banks.
  const groups = new Map<number, Question[]>();
  rest.forEach((q) => groups.set(q.chuong, [...(groups.get(q.chuong) ?? []), q]));
  const keys = [...groups.keys()];
  const rows = keys.map((k) => shuffle(groups.get(k)!, random));
  const raw = rows.map((g) => (slots * g.length) / Math.max(1, rest.length)),
    quota = raw.map(Math.floor);
  let left = slots - quota.reduce((a, b) => a + b, 0);
  raw
    .map((x, i) => ({ r: x - Math.floor(x), i }))
    .sort((a, b) => b.r - a.r)
    .forEach(({ i }) => {
      if (left > 0 && quota[i] < rows[i].length) {
        quota[i]++;
        left--;
      }
    });
  return Array.from({ length: count }, (_, k) =>
    [
      critical[k % critical.length],
      ...rows.flatMap((g, i) =>
        Array.from(
          { length: Math.min(quota[i], g.length) },
          (_, j) => g[(k * quota[i] + j) % g.length],
        ),
      ),
    ].sort((a, b) => a.n - b.n),
  ).filter((qs) => qs.length === n);
}
export function fixedSets(bank: Question[], kind: License, rule: Rule, source = '600') {
  const pool = questionPool(bank, kind),
    spec = examSpec(kind, rule, pool.length);
  const count = Math.max(
    1,
    Math.min(30, Math.ceil(pool.filter((q) => !q.l).length / Math.max(1, spec.n - 1))),
  );
  return compose(pool, spec.n, seeded([kind, rule, source, pool.length].join('|')), count);
}
export function scoreV16(questions: Question[], answers: Record<number, number>, spec: Spec) {
  const correct = questions.filter((q) => answers[q.n] === q.c).length,
    criticalFailed = questions.some((q) => q.l === 1 && answers[q.n] !== q.c);
  return {
    correct,
    total: questions.length,
    criticalFailed,
    pass: questions.length === spec.n && spec.n > 0 && correct >= spec.pass && !criticalFailed,
  };
}
