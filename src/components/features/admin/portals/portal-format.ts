import { EXAM_PART_LABELS } from './student/exam-labels';

export const SHIFT_LABELS: Record<string, string> = {
  SANG: 'Ca sáng',
  CHIEU: 'Ca chiều',
};

export function fmtExamParts(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .split(',')
    .map((p) => {
      const k = p.trim().toUpperCase();
      return EXAM_PART_LABELS[k] ?? p.trim();
    })
    .join(', ');
}

export const fmtPct = (v?: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);

export const fmtPctRaw = (v?: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);

export function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

/** HDSD §19.1 — chỉ số tổng hợp; không CCCD/hồ sơ cá nhân/giao dịch
 * chi tiết trừ khi giữ quyền mở rộng tương ứng. */