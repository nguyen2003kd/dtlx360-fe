import type { SubmissionDetails, VehicleInvoiceDetails } from '@/api/models';

export const panel = 'rounded-lg border bg-card p-4 sm:p-5';

export const detailsOf = (v: { details?: Record<string, unknown> }) =>
  (v.details ?? {}) as SubmissionDetails & VehicleInvoiceDetails;

/** Form ghi nhận tiền — dùng chung cho phiếu nộp, thực chi hóa đơn,
 * thu hộ/nộp TT tập sân. reference = idempotency key. */
