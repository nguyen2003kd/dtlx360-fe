import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Field, Select } from '@/components/shared/Field';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import { useGetCourseStats, useListCourses } from '@/api/endpoints/courses/courses';
import { cn } from '@/lib/utils';
import { WORKFLOW_STEP_LABELS as STEP_LABELS } from '@/lib/workflow-steps';

/**
 * Quy trình khóa học — phân bố học viên theo workflow_step thật
 * (course stats). Chuyển bước qua nghiệp vụ (Báo cáo 1 / transition)
 * — giao diện không ghi trực tiếp.
 */
export function WorkflowPage({ path }: { path: (page: string) => string }) {
  const [courseId, setCourseId] = useState('');
  const courses = useListCourses({ per_page: 100 });
  const stats = useGetCourseStats(courseId, { query: { enabled: !!courseId } });
  const data = stats.data?.data;
  const max = useMemo(() => {
    if (!data?.by_workflow_step) return 1;
    return Math.max(1, ...Object.values(data.by_workflow_step));
  }, [data]);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Quy trình khóa học</h1>
      <p className="text-sm text-muted-foreground">
        Phân bố hồ sơ theo 9 bước nghiệp vụ của từng khoá — dữ liệu thật từ enrollment.
      </p>
      <div className="rounded-lg border bg-card p-4 sm:p-5">
        <Field label="Khoá học" className="max-w-md">
          <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">Chọn khoá…</option>
            {(courses.data?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </Select>
        </Field>
        {courses.isError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {getErrorMessage(courses.error)}
          </p>
        )}
      </div>
      {!courseId ? (
        <EmptyState title="Chọn khoá để xem phân bố" />
      ) : stats.isPending ? (
        <Loading label="Đang tải thống kê..." />
      ) : stats.isError || !data ? (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
          {getErrorMessage(stats.error)}
        </p>
      ) : (
        <div className="rounded-lg border bg-card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap gap-4 text-sm">
            <span>
              Chỉ tiêu: <b>{data.target_students ?? '—'}</b>
            </span>
            <span>
              Đã ghi danh: <b>{data.enrolled_total ?? 0}</b>
            </span>
            <span>
              Lưu lượng:{' '}
              <b>
                {data.quota_locked
                  ? `${data.submitted_slots ?? 0}/${data.allocated_slots ?? 0} đã nộp`
                  : 'Chưa chốt'}
              </b>
            </span>
          </div>
          <div className="space-y-2">
            {STEP_LABELS.map((label, i) => {
              const step = i + 1;
              const count = data.by_workflow_step?.[String(step)] ?? 0;
              return (
                <div key={step} className="flex items-center gap-3 text-sm">
                  <span className="w-44 shrink-0">
                    <b className="mr-1 text-primary">{String(step).padStart(2, '0')}</b>
                    {label}
                  </span>
                  <span
                    className="h-3 flex-1 rounded bg-muted"
                    role="progressbar"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={max}
                    aria-valuenow={count}
                  >
                    <span
                      className={cn('block h-3 rounded bg-primary/70')}
                      style={{ width: `${(count / max) * 100}%` }}
                    />
                  </span>
                  {/* ORM-073 — bấm số → danh sách ghi danh lọc
                      theo khóa + bước (deep-link EnrollmentsTab). */}
                  <Link
                    to={`${path('students')}?tab=enrollments&course_id=${courseId}&workflow_step=${step}`}
                    className="w-10 text-right font-bold text-primary hover:underline"
                    aria-label={`Xem ${count} học viên ở bước ${step}`}
                  >
                    {count}
                  </Link>
                </div>
              );
            })}
          </div>
          <Link to={path('students')} className="mt-4 inline-block text-sm text-primary">
            Xem hồ sơ học viên
          </Link>
        </div>
      )}
    </section>
  );
}
