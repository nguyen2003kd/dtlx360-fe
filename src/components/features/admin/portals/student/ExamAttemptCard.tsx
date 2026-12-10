import { PORTAL_SESSION_STATUS_LABELS } from '../portal-labels';
import { getErrorMessage } from '@/utils/error';
import { useGetExamSession } from '@/api/endpoints/examination/examination';
import type { ExamCandidateView } from '@/api/models';
import { fmtDate, fmtMoney } from '@/components/features/admin/format';

import { EXAM_PART_LABELS } from './exam-labels';

import { EXAM_RESULT_LABELS } from './exam-labels';

export function ExamAttemptCard({ attempt }: { attempt: ExamCandidateView }) {
  const session = useGetExamSession(attempt.session_id ?? '', {
    query: { enabled: !!attempt.session_id },
  });
  const exam = session.data?.data;
  const amount = attempt.fee_amount;
  const paid = attempt.fee_paid;
  return (
    <article className="space-y-2 rounded-md border p-3 text-sm">
      <p className="font-medium">
        {attempt.session_type === 'GRADUATION' ? 'Xét tốt nghiệp' : 'Sát hạch'} {exam?.code ?? ''} ·
        SBD {attempt.sbd ?? '—'}
      </p>
      {session.isFetching && <p className="text-muted-foreground">Đang tải thông tin kỳ thi...</p>}
      {session.isError && (
        <p role="alert" className="text-destructive">
          {getErrorMessage(session.error)}
        </p>
      )}
      {exam && (
        <p>
          Ngày thi: {fmtDate(exam.exam_date)}{' '}
          {exam.exam_date_2 ? '– ' + fmtDate(exam.exam_date_2) : ''} ·{' '}
          {exam.exam_time ??
            (typeof exam.meta?.exam_time === 'string' ? exam.meta.exam_time : 'Chưa có giờ')}{' '}
          · {exam.location ?? 'Chưa có địa điểm'} ·{' '}
          {exam.status ? (PORTAL_SESSION_STATUS_LABELS[exam.status] ?? exam.status) : '—'}
        </p>
      )}
      <p>
        Nội dung:{' '}
        {attempt.exam_parts
          ?.split(',')
          .map((part) => EXAM_PART_LABELS[part.trim()] ?? part.trim())
          .join(', ') || '—'}
      </p>
      <p>
        Kết quả: {EXAM_RESULT_LABELS[attempt.result_status ?? ''] ?? attempt.result_status ?? '—'}
      </p>
      {Object.entries(attempt.scores ?? {}).map(([part, result]) => (
        <p key={part}>
          {EXAM_PART_LABELS[part] ?? part}: {result.score ?? '—'} ·{' '}
          {EXAM_RESULT_LABELS[result.result ?? ''] ?? result.result ?? '—'}
        </p>
      ))}
      {!!Object.keys(attempt.retained_results ?? {}).length && (
        <div className="rounded border p-2">
          <p className="font-medium">Kết quả được bảo lưu</p>
          {Object.entries(attempt.retained_results ?? {}).map(([part, result]) => (
            <p key={part}>
              {EXAM_PART_LABELS[part] ?? part} ·{' '}
              {EXAM_RESULT_LABELS[result.result ?? ''] ?? result.result ?? '—'} · ghi nhận{' '}
              {fmtDate(result.recorded_at)}
            </p>
          ))}
          <p className="text-xs text-muted-foreground">
            Thời hạn bảo lưu theo cảnh báo chính thức của trung tâm.
          </p>
        </div>
      )}
      <p>
        Lệ phí: {amount == null ? '—' : fmtMoney(amount)} · Đã nộp:{' '}
        {paid == null ? '—' : fmtMoney(paid)} · Còn phải nộp:{' '}
        {amount == null || paid == null ? '—' : fmtMoney(Math.max(0, amount - paid))}
      </p>
    </article>
  );
}