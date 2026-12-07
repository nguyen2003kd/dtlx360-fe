// Canonical 9-step workflow labels theo HDSD tr.31 — single source for
// every FE surface (admin pages, portal, demo). Index 0 = bước 1.
// BE mapping: internal/modules/student/workflow.go StepIntake..StepPassed.
export const WORKFLOW_STEP_LABELS = [
  'Tiếp nhận hồ sơ',
  'Báo cáo 1 – chờ khai giảng',
  'Học lý thuyết trực tuyến',
  'Học cabin và DAT',
  'Xét tốt nghiệp',
  'Đăng ký sát hạch',
  'Chờ sát hạch',
  'Thi lại',
  'Đạt – chờ cấp GPLX',
] as const;

export function workflowStepLabel(step?: number | null): string {
  if (!step || step < 1 || step > WORKFLOW_STEP_LABELS.length) return '—';
  return `${step} · ${WORKFLOW_STEP_LABELS[step - 1]}`;
}
