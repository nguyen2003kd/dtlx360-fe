import { appConfig } from '@/configs/base';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Clock3,
  FileUp,
  LayoutGrid,
  RotateCcw,
  Settings2,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LearningHome } from './LearningHome';
import { ReferencePages, type ReferenceMode } from './ReferencePages';
import { LearnerLogin } from './LearnerLogin';
import {
  readLocal,
  writeLocal,
  readLearnerProfile,
  learnerProgressKey,
  LEARNER_PROFILE_KEY,
  type Profile,
} from './learner-storage';
import {
  LICENSES,
  questionPool,
  fixedSets,
  compose,
  examSpec,
  scoreV16,
  type License,
  type Rule,
  type Spec,
} from './v16j-domain';
import {
  IdCard,
  Lightbulb,
  Route,
  LibraryBig,
  Volume2,
  VolumeX,
  LogIn,
  LogOut,
  Menu,
  ChevronDown,
} from 'lucide-react';
import './practice.css';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/shared/Feedback';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { cn } from '@/lib/utils';
import { parseBank, TOPICS, type Question } from './domain';
type Mode = 'home' | 'study' | 'exam' | 'history' | ReferenceMode;
type History = {
  id: string;
  kind: License;
  at: string;
  correct: number;
  total: number;
  pass: boolean;
  set?: number;
  rule?: Rule;
};
type FixedResult = { correct: number; total: number; pass: boolean };
const panel = 'rounded-xl border border-slate-200 bg-white p-4 sm:p-6';
export default function PracticePage() {
  const [profile, setProfile] = useState<Profile>(readLearnerProfile);
  function enter(p: Profile) {
    writeLocal(LEARNER_PROFILE_KEY, p);
    setProfile(p);
  }
  function logout() {
    writeLocal(LEARNER_PROFILE_KEY, null);
    setProfile(readLearnerProfile());
  }
  return (
    <PracticeWorkspace
      key={learnerProgressKey(profile)}
      profile={profile}
      onEnter={enter}
      onLogout={logout}
    />
  );
}
function PracticeWorkspace({
  profile,
  onEnter,
  onLogout,
}: {
  profile: Profile;
  onEnter: (p: Profile) => void;
  onLogout: () => void;
}) {
  const storage = learnerProgressKey(profile);
  const guest = !profile.phone;
  const [loginOpen, setLoginOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [moreMenu, setMoreMenu] = useState(false);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenu(false);
        setMoreMenu(false);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [source, setSource] = useState<'600' | 'nap' | null>(null);
  const [guide, setGuide] = useState<number | null>(null);
  const [setId, setSetId] = useState(-1);
  const [rule, setRule] = useState<Rule>('cur');
  const [frozen, setFrozen] = useState<Spec | null>(null);
  const [fixedResults, setFixedResults] = useState<Record<string, FixedResult>>(() =>
    readLocal(storage + ':sets', {}),
  );
  const [showAll, setShowAll] = useState(false);
  const [readQuestions, setReadQuestions] = useState(false);
  const [readExplanation, setReadExplanation] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState('');
  const completed = useRef(false);
  const [bank, setBank] = useState<Question[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>('home');
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [mode]);
  const [topic, setTopic] = useState('all');
  const [filter, setFilter] = useState('all');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>(() =>
    readLocal(storage + ':answers', {}),
  );
  const [saved, setSaved] = useState<number[]>(() => readLocal(storage + ':saved', []));
  const [kind, setKind] = useState<License>(() => readLocal(storage + ':kind', profile.kind));
  const [exam, setExam] = useState<Question[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<number, number>>({});
  const [examIndex, setExamIndex] = useState(0);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState<History[]>(() => readLocal(storage + ':history', []));
  const [confirm, setConfirm] = useState<'submit' | 'quit' | null>(null);
  const running = exam.length > 0 && !finished;
  const pool = useMemo(() => questionPool(bank, kind), [bank, kind]);
  const spec = examSpec(kind, rule, pool.length);
  const sets = useMemo(
    () => fixedSets(bank, kind, rule, source ?? '600'),
    [bank, kind, rule, source],
  );
  const resultKey = (k: number) => [kind, rule, source ?? '600', k].join('|');
  const doneSets = sets.filter((_, k) => fixedResults[resultKey(k)]);
  const passedSets = sets.filter((_, k) => fixedResults[resultKey(k)]?.pass);
  const nextSet = Math.max(
    0,
    sets.findIndex((_, k) => !fixedResults[resultKey(k)] || !fixedResults[resultKey(k)].pass),
  );
  useEffect(() => {
    const controller = new AbortController();
    fetch(import.meta.env.BASE_URL + 'practice/bank600.json', { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error('No bank');
        return parseBank(await r.json());
      })
      .then((b) => {
        if (!controller.signal.aborted) {
          setBank(b);
          setSource('600');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (source === '600') {
      writeLocal(storage + ':answers', answers);
      writeLocal(storage + ':saved', saved);
      writeLocal(storage + ':history', history);
      writeLocal(storage + ':sets', fixedResults);
      writeLocal(storage + ':kind', kind);
    }
  }, [source, storage, answers, saved, history, fixedResults, kind]);
  function changeKind(k: License) {
    if (running) return;
    setKind(k);
    setIndex(0);
    setTopic('all');
    setFilter('all');
    setGuide(null);
    setFinished(false);
    setExam([]);
  }
  function changeRule(r: Rule) {
    setRule(r);
    setGuide(null);
    setFinished(false);
    setExam([]);
  }
  function complete() {
    if (!exam.length || !frozen || completed.current) return;
    completed.current = true;
    const result = scoreV16(exam, examAnswers, frozen);
    setFinished(true);
    setHistory((h) =>
      [
        {
          id: crypto.randomUUID(),
          kind,
          at: new Date().toISOString(),
          correct: result.correct,
          total: result.total,
          pass: result.pass,
          set: setId,
          rule,
        },
        ...h,
      ].slice(0, 30),
    );
    if (setId >= 0) setFixedResults((x) => ({ ...x, [resultKey(setId)]: result }));
    setAnswers((a) => ({
      ...a,
      ...Object.fromEntries(exam.map((q) => [q.n, examAnswers[q.n] ?? -1])),
    }));
    setConfirm(null);
  }
  const finishRef = useRef(complete);
  useEffect(() => {
    finishRef.current = complete;
  });
  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) finishRef.current();
    }, 250);
    return () => window.clearInterval(interval);
  }, [running, deadline]);
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error('Tệp vượt quá 20 MB.');
      const parsed = parseBank(JSON.parse(await f.text()));
      setBank(parsed);
      setSource('nap');
      setAnswers({});
      setSaved([]);
      setFixedResults({});
      setHistory([]);
      setGuide(null);
      setExam([]);
      setFinished(false);
      setIndex(0);
      setTopic('all');
      setFilter('all');
      setMessage('Đã nạp ' + parsed.length + ' câu hỏi.');
    } catch {
      setMessage('Không đọc được ngân hàng JSON. Kiểm tra định dạng và ảnh nhúng.');
    }
  }
  const list = useMemo(
    () =>
      pool.filter(
        (q) =>
          (topic === 'all' || String(q.chuong) === topic) &&
          (filter === 'all' ||
            (filter === 'critical' && q.l === 1) ||
            (filter === 'saved' && saved.includes(q.n)) ||
            (filter === 'wrong' && answers[q.n] !== undefined && answers[q.n] !== q.c)),
      ),
    [pool, topic, filter, saved, answers],
  );
  const current = list[Math.min(index, Math.max(0, list.length - 1))];
  const active = exam[examIndex];
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const result = finished && frozen ? scoreV16(exam, examAnswers, frozen) : null;
  function begin(k: number) {
    try {
      const questions = k >= 0 ? sets[k] : compose(pool, spec.n, Math.random, 1)[0];
      if (!questions?.length) throw Error('Ngân hàng chưa đủ câu hợp lệ và câu điểm liệt.');
      const t = Date.now();
      completed.current = false;
      setSetId(k);
      setFrozen(spec);
      setExam(questions);
      setExamAnswers({});
      setExamIndex(0);
      setNow(t);
      setDeadline(t + spec.minutes * 60000);
      setFinished(false);
      setShowAll(false);
      setGuide(null);
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Không tạo được đề.');
    }
  }
  function openQuestion(n: number) {
    const i = pool.findIndex((q) => q.n === n);
    if (i < 0) {
      setMessage('Câu này không nằm trong ngân hàng của hạng đang học.');
      return;
    }
    setTopic('all');
    setFilter('all');
    setIndex(i);
    setMode('study');
  }
  function readText(text: string) {
    if (!('speechSynthesis' in window)) {
      setVoiceMessage('Trình duyệt không hỗ trợ giọng đọc.');
      return;
    }
    const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'));
    if (!voice) {
      setVoiceMessage(
        'Chưa có giọng đọc tiếng Việt. Hãy cài giọng đọc tiếng Việt trong cài đặt trợ năng của thiết bị.',
      );
      return;
    }
    setVoiceMessage('');
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    speechSynthesis.speak(u);
  }
  const readRef = useRef(readText);
  useEffect(() => {
    readRef.current = readText;
  });
  useEffect(() => {
    if (mode === 'study' && readQuestions && current) {
      readRef.current(
        current.q + '. ' + current.a.map((a, i) => 'Đáp án ' + (i + 1) + ': ' + a).join('. '),
      );
    }
    return () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    };
  }, [current, mode, readQuestions]);
  function toggle(q: Question) {
    setSaved((s) => (s.includes(q.n) ? s.filter((n) => n !== q.n) : [...s, q.n]));
  }

  const answered = pool.filter((q) => answers[q.n] !== undefined).length;
  const correct = pool.filter((q) => answers[q.n] === q.c).length;
  const percent = pool.length ? Math.round((answered / pool.length) * 100) : 0;
  const nav = [
    { id: 'home', label: 'Trang chủ', icon: LayoutGrid },
    { id: 'study', label: 'Lý thuyết', icon: BookOpen },
    { id: 'exam', label: 'Thi thử', icon: ClipboardList },
    { id: 'practical', label: 'Thực hành', icon: Route },
    { id: 'licenses', label: 'Hạng GPLX', icon: IdCard },
    { id: 'subjects', label: 'Hướng dẫn môn học', icon: LibraryBig },
    { id: 'tips', label: 'Mẹo học', icon: Lightbulb },
    { id: 'history', label: 'Tiến độ', icon: ChartNoAxesColumnIncreasing },
  ] as const;
  const primary = 'bg-teal-700 hover:bg-teal-800';
  const uploadControl = (label: string) => (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-teal-600',
        running && 'pointer-events-none opacity-50',
      )}
    >
      <FileUp className="h-4 w-4" />
      {label}
      <input
        className="sr-only"
        type="file"
        accept=".json,application/json"
        onChange={upload}
        disabled={running || loading}
      />
    </label>
  );
  function startStudy(t = 'all', f = 'all') {
    setTopic(t);
    setFilter(f);
    setIndex(0);
    setMode('study');
  }
  function progress(value: number) {
    return (
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Tiến độ"
      >
        <div
          className="h-full rounded-full bg-teal-600 transition-all"
          style={{ width: value + '%' }}
        />
      </div>
    );
  }
  function question(
    q: Question,
    choice: number | undefined,
    choose: (i: number) => void,
    reveal: boolean,
    examMode = false,
  ) {
    return (
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-md bg-slate-100 px-2.5 py-1.5 text-slate-600">
              Câu {examMode ? examIndex + 1 : q.n}
            </span>
            <span className="text-slate-500">{TOPICS[q.chuong]}</span>
            {!examMode && q.l === 1 && (
              <span className="rounded-md bg-red-50 px-2.5 py-1.5 text-red-700">Điểm liệt</span>
            )}
          </div>
          {
            <button
              type="button"
              aria-label={saved.includes(q.n) ? 'Bỏ lưu câu' : 'Lưu câu'}
              aria-pressed={saved.includes(q.n)}
              onClick={() => toggle(q)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500 hover:bg-slate-50',
                saved.includes(q.n) && 'border-amber-200 bg-amber-50 text-amber-700',
              )}
            >
              <Bookmark className={cn('h-4 w-4', saved.includes(q.n) && 'fill-current')} />
              <span className="hidden sm:inline">{saved.includes(q.n) ? 'Đã lưu' : 'Lưu câu'}</span>
            </button>
          }
        </div>
        <h2 className="text-lg font-semibold leading-relaxed text-slate-900 sm:text-xl">{q.q}</h2>
        {q.img && (
          <div className="flex justify-center rounded-lg border border-slate-100 bg-slate-50 p-3">
            <img
              className="max-h-80 max-w-full object-contain"
              src={q.img}
              alt={'Hình minh họa câu ' + q.n}
            />
          </div>
        )}
        <div className="grid gap-3">
          {q.a.map((answer, i) => {
            const right = reveal && i === q.c,
              wrong = reveal && choice === i && i !== q.c,
              selected = !reveal && choice === i;
            return (
              <button
                key={i}
                type="button"
                disabled={reveal}
                aria-pressed={choice === i}
                onClick={() => choose(i)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left text-sm leading-relaxed text-slate-700 transition sm:p-4 sm:text-base',
                  !reveal && 'hover:border-teal-500 hover:bg-teal-50/50',
                  selected && 'border-teal-600 bg-teal-50',
                  right && 'border-emerald-400 bg-emerald-50 text-emerald-900',
                  wrong && 'border-red-300 bg-red-50 text-red-900',
                )}
              >
                <span
                  className={cn(
                    'grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white font-semibold text-slate-600',
                    selected && 'border-teal-600 bg-teal-600 text-white',
                    right && 'border-emerald-600 bg-emerald-600 text-white',
                    wrong && 'border-red-500 bg-red-500 text-white',
                  )}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="flex-1">{answer}</span>
                {right ? (
                  <Check className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : wrong ? (
                  <X className="h-5 w-5 shrink-0 text-red-600" />
                ) : (
                  <span
                    className={cn(
                      'h-4 w-4 shrink-0 rounded-full border border-slate-300',
                      selected && 'border-[5px] border-teal-600',
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
        {reveal && (
          <div
            className={cn(
              'rounded-lg border p-4 text-sm leading-relaxed',
              choice === q.c
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-950',
            )}
          >
            <p className="flex items-center gap-2 font-semibold">
              {choice === q.c ? (
                <CircleCheck className="h-4 w-4" />
              ) : (
                <CircleAlert className="h-4 w-4" />
              )}
              {choice === q.c ? 'Chính xác!' : 'Đáp án đúng: ' + String.fromCharCode(65 + q.c)}
            </p>
            {q.e && <p className="mt-2">{q.e}</p>}
          </div>
        )}
      </div>
    );
  }
  function questionGrid(
    questions: Question[],
    position: number,
    select: (i: number) => void,
    values: Record<number, number>,
    examMode = false,
  ) {
    const safe = Math.min(position, Math.max(0, questions.length - 1)),
      start = examMode ? 0 : Math.floor(safe / 48) * 48,
      subset = examMode ? questions : questions.slice(start, start + 48);
    return (
      <>
        <div className="grid grid-cols-6 gap-2">
          {subset.map((q, i) => {
            const ix = start + i,
              has = values[q.n] !== undefined;
            return (
              <button
                type="button"
                key={q.n}
                aria-label={'Câu ' + (examMode ? ix + 1 : q.n)}
                aria-current={ix === safe ? 'step' : undefined}
                onClick={() => select(ix)}
                className={cn(
                  'aspect-square min-h-8 rounded-md border text-xs font-medium tabular-nums',
                  ix === safe
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : has
                      ? examMode || values[q.n] === q.c
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-red-200 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-teal-500',
                )}
              >
                {examMode ? ix + 1 : q.n}
              </button>
            );
          })}
        </div>
        {!examMode && questions.length > 48 && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <button
              disabled={start === 0}
              className="rounded p-2 disabled:opacity-30"
              onClick={() => select(Math.max(0, start - 48))}
              aria-label="Nhóm câu trước"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span>
              {start + 1}–{Math.min(start + 48, questions.length)} / {questions.length}
            </span>
            <button
              disabled={start + 48 >= questions.length}
              className="rounded p-2 disabled:opacity-30"
              onClick={() => select(start + 48)}
              aria-label="Nhóm câu sau"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </>
    );
  }
  const statCards = [
    {
      label: 'Câu đã học',
      value: answered,
      sub: bank.length ? 'trên ' + bank.length + ' câu' : 'Chưa có dữ liệu',
      icon: BookOpen,
    },
    {
      label: 'Trả lời đúng',
      value: correct,
      sub: answered ? Math.round((correct / answered) * 100) + '% chính xác' : 'Chưa làm câu nào',
      icon: Target,
    },
    { label: 'Câu đã lưu', value: saved.length, sub: 'Ôn lại khi cần', icon: Bookmark },
    {
      label: 'Đề thi đạt',
      value: history.filter((h) => h.pass).length,
      sub: history.length + ' lượt thi thử',
      icon: Trophy,
    },
  ];
  const stats = (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {statCards.map((s) => (
        <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-slate-500 sm:text-sm">{s.label}</span>
            <s.icon className="h-4 w-4 shrink-0 text-teal-700" />
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {s.value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{s.sub}</p>
        </div>
      ))}
    </div>
  );
  function navigateClient(next: Mode) {
    if (running && next !== 'exam') return;
    setMode(next);
    setMobileMenu(false);
    setMoreMenu(false);
  }
  return (
    <div
      className={cn('practice-shell public-learning', mode === 'home' && 'public-learning-home')}
    >
      <header className="site-header">
        <div className="site-header-inner">
          <button
            type="button"
            className="site-brand"
            disabled={running}
            onClick={() => navigateClient('home')}
            aria-label="DTLX360 - Trang chủ"
          >
            <span className="site-brand-mark site-brand-logo">
              <img src={appConfig.logoUrl} alt="" width={48} height={48} />
            </span>
            <span>
              <strong>
                DTLX<span>360</span>
              </strong>
              <small>HỌC LÁI XE TRỰC TUYẾN</small>
            </span>
          </button>
          <nav className="site-nav" aria-label="Điều hướng chính">
            {nav
              .filter((n) => ['home', 'study', 'exam', 'practical', 'licenses'].includes(n.id))
              .map((n) => (
                <button
                  key={n.id}
                  disabled={running && n.id !== 'exam'}
                  aria-current={mode === n.id ? 'page' : undefined}
                  onClick={() => navigateClient(n.id)}
                >
                  {n.label}
                </button>
              ))}
            <div className="site-more">
              <button
                type="button"
                disabled={running}
                aria-expanded={moreMenu}
                onClick={() => setMoreMenu((v) => !v)}
                className={cn(['subjects', 'tips', 'history'].includes(mode) && 'is-selected')}
              >
                Tài liệu <ChevronDown size={15} />
              </button>
              {moreMenu && (
                <div className="site-more-menu">
                  {nav
                    .filter((n) => ['subjects', 'tips', 'history'].includes(n.id))
                    .map((n) => (
                      <button key={n.id} onClick={() => navigateClient(n.id)}>
                        <n.icon size={18} />
                        {n.label}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </nav>
          <div className="site-account">
            <span className="site-account-name">{!guest && profile.name}</span>
            <button
              type="button"
              className="site-login"
              disabled={running}
              onClick={() => {
                setMobileMenu(false);
                setMoreMenu(false);
                if (guest) setLoginOpen(true);
                else setLogoutOpen(true);
              }}
            >
              {guest ? <LogIn size={17} /> : <LogOut size={17} />}
              <span>{guest ? 'Đăng nhập' : 'Đăng xuất'}</span>
            </button>
            <button
              type="button"
              className="site-menu-toggle"
              aria-label={mobileMenu ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={mobileMenu}
              onClick={() => setMobileMenu((v) => !v)}
            >
              {mobileMenu ? <X size={23} /> : <Menu size={23} />}
            </button>
          </div>
        </div>
        {mobileMenu && (
          <nav className="site-mobile-menu" aria-label="Điều hướng trên điện thoại">
            {nav.map((n) => (
              <button
                key={n.id}
                disabled={running && n.id !== 'exam'}
                aria-current={mode === n.id ? 'page' : undefined}
                onClick={() => navigateClient(n.id)}
              >
                <n.icon size={19} />
                {n.label}
                <ChevronRight size={16} />
              </button>
            ))}
          </nav>
        )}
      </header>
      <main
        className={cn(
          'site-main',
          mode === 'home' ? 'site-main-home' : 'site-main-content space-y-5',
        )}
      >
        {message && (
          <div
            role="status"
            className="site-message rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700"
          >
            {message}
          </div>
        )}
        {mode === 'home' && (
          <LearningHome
            bank={pool}
            loading={loading}
            answers={answers}
            saved={saved.length}
            answered={answered}
            correct={correct}
            passed={history.filter((h) => h.pass).length}
            attempts={history.length}
            percent={percent}
            kind={kind}
            onKindChange={(k) => {
              if (k !== kind) changeKind(k);
            }}
            onStudy={startStudy}
            onContinue={() => {
              if (answered) navigateClient('study');
              else startStudy();
            }}
            onExam={() => navigateClient('exam')}
            onHistory={() => navigateClient('history')}
            onPractical={() => navigateClient('practical')}
            onSubjects={() => navigateClient('subjects')}
            onTips={() => navigateClient('tips')}
            onLicenses={() => navigateClient('licenses')}
            uploadControl={uploadControl('Nạp ngân hàng')}
          />
        )}
        {(['practical', 'subjects', 'tips', 'licenses'] as string[]).includes(mode) && (
          <ReferencePages
            key={mode}
            mode={mode as ReferenceMode}
            kind={kind}
            onChange={changeKind}
            onStudy={startStudy}
            onQuestion={openQuestion}
            onExam={() => setMode('exam')}
            onPractical={() => setMode('practical')}
          />
        )}
        {mode === 'study' && (
          <>
            <button
              onClick={() => setMode('home')}
              className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-teal-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Tổng quan
            </button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Ôn lý thuyết · Hạng {kind}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Chọn câu trả lời để xem đáp án và giải thích.
              </p>
            </div>
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_290px]">
              <div className={cn(panel, 'space-y-5')}>
                <div className="grid gap-3 border-b border-slate-100 pb-5 sm:grid-cols-3">
                  <label className="text-xs font-semibold text-slate-600">
                    Hạng xe
                    <select
                      className="mt-2 h-11 w-full rounded-lg border bg-white px-3 text-sm"
                      value={kind}
                      onChange={(e) => changeKind(e.target.value as License)}
                    >
                      {LICENSES.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Chủ đề
                    <select
                      className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"
                      value={topic}
                      onChange={(e) => {
                        setTopic(e.target.value);
                        setIndex(0);
                      }}
                    >
                      <option value="all">Tất cả chủ đề</option>
                      {Object.entries(TOPICS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">
                    Ôn tập
                    <select
                      className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"
                      value={filter}
                      onChange={(e) => {
                        setFilter(e.target.value);
                        setIndex(0);
                      }}
                    >
                      <option value="all">Tất cả câu hỏi</option>
                      <option value="critical">Câu điểm liệt</option>
                      <option value="saved">Câu đã lưu</option>
                      <option value="wrong">Câu làm sai</option>
                    </select>
                  </label>
                </div>
                {current ? (
                  <>
                    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={readQuestions}
                          onChange={(e) => setReadQuestions(e.target.checked)}
                        />
                        Tự đọc câu hỏi
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={readExplanation}
                          onChange={(e) => setReadExplanation(e.target.checked)}
                        />
                        Đọc giải thích
                      </label>
                      <button
                        className="flex items-center gap-1 text-teal-700"
                        onClick={() => readText(current.q + '. ' + current.a.join('. '))}
                      >
                        <Volume2 size={16} />
                        Đọc lại
                      </button>
                      <button
                        aria-label="Dừng đọc"
                        onClick={() => {
                          if ('speechSynthesis' in window) speechSynthesis.cancel();
                        }}
                      >
                        <VolumeX size={16} />
                      </button>
                      {voiceMessage && (
                        <p role="status" className="basis-full text-amber-800">
                          {voiceMessage}
                        </p>
                      )}
                    </div>
                    {question(
                      current,
                      answers[current.n],
                      (i) => {
                        setAnswers((a) => ({ ...a, [current.n]: i }));
                        if (readExplanation)
                          readText((i === current.c ? 'Chính xác. ' : 'Chưa đúng. ') + current.e);
                      },
                      answers[current.n] !== undefined,
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5">
                      <Button
                        variant="outline"
                        disabled={index === 0}
                        onClick={() =>
                          setIndex((i) => Math.max(0, Math.min(i, list.length - 1) - 1))
                        }
                      >
                        <ArrowLeft className="h-4 w-4" />
                        Trước
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={answers[current.n] === undefined}
                        onClick={() =>
                          setAnswers((a) => {
                            const copy = { ...a };
                            delete copy[current.n];
                            return copy;
                          })
                        }
                      >
                        <RotateCcw className="h-4 w-4" />
                        Làm lại
                      </Button>
                      <Button
                        className={primary}
                        disabled={index >= list.length - 1}
                        onClick={() => setIndex((i) => i + 1)}
                      >
                        Câu sau
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="py-5 text-center">
                    <EmptyState
                      title={
                        loading
                          ? 'Đang tải câu hỏi'
                          : bank.length
                            ? 'Không có câu phù hợp'
                            : 'Chưa có ngân hàng câu hỏi'
                      }
                    />
                    {!bank.length && !loading ? (
                      uploadControl('Nạp ngân hàng')
                    ) : bank.length ? (
                      <Button variant="outline" onClick={() => startStudy()}>
                        Xem tất cả câu hỏi
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
              <aside className={cn(panel, 'space-y-4 xl:sticky xl:top-24')}>
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">Danh sách câu hỏi</h2>
                  <span className="text-xs text-slate-500">{list.length} câu</span>
                </div>
                {progress(
                  list.length
                    ? Math.round(
                        (list.filter((q) => answers[q.n] !== undefined).length / list.length) * 100,
                      )
                    : 0,
                )}
                {list.length ? (
                  questionGrid(list, index, setIndex, answers)
                ) : (
                  <p className="text-sm text-slate-500">Chưa có câu hỏi.</p>
                )}
                <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <i className="h-3 w-3 rounded bg-teal-700" />
                    Đang học
                  </span>
                  <span className="flex items-center gap-1">
                    <i className="h-3 w-3 rounded border border-emerald-200 bg-emerald-50" />
                    Đúng
                  </span>
                  <span className="flex items-center gap-1">
                    <i className="h-3 w-3 rounded border border-red-200 bg-red-50" />
                    Sai
                  </span>
                </div>
              </aside>
            </div>
          </>
        )}
        {mode === 'exam' && (
          <>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Thi thử sát hạch
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Luyện đề với giới hạn thời gian và xem kết quả sau khi nộp bài.
              </p>
            </div>
            {!running ? (
              <>
                {guide !== null ? (
                  <section className={cn(panel, 'space-y-4')}>
                    <button
                      onClick={() => setGuide(null)}
                      className="flex items-center gap-2 text-sm text-teal-800"
                    >
                      <ArrowLeft size={16} />
                      Danh sách đề
                    </button>
                    <h2 className="text-2xl font-bold">
                      {guide < 0 ? 'Đề ngẫu nhiên' : 'Đề số ' + (guide + 1)} · Hạng {kind}
                    </h2>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        ['Số câu', spec.n],
                        ['Điểm đạt', spec.pass + '/' + spec.n],
                        ['Thời gian', spec.minutes + ' phút'],
                        ['Điểm liệt', 1],
                      ].map(([l, v]) => (
                        <div key={l} className="rounded-lg bg-slate-50 p-4">
                          <p className="text-xs text-slate-500">{l}</p>
                          <strong className="mt-2 block text-xl">{v}</strong>
                        </div>
                      ))}
                    </div>
                    <p className="rounded-lg bg-amber-50 p-3 text-sm">
                      Sai hoặc bỏ trống câu điểm liệt sẽ không đạt dù đủ điểm.
                    </p>
                    <ul className="list-disc space-y-2 pl-5 text-sm">
                      <li>Không hiển thị đáp án trong lúc làm bài.</li>
                      <li>Chấm điểm khi nộp bài hoặc hết giờ.</li>
                      <li>Có thể lưu câu để ôn lại.</li>
                    </ul>
                    <Button className={primary} onClick={() => begin(guide)}>
                      Bắt đầu làm bài <ArrowRight size={16} />
                    </Button>
                  </section>
                ) : (
                  <>
                    <section className={cn(panel, 'space-y-4')}>
                      <div className="flex flex-wrap items-end gap-4">
                        <label className="text-sm font-semibold">
                          Hạng GPLX
                          <select
                            className="mt-2 block h-11 w-36 rounded-lg border bg-white px-3"
                            value={kind}
                            onChange={(e) => changeKind(e.target.value as License)}
                          >
                            {LICENSES.map((k) => (
                              <option key={k}>{k}</option>
                            ))}
                          </select>
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {(['cur', 'nw'] as const).map((r) => (
                            <Button
                              key={r}
                              variant={rule === r ? 'default' : 'outline'}
                              onClick={() => changeRule(r)}
                            >
                              {r === 'cur' ? 'Đề hiện hành' : 'Từ 01/03/2027'}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <p className="text-sm text-slate-600">
                        {sets.length} đề cố định · {spec.n} câu · {spec.minutes} phút · điểm đạt{' '}
                        {spec.pass}/{spec.n}
                      </p>
                      {spec.estimated && (
                        <p className="text-xs text-amber-800">
                          Điểm đạt chưa xác minh trong v16j, tạm tính 90%.
                        </p>
                      )}
                      {spec.scaled && bank.length > 0 && (
                        <p className="text-xs text-amber-800">Đề rút gọn theo số câu hiện có.</p>
                      )}
                      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-4 text-center text-sm">
                        <div>
                          <b className="block text-xl text-emerald-700">{passedSets.length}</b>Đạt
                        </div>
                        <div>
                          <b className="block text-xl text-red-700">
                            {doneSets.length - passedSets.length}
                          </b>
                          Chưa đạt
                        </div>
                        <div>
                          <b className="block text-xl">{sets.length - doneSets.length}</b>Chưa làm
                        </div>
                      </div>
                      {progress(
                        sets.length ? Math.round((doneSets.length / sets.length) * 100) : 0,
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={!sets.length}
                          className={primary}
                          onClick={() => setGuide(nextSet)}
                        >
                          Làm đề số {nextSet + 1}
                        </Button>
                        <Button
                          variant="outline"
                          disabled={!sets.length}
                          onClick={() => setGuide(-1)}
                        >
                          Đề ngẫu nhiên
                        </Button>
                        <Button variant="outline" onClick={() => startStudy('all', 'wrong')}>
                          Ôn câu sai
                        </Button>
                        <Button variant="outline" onClick={() => startStudy('all', 'saved')}>
                          Câu đã lưu
                        </Button>
                        {!bank.length && !loading && uploadControl('Nạp ngân hàng')}
                      </div>
                    </section>
                    <section className={panel}>
                      <h2 className="mb-4 font-semibold">Danh sách đề thi ({sets.length} đề)</h2>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                        {sets.map((_, k) => {
                          const r = fixedResults[resultKey(k)];
                          return (
                            <button
                              key={k}
                              onClick={() => setGuide(k)}
                              className="rounded-lg border p-4 text-left hover:border-teal-500"
                            >
                              <b>Đề số {k + 1}</b>
                              <p className="my-2 text-xl font-bold tabular-nums">
                                {r ? r.correct : '—'}/{spec.n}
                              </p>
                              <p
                                className={
                                  'text-xs ' +
                                  (r
                                    ? r.pass
                                      ? 'text-emerald-700'
                                      : 'text-red-700'
                                    : 'text-slate-500')
                                }
                              >
                                {r ? (r.pass ? 'Đạt' : 'Chưa đạt') : 'Chưa làm'}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  </>
                )}
                {guide === null && result && (
                  <div className={panel}>
                    <div className="flex flex-wrap items-center gap-4">
                      <span
                        className={cn(
                          'grid h-14 w-14 place-items-center rounded-full',
                          result.pass
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-red-100 text-red-700',
                        )}
                      >
                        <Trophy className="h-7 w-7" />
                      </span>
                      <div>
                        <h2
                          className={cn(
                            'text-xl font-bold',
                            result.pass ? 'text-emerald-700' : 'text-red-700',
                          )}
                        >
                          {result.pass ? 'Đạt yêu cầu' : 'Chưa đạt'} · {result.correct}/
                          {result.total}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                          {result.criticalFailed
                            ? 'Sai hoặc bỏ trống câu điểm liệt.'
                            : 'Không sai câu điểm liệt.'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => setShowAll((v) => !v)}>
                        {showAll ? 'Chỉ câu sai' : 'Xem tất cả câu'}
                      </Button>
                      <Button className={primary} onClick={() => setGuide(setId)}>
                        Làm lại đề
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setFinished(false);
                          setExam([]);
                        }}
                      >
                        Về danh sách đề
                      </Button>
                    </div>
                    <div className="mt-6 space-y-6">
                      {exam
                        .filter((q) => showAll || examAnswers[q.n] !== q.c)
                        .map((q) => (
                          <div className="border-t border-slate-100 pt-5" key={q.n}>
                            {question(q, examAnswers[q.n], () => {}, true)}
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_290px]">
                <div className={cn(panel, 'space-y-5')}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        {setId < 0 ? 'Đề ngẫu nhiên' : 'Đề số ' + (setId + 1)} · Hạng {kind}
                      </p>
                      <p className="font-semibold">
                        Câu {examIndex + 1} / {exam.length}
                      </p>
                    </div>
                    <div
                      className={cn(
                        'flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 font-semibold tabular-nums',
                        seconds <= 60 ? 'text-red-700' : 'text-slate-800',
                      )}
                    >
                      <Clock3 className="h-5 w-5" />
                      {String(Math.floor(seconds / 60)).padStart(2, '0')}:
                      {String(seconds % 60).padStart(2, '0')}
                    </div>
                  </div>
                  {active &&
                    question(
                      active,
                      examAnswers[active.n],
                      (i) => setExamAnswers((a) => ({ ...a, [active.n]: i })),
                      false,
                      true,
                    )}
                  <div className="flex justify-between gap-2 border-t border-slate-100 pt-5">
                    <Button
                      variant="outline"
                      disabled={examIndex === 0}
                      onClick={() => setExamIndex((i) => i - 1)}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Câu trước
                    </Button>
                    <Button
                      className={primary}
                      disabled={examIndex === exam.length - 1}
                      onClick={() => setExamIndex((i) => i + 1)}
                    >
                      Câu sau
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <aside className={cn(panel, 'space-y-4 xl:sticky xl:top-24')}>
                  <h2 className="font-semibold">Phiếu trả lời</h2>
                  <p className="text-sm text-slate-500">
                    Đã làm {Object.keys(examAnswers).length}/{exam.length} câu
                  </p>
                  {progress(Math.round((Object.keys(examAnswers).length / exam.length) * 100))}
                  {questionGrid(exam, examIndex, setExamIndex, examAnswers, true)}
                  <Button className={cn('w-full', primary)} onClick={() => setConfirm('submit')}>
                    Nộp bài thi
                  </Button>
                  <Button className="w-full" variant="outline" onClick={() => setConfirm('quit')}>
                    Thoát bài thi
                  </Button>
                </aside>
              </div>
            )}
          </>
        )}
        {mode === 'history' && (
          <>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Tiến độ học tập
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Theo dõi kết quả ôn tập và các lượt thi thử trên trình duyệt này.
              </p>
            </div>
            {stats}
            <section className={panel}>
              <h2 className="font-semibold">Tiến độ theo chủ đề</h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {Object.entries(TOPICS).map(([k, label]) => {
                  const qs = bank.filter((q) => q.chuong === Number(k)),
                    done = qs.filter((q) => answers[q.n] !== undefined).length;
                  return (
                    <div key={k}>
                      <div className="mb-2 flex justify-between gap-3 text-sm">
                        <span>{label}</span>
                        <span className="shrink-0 text-slate-500">
                          {done}/{qs.length}
                        </span>
                      </div>
                      {progress(qs.length ? Math.round((done / qs.length) * 100) : 0)}
                    </div>
                  );
                })}
              </div>
            </section>
            <section className={panel}>
              <h2 className="mb-3 font-semibold">Lịch sử thi thử</h2>
              {history.length ? (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-4 text-sm"
                  >
                    <div>
                      <p className="font-medium">
                        Hạng {h.kind} ·{' '}
                        {h.set === undefined || h.set < 0
                          ? 'Đề ngẫu nhiên'
                          : 'Đề số ' + (h.set + 1)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(h.at).toLocaleString('vi-VN')}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'rounded-md px-3 py-1.5 text-sm font-semibold',
                        h.pass ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800',
                      )}
                    >
                      {h.correct}/{h.total} · {h.pass ? 'Đạt' : 'Chưa đạt'}
                    </span>
                  </div>
                ))
              ) : (
                <>
                  <EmptyState title="Chưa có lượt thi thử" />
                  <div className="text-center">
                    <Button className={primary} onClick={() => setMode('exam')}>
                      Thi thử ngay
                    </Button>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="site-footer-brand">
            <div className="site-footer-wordmark">
              <img src={appConfig.logoUrl} alt="" width={52} height={52} />
              <strong>DTLX360</strong>
            </div>
            <p>Ôn tập lý thuyết, thi thử và thực hành lái xe.</p>
            <small>Tiến độ bộ 600 câu được lưu trên trình duyệt này.</small>
          </div>
          <div className="site-footer-links">
            <strong>Học tập</strong>
            {nav
              .filter((n) => ['study', 'exam', 'practical', 'history'].includes(n.id))
              .map((n) => (
                <button
                  key={n.id}
                  disabled={running && n.id !== 'exam'}
                  onClick={() => navigateClient(n.id)}
                >
                  {n.label}
                </button>
              ))}
          </div>
          <div className="site-footer-links">
            <strong>Tài liệu</strong>
            {nav
              .filter((n) => ['licenses', 'subjects', 'tips'].includes(n.id))
              .map((n) => (
                <button key={n.id} disabled={running} onClick={() => navigateClient(n.id)}>
                  {n.label}
                </button>
              ))}
            {!running && <Link to="/login">Đăng nhập hệ thống</Link>}
          </div>
          <div className="site-footer-links">
            <strong>Hỗ trợ dữ liệu</strong>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-1.5">
                <Settings2 size={16} />
                Ngân hàng câu hỏi
              </summary>
              <div className="mt-2 space-y-2 rounded-lg border border-white/20 p-3">
                <p>
                  {bank.length} câu · {bank.filter((q) => q.l === 1).length} điểm liệt
                </p>
                {uploadControl('Nạp JSON')}
              </div>
            </details>
            {!running && !guest && (
              <button onClick={() => setLogoutOpen(true)}>Đổi học viên</button>
            )}
          </div>
        </div>
        <div className="site-footer-bottom">DTLX360 · Nền tảng học lái xe</div>
      </footer>
      <LearnerLogin
        open={loginOpen && !running}
        onOpenChange={setLoginOpen}
        defaultKind={kind}
        onEnter={(p) => {
          setLoginOpen(false);
          onEnter(p);
        }}
      />
      <ConfirmDialog
        open={logoutOpen && !running}
        onOpenChange={setLogoutOpen}
        title="Về chế độ khách?"
        description="Tiến độ của hồ sơ học viên vẫn được giữ trên trình duyệt này. Bạn sẽ tiếp tục với tiến độ riêng của khách."
        onConfirm={() => {
          setLogoutOpen(false);
          onLogout();
        }}
      />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm === 'quit' ? 'Thoát đề thi?' : 'Nộp bài?'}
        description={
          confirm === 'quit'
            ? 'Bài thi đang làm sẽ bị huỷ.'
            : 'Đã trả lời ' + Object.keys(examAnswers).length + '/' + exam.length + ' câu.'
        }
        onConfirm={() => {
          if (confirm === 'quit') {
            setExam([]);
            setExamAnswers({});
            setConfirm(null);
          } else complete();
        }}
      />
    </div>
  );
}
