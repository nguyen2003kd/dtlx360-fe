import type { CreateSubmissionRequest, SubmissionPreview } from '@/api/models';

export interface ConfirmedSubmissionPreview {
  requestKey: string;
  result: SubmissionPreview;
}

export function submissionRequestKey(data: CreateSubmissionRequest): string {
  return JSON.stringify({
    investor_id: data.investor_id,
    course_id: data.course_id,
    enrollment_ids: [...data.enrollment_ids].sort(),
    fee_items: (data.fee_items ?? []).map(({ fee_code, quantity, note }) => ({
      fee_code,
      quantity: quantity ?? 0,
      note: note ?? '',
    })),
    note: data.note ?? '',
  });
}

export function validSubmissionRequest(data: CreateSubmissionRequest): boolean {
  return (
    !!data.investor_id &&
    !!data.course_id &&
    data.enrollment_ids.length > 0 &&
    data.enrollment_ids.length <= 500 &&
    new Set(data.enrollment_ids).size === data.enrollment_ids.length &&
    (data.fee_items ?? []).length <= 30 &&
    (data.fee_items ?? []).every(
      (fee) =>
        !!fee.fee_code.trim() &&
        Number.isSafeInteger(fee.quantity ?? 0) &&
        (fee.quantity ?? 0) >= 0,
    )
  );
}

export function canConfirmSubmission(
  data: CreateSubmissionRequest,
  snapshot: ConfirmedSubmissionPreview | null,
): boolean {
  if (
    !snapshot ||
    !validSubmissionRequest(data) ||
    snapshot.requestKey !== submissionRequestKey(data)
  )
    return false;
  const p = snapshot.result;
  const ids = p.enrollment_ids ?? [];
  return (
    p.investor_id === data.investor_id &&
    p.course_id === data.course_id &&
    p.fee_configured === true &&
    typeof p.total_expected === 'number' &&
    Number.isFinite(p.total_expected) &&
    p.total_expected >= 0 &&
    !p.blocked_enrollments?.length &&
    ids.length === data.enrollment_ids.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => data.enrollment_ids.includes(id))
  );
}
