import { WORKFLOW_STEP_LABELS } from '@/lib/workflow-steps';

export const panel = 'rounded-lg border bg-card p-4 sm:p-5';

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

export const STEP_LABELS: Record<number, string> = Object.fromEntries(
  WORKFLOW_STEP_LABELS.map((l, i) => [i + 1, l]),
);
