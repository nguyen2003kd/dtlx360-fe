import { describe, expect, it } from 'vitest';
import type { CreateSubmissionRequest, SubmissionPreview } from '@/api/models';
import {
  canConfirmSubmission,
  submissionRequestKey,
  validSubmissionRequest,
} from '@/components/features/admin/submission-preview';

const request: CreateSubmissionRequest = {
  investor_id: 'investor',
  course_id: 'course',
  enrollment_ids: ['a', 'b'],
  fee_items: [{ fee_code: 'SUBMISSION_FEE', quantity: 0 }],
};
const result: SubmissionPreview = {
  investor_id: 'investor',
  course_id: 'course',
  enrollment_ids: ['a', 'b'],
  fee_configured: true,
  total_expected: 200000,
  blocked_enrollments: [],
};
const snapshot = (overrides: Partial<SubmissionPreview> = {}) => ({
  requestKey: submissionRequestKey(request),
  result: { ...result, ...overrides },
});
describe('submission confirmation', () => {
  it('requires a successful preview of the complete payload', () => {
    expect(canConfirmSubmission(request, null)).toBe(false);
    expect(canConfirmSubmission(request, snapshot())).toBe(true);
  });
  it('ignores enrollment ordering but not membership changes', () => {
    expect(canConfirmSubmission({ ...request, enrollment_ids: ['b', 'a'] }, snapshot())).toBe(true);
    expect(canConfirmSubmission({ ...request, enrollment_ids: ['a', 'c'] }, snapshot())).toBe(
      false,
    );
  });
  it('invalidates previews after fee, note, investor or course changes', () => {
    for (const changed of [
      { ...request, fee_items: [{ fee_code: 'SUBMISSION_FEE', quantity: 2 }] },
      { ...request, note: 'changed' },
      { ...request, investor_id: 'other' },
      { ...request, course_id: 'other' },
    ])
      expect(canConfirmSubmission(changed, snapshot())).toBe(false);
  });
  it('rejects blocked, incomplete or mismatched preview results', () => {
    for (const invalid of [
      { blocked_enrollments: [{ enrollment_id: 'a', reason: 'blocked' }] },
      { enrollment_ids: ['a'] },
      { enrollment_ids: ['a', 'a'] },
      { investor_id: 'other' },
      { fee_configured: false },
      { total_expected: undefined },
      { total_expected: -1 },
    ])
      expect(canConfirmSubmission(request, snapshot(invalid))).toBe(false);
  });
  it('rejects duplicates, empty fee codes and quantities outside the contract', () => {
    expect(validSubmissionRequest({ ...request, enrollment_ids: ['a', 'a'] })).toBe(false);
    expect(validSubmissionRequest({ ...request, fee_items: [{ fee_code: '', quantity: 0 }] })).toBe(
      false,
    );
    expect(
      validSubmissionRequest({ ...request, fee_items: [{ fee_code: 'FEE', quantity: -1 }] }),
    ).toBe(false);
    expect(
      validSubmissionRequest({
        ...request,
        enrollment_ids: Array.from({ length: 501 }, (_, i) => String(i)),
      }),
    ).toBe(false);
  });
});
