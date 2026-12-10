

export const panel = 'rounded-lg border bg-card p-4 sm:p-5';

export type SessionType = 'GRADUATION' | 'OFFICIAL_EXAM';

export const SESSION_STATUS: Record<string, string> = {
  PLANNED: 'Dự kiến',
  OPEN: 'Đang mở',
  CONFIRMED: 'Đã chốt',
  CANCELLED: 'Đã huỷ',
};

export const SESSION_TONE: Record<string, 'good' | 'warn' | 'bad' | 'muted'> = {
  PLANNED: 'muted',
  OPEN: 'good',
  CONFIRMED: 'warn',
  CANCELLED: 'muted',
};

export const RESULT_LABELS: Record<string, string> = {
  PASS: 'Đạt',
  FAIL: 'Không đạt',
  ABSENT: 'Vắng thi',
};

export const RESULT_TONE: Record<string, 'good' | 'bad' | 'warn' | 'muted'> = {
  PASS: 'good',
  FAIL: 'bad',
  ABSENT: 'warn',
};

export const PART_RESULT_LABELS: Record<string, string> = {
  PASS: 'Đạt',
  FAIL: 'Trượt',
  ABSENT: 'Vắng',
  NOT_TAKEN: 'Chưa thi',
};

const PART_LABELS: Record<string, string> = {
  LT: 'Lý thuyết',
  SH: 'Sa hình',
  DT: 'Đường trường',
  MP: 'Mô phỏng',
};

export const ELIGIBILITY_LABELS: Record<string, string> = {
  ELIGIBLE: 'Đủ điều kiện',
  INELIGIBLE: 'Chưa đủ điều kiện',
  UNDETERMINED: 'Chưa xác định',
};

export const ELIGIBILITY_TONE: Record<string, 'good' | 'bad' | 'warn' | 'muted'> = {
  ELIGIBLE: 'good',
  INELIGIBLE: 'bad',
  UNDETERMINED: 'warn',
};

export function partLabel(code: string): string {
  return PART_LABELS[code] ?? code;
}

export function parseParts(csv?: string): string[] {
  return (csv ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}
