import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { StatusBadge } from '@/components/features/admin/common';
import { useCourseGraduationEligibility } from '@/api/endpoints/graduation/graduation';
import { panel, ELIGIBILITY_LABELS, ELIGIBILITY_TONE, STEP_LABELS } from '@/components/features/admin/graduation/graduation-meta';
import { useCoursePicker } from '@/components/features/admin/graduation/useCoursePicker';

export function GraduationEligibilityPage() {
  const { courseId, picker } = useCoursePicker();
  const q = useCourseGraduationEligibility(courseId, { query: { enabled: !!courseId } });
  const rows = useMemo(() => q.data?.data?.rows ?? [], [q.data]);
  const counts = useMemo(() => {
    const c = { ELIGIBLE: 0, INELIGIBLE: 0, UNDETERMINED: 0 };
    for (const r of rows)
      c[r.eligibility?.status as keyof typeof c] =
        (c[r.eligibility?.status as keyof typeof c] ?? 0) + 1;
    return c;
  }, [rows]);

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Điều kiện tốt nghiệp</h1>
          <p>
            Đánh giá 5 chỉ số đào tạo (lý thuyết, cabin, km DAT, DAT ban đêm, đường trường số tự
            động) theo định mức của khoá cùng hồ sơ giấy tờ và sức khỏe học viên.
          </p>
        </div>
      </header>
      <div className={panel}>
        <div className="max-w-md">{picker}</div>
      </div>
      {courseId &&
        (q.isPending ? (
          <Loading label="Đang đánh giá điều kiện..." />
        ) : q.isError ? (
          <div role="alert" className={panel}>
            <p>Không đánh giá được.</p>
            <Button className="mt-2" onClick={() => q.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <StatusBadge label={`${counts.ELIGIBLE} đủ điều kiện`} tone="good" />
              <StatusBadge label={`${counts.INELIGIBLE} chưa đủ`} tone="bad" />
              <StatusBadge label={`${counts.UNDETERMINED} chưa xác định`} tone="warn" />
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted">
                  <tr>
                    {['Học viên', 'Bước', 'Điều kiện', 'Lý do'].map((c) => (
                      <th key={c} className="whitespace-nowrap p-3">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.enrollment_id} className="border-t">
                      <td className="p-3">
                        <p className="font-medium">{r.student_code}</p>
                        <p className="text-xs text-muted-foreground">{r.full_name}</p>
                      </td>
                      <td className="p-3 text-xs">
                        {r.workflow_step} · {STEP_LABELS[r.workflow_step ?? 0] ?? ''}
                      </td>
                      <td className="p-3">
                        <StatusBadge
                          label={
                            ELIGIBILITY_LABELS[r.eligibility?.status ?? ''] ??
                            r.eligibility?.status ??
                            '—'
                          }
                          tone={ELIGIBILITY_TONE[r.eligibility?.status ?? ''] ?? 'muted'}
                        />
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        <ul className="list-inside list-disc">
                          {(r.eligibility?.reasons ?? []).map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-muted-foreground">
                        Khoá chưa có học viên.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ))}
      {!courseId && <EmptyState title="Chọn khoá để xem điều kiện tốt nghiệp" />}
    </div>
  );
}

// ============================ Kết quả tốt nghiệp ======================
