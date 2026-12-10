

export const INSPECTION_STEPS: readonly { value: number; label: string }[] = [
  { value: 0, label: 'Còn hạn' },
  { value: 1, label: 'Chờ chủ xe nộp giấy tờ' },
  { value: 2, label: 'Đã nộp đủ – chờ đăng ký Sở' },
  { value: 3, label: 'Đã đăng ký Sở – chờ cấp' },
  { value: 4, label: 'Đã cấp giấy phép' },
];

export const stepLabel = (s?: number) =>
  INSPECTION_STEPS.find((x) => x.value === s)?.label ?? `${s ?? 0}/5`;
