import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import { useGetEnrollment, useUpdateEnrollment } from '@/api/endpoints/enrollments/enrollments';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import type { Enrollment } from '@/api/models';

export function EnrollmentEditDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const detail = useGetEnrollment(id);
  return <FormDialog open onOpenChange={(o) => !o && onClose()} title="Chỉnh sửa ghi danh">
    {detail.isPending ? <Loading label="Đang tải ghi danh..." /> : detail.isError || !detail.data?.data ?
      <p role="alert" className="text-sm text-destructive">{getErrorMessage(detail.error ?? new Error('Không có dữ liệu ghi danh.'))}</p> :
      <EnrollmentEditForm key={id} enrollment={detail.data.data} onClose={onClose} />}
  </FormDialog>;
}

function EnrollmentEditForm({ enrollment, onClose }: { enrollment: Enrollment; onClose: () => void }) {
  const permissions = useAuthStore((s) => s.permissions);
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = permissions.has('enrollment:write') && !!role &&
    !['INVESTOR','TEACHER','STUDENT','OWNER'].includes(role);
  const canInstructor = permissions.has('instructor:read');
  const instructors = useListInstructors({ per_page: 100 }, { query: { enabled: canInstructor } });
  const update = useUpdateEnrollment();
  const lock = useRef(false);
  const [assigned, setAssigned] = useState(enrollment.instructor_id ?? '');
  const [contact, setContact] = useState(enrollment.contact_instructor_id ?? '');
  const [health, setHealth] = useState(enrollment.health_check_date?.slice(0, 10) ?? '');
  const [changedHealth, setChangedHealth] = useState(false);
  const changed = (canInstructor && (assigned !== (enrollment.instructor_id ?? '') || contact !== (enrollment.contact_instructor_id ?? ''))) || changedHealth;
  const options = (current?: string | null) => <>
    <option value="">— Chưa phân công —</option>
    {current && !instructors.data?.data?.some((i) => i.id === current) && <option value={current}>Giáo viên hiện tại</option>}
    {(instructors.data?.data ?? []).map((i) => <option key={i.id} value={i.id}>{i.code} · {i.full_name}</option>)}
  </>;
  async function save() {
    if (!canWrite || !enrollment.id || !changed || update.isPending || lock.current) return;
    lock.current = true;
    try {
      await update.mutateAsync({ id: enrollment.id, data: {
        ...(canInstructor && assigned !== (enrollment.instructor_id ?? '') ?
          assigned ? { instructor_id: assigned } : { clear_instructor: true } : {}),
        ...(canInstructor && contact !== (enrollment.contact_instructor_id ?? '') ?
          contact ? { contact_instructor_id: contact } : { clear_contact_instructor: true } : {}),
        ...(changedHealth && health ? { health_check_date: health } : {}),
      } });
      await queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
      await queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
      await queryClient.invalidateQueries({ queryKey: [`/api/v1/enrollments/${enrollment.id}`] });
      if (enrollment.student_id) await queryClient.invalidateQueries({ queryKey: [`/api/v1/students/${enrollment.student_id}/enrollments`] });
      toast.success('Đã cập nhật thông tin ghi danh');
      onClose();
    } catch (error) { toast.error(getErrorMessage(error)); }
    finally { lock.current = false; }
  }
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Chỉnh thông tin giáo viên và ngày khám sức khỏe; không thay đổi khóa, nhà đầu tư hoặc bước đào tạo.</p>
    <fieldset disabled={update.isPending || !canWrite} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {canInstructor && <>
        <Field label="Giáo viên phụ trách"><Select value={assigned} onChange={(e) => setAssigned(e.target.value)}>{options(enrollment.instructor_id)}</Select></Field>
        <Field label="Giáo viên liên hệ"><Select value={contact} onChange={(e) => setContact(e.target.value)}>{options(enrollment.contact_instructor_id)}</Select></Field>
      </>}
      <Field label="Ngày khám sức khỏe"><Input type="date" value={health} onChange={(e) => { setHealth(e.target.value); setChangedHealth(e.target.value !== (enrollment.health_check_date?.slice(0, 10) ?? '')); }} /></Field>
    </fieldset>
    {instructors.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(instructors.error)}</p>}
    {changedHealth && !health && <p role="alert" className="text-sm text-destructive">Chưa có quy tắc xóa ngày khám sức khỏe; vui lòng nhập ngày hợp lệ.</p>}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={update.isPending} onClick={onClose}>Quay lại</Button>
      <Button disabled={!changed || !canWrite || (changedHealth && !health)} loading={update.isPending} onClick={() => void save()}>Lưu thông tin</Button></div>
  </div>;
}
