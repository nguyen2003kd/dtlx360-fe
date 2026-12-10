export const GPLX_STATUS_META: Record<
  string,
  { label: string; tone: 'good' | 'warn' | 'muted' }
> = {
  WAITING_ISSUANCE: { label: 'Chờ cấp GPLX', tone: 'warn' },
  ISSUED: { label: 'Đã có số GPLX', tone: 'good' },
  DELIVERED: { label: 'Đã trả bằng & lưu trữ', tone: 'good' },
};
