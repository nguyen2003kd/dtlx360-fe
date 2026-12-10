import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { useServerList } from '@/hooks/use-server-list';
import { hasPermission } from '@/auth/permissions';
import { getErrorMessage } from '@/utils/error';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { useAuthStore } from '@/stores/auth';
import { useQueryClient } from '@tanstack/react-query';
import { useListEnrollments } from '@/api/endpoints/enrollments/enrollments';
import { useSetSatisfaction } from '@/api/endpoints/enrollments/enrollments';
import type { Enrollment } from '@/api/models';
import { fmtDateTime } from '@/components/features/admin/format';
import { useCourseOptions } from '@/components/features/admin/documents/useCourseOptions';

export function EvaluationsPage() {
  const list = useServerList<{ course_id?: string }>({ perPage: 10 });
  const query = useListEnrollments(list.params);
  const permissions = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(permissions, 'enrollment:write');
  const courseOptions = useCourseOptions(hasPermission(permissions, 'course:read'));
  const sat = useSetSatisfaction();
  const qc = useQueryClient();
  const [scoring, setScoring] = useState<Enrollment | null>(null);
  const [score, setScore] = useState(5);
  const columns: ServerColumn<Enrollment>[] = [
    { id: 'id', header: 'Enrollment', cell: (e) => e.id?.slice(0, 8) ?? '—' },
    { id: 'course', header: 'Khóa', cell: (e) => e.course_id?.slice(0, 8) ?? '—' },
    { id: 'step', header: 'Bước', cell: (e) => workflowStepLabel(e.workflow_step) },
    {
      id: 'sat',
      header: 'Điểm hài lòng',
      cell: (e) => (e.satisfaction_score == null ? '—' : `${e.satisfaction_score}/5`),
    },
    { id: 'upd', header: 'Cập nhật', cell: (e) => fmtDateTime(e.updated_at) },
    {
      id: 'act',
      header: 'Thao tác',
      cell: (e) =>
        canWrite && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setScoring(e);
              setScore(e.satisfaction_score ?? 5);
            }}
          >
            Ghi nhận đánh giá
          </Button>
        ),
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Khóa học" className="w-56">
          <Select
            aria-label="Lọc khóa học"
            value={list.filters.course_id ?? ''}
            onChange={(e) => list.setFilter('course_id', e.target.value || undefined)}
          >
            <option value="">Tất cả</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(e) => e.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
        onToggleSort={list.toggleSort}
        sort={list.sort}
        order={list.order}
      />
      <FormDialog
        open={!!scoring}
        onOpenChange={() => setScoring(null)}
        pending={sat.isPending}
        title="Ghi nhận đánh giá của học viên"
        description="Nhân viên trung tâm ghi nhận hộ phản hồi của học viên và lưu vết vào nhật ký hệ thống."
      >
        <div className="space-y-3 p-1">
          <Field label="Điểm hài lòng" required>
            <Select
              aria-label="Điểm hài lòng"
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={sat.isPending} onClick={() => setScoring(null)}>
              Huỷ
            </Button>
            <Button
              disabled={sat.isPending}
              onClick={async () => {
                try {
                  await sat.mutateAsync({ id: scoring!.id!, data: { score } });
                  toast.success('Đã ghi nhận đánh giá');
                  setScoring(null);
                  qc.invalidateQueries();
                } catch (e) {
                  toast.error(getErrorMessage(e));
                }
              }}
            >
              Lưu
            </Button>
          </div>
        </div>
      </FormDialog>
    </div>
  );
}