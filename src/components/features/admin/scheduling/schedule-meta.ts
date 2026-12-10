import type { Enrollment, CourseProgramSnapshot } from '@/api/models';

export const panel = 'rounded-lg border bg-card p-4 sm:p-5';

export function localDateTime(value?: string | null) {
  if (!value) return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function scheduleDateRange(from?: string, to?: string) {
  return {
    ...(from ? { from: new Date(from + 'T00:00:00').toISOString() } : {}),
    ...(to ? { to: new Date(to + 'T23:59:59.999').toISOString() } : {}),
  };
}

// Do not infer completion from a schedule. Require the course's saved
// programme and recorded progress; backend still validates conflicts.

export function canAddParticipant(e: Enrollment, snapshot: CourseProgramSnapshot | undefined, type: 'CABIN' | 'DAT') {
  if (!e.id || !snapshot || (e.workflow_step !== 3 && e.workflow_step !== 4)) return false;
  const progress = e.progress ?? {};
  const value = (domain: string, key: string) => {
    const record = progress[domain];
    if (!record || typeof record !== 'object') return 0;
    const v = (record as Record<string, unknown>)[key];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
  };
  const theory = snapshot.theory_hours;
  if (typeof theory !== 'number' || !Number.isFinite(theory) || theory < 0 ||
      value('theory', 'hours') < theory) return false;
  const required = snapshot[type === 'CABIN' ? 'cabin_hours' : 'dat_km'];
  return typeof required === 'number' && Number.isFinite(required) && required > 0 &&
    value(type === 'CABIN' ? 'cabin' : 'dat', type === 'CABIN' ? 'hours' : 'km') < required;
}

export const PARTICIPANT_LABELS: Record<string, string> = {
  REGISTERED: 'Đã xếp lịch',
  ATTENDED: 'Đã tham gia',
  ABSENT: 'Vắng',
  CANCELLED: 'Đã huỷ',
};

export const PARTICIPANT_TONES: Record<string, 'good' | 'warn' | 'bad' | 'muted'> = {
  REGISTERED: 'warn',
  ATTENDED: 'good',
  ABSENT: 'bad',
  CANCELLED: 'muted',
};

export type Filters = {
  course_id?: string;
  instructor_id?: string;
  vehicle_id?: string;
  from?: string;
  to?: string;
};

// ---------- Plan generator (preview → confirm) ----------
