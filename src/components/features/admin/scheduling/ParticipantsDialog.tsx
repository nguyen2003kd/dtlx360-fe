import { useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { Loading } from '@/components/shared/Feedback';
import { useAuthStore } from '@/stores/auth';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAddScheduleParticipant, useUpdateScheduleParticipant, useRemoveScheduleParticipant, useGetSchedule } from '@/api/endpoints/schedules/schedules';
import { useGetCourse } from '@/api/endpoints/courses/courses';
import { useEnrollmentLookup, useStudentLookup } from '@/hooks/use-paged-lookups';
import type { Participant, ParticipantStatus, Schedule } from '@/api/models';
import { StatusBadge } from '@/components/features/admin/common';
import { useScheduleManagement } from '@/components/features/admin/scheduling/useScheduleManagement';
import { canAddParticipant, PARTICIPANT_LABELS, PARTICIPANT_TONES } from '@/components/features/admin/scheduling/schedule-meta';

export function ParticipantsDialog({
  schedule,
  onClose,
}: {
  schedule: Schedule | null;
  onClose: () => void;
}) {
  const id = schedule?.id ?? '';
  const detail = useGetSchedule(id, { query: { enabled: !!id } });
  const permissions = useAuthStore((s) => s.permissions);
  const canManage = useScheduleManagement();
  const canEnroll = permissions.has('enrollment:read');
  const canStudent = permissions.has('student:read');
  const canCourse = permissions.has('course:read');
  const enrollments = useEnrollmentLookup({ course_id: schedule?.course_id }, !!schedule?.course_id && canEnroll);
  const students = useStudentLookup({}, !!schedule && canStudent);
  const course = useGetCourse(schedule?.course_id ?? '', { query: { enabled: !!schedule?.course_id && canManage && canCourse } });
  const add = useAddScheduleParticipant();
  const update = useUpdateScheduleParticipant();
  const remove = useRemoveScheduleParticipant();
  const lock = useRef(false);
  const [newEnrollment, setNewEnrollment] = useState('');
  const [removeFor, setRemoveFor] = useState<Participant | null>(null);
  const pending = add.isPending || update.isPending || remove.isPending;
  async function mutate(action: () => Promise<unknown>, message: string) {
    if (!id || !canManage || pending || lock.current || detail.isError || detail.isPending) return;
    lock.current = true;
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ['/api/v1/schedules'] });
      await detail.refetch();
      toast.success(message);
    } catch (error) { toast.error(getErrorMessage(error)); }
    finally { lock.current = false; }
  }
  const codeOf = useMemo(() => {
    const stu = new Map<string, string>();
    for (const s of students.data?.data ?? [])
      if (s.id) stu.set(s.id, `${s.code ?? ''} ${s.full_name ?? ''}`.trim());
    const m = new Map<string, string>();
    for (const e of enrollments.data?.data ?? []) {
      if (e.id) m.set(e.id, stu.get(e.student_id ?? '') ?? e.id.slice(0, 8));
    }
    return m;
  }, [enrollments.data, students.data]);
  const participants = detail.data?.data?.participants ?? schedule?.participants;
  const eligible = (enrollments.data?.data ?? []).filter((e) =>
    !participants?.some((p) => p.enrollment_id === e.id) &&
    canAddParticipant(e, course.data?.data?.program_snapshot, schedule?.schedule_type === 'DAT' ? 'DAT' : 'CABIN'));
  return (
    <FormDialog
      open={!!schedule}
      onOpenChange={(o) => !o && onClose()}
      title="Học viên tham gia"
      pending={pending}
      className="max-w-3xl"
    >
      {(detail.isError || enrollments.isError || students.isError || course.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(detail.error ?? enrollments.error ?? students.error ?? course.error)}
        </p>
      )}
      {canManage && canEnroll && canCourse && !detail.isError && !detail.isPending && (
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <Field label="Học viên đủ điều kiện">
              <Select value={newEnrollment} disabled={pending || course.isPending || enrollments.isPending}
                onChange={(e) => setNewEnrollment(e.target.value)}>
                <option value="">— Chọn học viên —</option>
                {eligible.map((e) => <option key={e.id} value={e.id}>{codeOf.get(e.id ?? '') ?? e.id}</option>)}
              </Select>
            </Field>
          </div>
          <Button disabled={!eligible.some((e) => e.id === newEnrollment) || pending} loading={add.isPending}
            onClick={() => void mutate(async () => {
              if (!eligible.some((e) => e.id === newEnrollment)) return;
              await add.mutateAsync({ id, data: { enrollment_id: newEnrollment } });
              setNewEnrollment('');
            }, 'Đã thêm học viên vào ca')}>
            <Plus size={15} /> Thêm học viên
          </Button>
          <p className="w-full text-xs text-muted-foreground">Chỉ chọn học viên cùng khoá, đủ lý thuyết và còn thiếu chỉ số thực hành theo định mức đã lưu. Không tự cộng tiến độ.</p>
        </div>
      )}
      {detail.isPending ? (
        <Loading label="Đang tải danh sách..." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Học viên</th>
              <th className="p-2">Trạng thái</th>
              <th className="p-2">Kết quả ghi nhận</th>
              {canManage && <th className="p-2">Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {(participants ?? []).map((p) => (
              <tr key={p.id} className="border-b last:border-none">
                <td className="p-2">{codeOf.get(p.enrollment_id ?? '') ?? p.enrollment_id}</td>
                <td className="p-2">
                  {canManage && p.id ? <Select aria-label={`Trạng thái ${codeOf.get(p.enrollment_id ?? '') ?? p.id}`}
                    value={p.status ?? ''} disabled={pending || detail.isError}
                    onChange={(e) => {
                      const status = e.target.value as ParticipantStatus;
                      if (status !== p.status && p.id && Object.hasOwn(PARTICIPANT_LABELS, status))
                        void mutate(() => update.mutateAsync({ id, pid: p.id!, data: { status } }), 'Đã cập nhật trạng thái tham gia');
                    }}>
                    {!p.status && <option value="">— Chọn —</option>}
                    {Object.entries(PARTICIPANT_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </Select> : <StatusBadge label={PARTICIPANT_LABELS[p.status ?? ''] ?? p.status}
                    tone={PARTICIPANT_TONES[p.status ?? ''] ?? 'muted'} />}
                </td>
                <td className="p-2 text-xs text-muted-foreground">
                  {p.result_meta && Object.keys(p.result_meta).length
                    ? JSON.stringify(p.result_meta)
                    : '—'}
                </td>
                {canManage && <td className="p-2">
                  <Button variant="ghost" size="icon" className="ops-row-action" disabled={pending || !p.id || detail.isError} title="Gỡ học viên khỏi ca" aria-label="Gỡ học viên khỏi ca" onClick={() => setRemoveFor(p)}><Trash2 size={15} /></Button>
                </td>}
              </tr>
            ))}
            {!participants?.length && (
              <tr>
                <td colSpan={canManage ? 4 : 3} className="p-3 text-center text-muted-foreground">
                  Chưa có học viên nào trong ca này.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      <ConfirmDialog open={!!removeFor} onOpenChange={(o) => !o && setRemoveFor(null)}
        title="Gỡ học viên khỏi ca?" description="Chỉ gỡ phân công ca học; không xoá hồ sơ hoặc tự thay đổi kết quả đào tạo."
        tone="destructive" confirmLabel="Gỡ học viên" pending={remove.isPending}
        onConfirm={() => void mutate(async () => {
          if (!removeFor?.id) return;
          await remove.mutateAsync({ id, pid: removeFor.id });
          setRemoveFor(null);
        }, 'Đã gỡ học viên khỏi ca')} />
    </FormDialog>
  );
}

// ---------- Main page ----------
