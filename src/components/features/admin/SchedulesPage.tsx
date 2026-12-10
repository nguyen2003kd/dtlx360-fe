import ImportDataButton from './ImportDataDialog';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Download, Eye, Pencil, Plus, Settings2, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { CalendarDatePicker } from '@/components/ui/calendar-date-picker';
import { adminPagePath } from '@/configs/app-routes';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { Loading } from '@/components/shared/Feedback';
import { useAuthStore } from '@/stores/auth';
import { useServerList } from '@/hooks/use-server-list';
import { getErrorMessage } from '@/utils/error';
import { fetchAllFiltered } from '@/lib/fetch-all';
import { queryClient } from '@/lib/query-client';
import { cn } from '@/lib/utils';
import {
  exportSchedules,
  getSchedule,
  listSchedules,
  useConfirmPlan,
  useCreateSchedule,
  useUpdateSchedule,
  useAddScheduleParticipant,
  useUpdateScheduleParticipant,
  useRemoveScheduleParticipant,
  useDeleteSchedule,
  useGetSchedule,
  useListSchedules,
  usePreviewCabinPlan,
  usePreviewDatPlan,
} from '@/api/endpoints/schedules/schedules';
import { useGetCourse, useListCourses } from '@/api/endpoints/courses/courses';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListVehicles } from '@/api/endpoints/vehicles/vehicles';
import { useEnrollmentLookup, useStudentLookup } from '@/hooks/use-paged-lookups';
import type {
  DatPlanRequest,
  Enrollment,
  CourseProgramSnapshot,
  Participant,
  ParticipantStatus,
  ListSchedulesScheduleType,
  PlanDraft,
  PlanEntry,
  Schedule,
} from '@/api/models';
import { StatusBadge } from './common';
import { fmtDateTime } from './format';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

function useScheduleManagement() {
  const permissions = useAuthStore((s) => s.permissions);
  const role = useAuthStore((s) => s.user?.role);
  return !!role && !['INVESTOR', 'TEACHER', 'STUDENT', 'OWNER'].includes(role) &&
    permissions.has('schedule:manage');
}

function localDateTime(value?: string | null) {
  if (!value) return '';
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function scheduleDateRange(from?: string, to?: string) {
  return {
    ...(from ? { from: new Date(from + 'T00:00:00').toISOString() } : {}),
    ...(to ? { to: new Date(to + 'T23:59:59.999').toISOString() } : {}),
  };
}

// Do not infer completion from a schedule. Require the course's saved
// programme and recorded progress; backend still validates conflicts.
function canAddParticipant(e: Enrollment, snapshot: CourseProgramSnapshot | undefined, type: 'CABIN' | 'DAT') {
  if (!e.id || !snapshot || (e.workflow_step !== 3 && e.workflow_step !== 4)) return false;
  const progress = e.progress ?? {};
  const value = (domain: string, key: string) => {
    const record = progress[domain];
    if (!record || typeof record !== 'object') return 0;
    const v = (record as Record<string, unknown>)[key];
    return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
  };
  const theory = snapshot.theory_hours;
  if (typeof theory !== 'number' || !Number.isFinite(theory) || theory < 0 ||
      value('theory', 'hours') < theory) return false;
  const required = snapshot[type === 'CABIN' ? 'cabin_hours' : 'dat_km'];
  return typeof required === 'number' && Number.isFinite(required) && required > 0 &&
    value(type === 'CABIN' ? 'cabin' : 'dat', type === 'CABIN' ? 'hours' : 'km') < required;
}


const PARTICIPANT_LABELS: Record<string, string> = {
  REGISTERED: 'Đã xếp lịch',
  ATTENDED: 'Đã tham gia',
  ABSENT: 'Vắng',
  CANCELLED: 'Đã huỷ',
};
const PARTICIPANT_TONES: Record<string, 'good' | 'warn' | 'bad' | 'muted'> = {
  REGISTERED: 'warn',
  ATTENDED: 'good',
  ABSENT: 'bad',
  CANCELLED: 'muted',
};

type Filters = {
  course_id?: string;
  instructor_id?: string;
  vehicle_id?: string;
  from?: string;
  to?: string;
};

// ---------- Plan generator (preview → confirm) ----------

interface PlanForm {
  course_id: string;
  start_date: string;
  session_hours: string;
  capacity: string;
  sessions_per_day: string;
  day_start_hour: string;
  day_end_hour: string;
  instructor_id: string; // cabin fallback
  days_per_student: string; // DAT
  investor_id: string; // DAT
  skip_sunday: boolean;
}

const EMPTY_FORM: PlanForm = {
  course_id: '',
  start_date: '',
  session_hours: '2',
  capacity: '4',
  sessions_per_day: '2',
  day_start_hour: '7',
  day_end_hour: '17',
  instructor_id: '',
  days_per_student: '3',
  investor_id: '',
  skip_sunday: true,
};

function PlanGeneratorDialog({
  type,
  open,
  onOpenChange,
}: {
  type: 'CABIN' | 'DAT';
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [form, setForm] = useState<PlanForm>(EMPTY_FORM);
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const permissions = useAuthStore((s) => s.permissions);
  const courses = useListCourses({ per_page: 100 }, { query: { enabled: open && permissions.has('course:read') } });
  const instructors = useListInstructors({ per_page: 100 }, { query: { enabled: open && type === 'CABIN' && permissions.has('instructor:read') } });
  const investors = useListInvestors({ per_page: 100 }, { query: { enabled: open && type === 'DAT' && permissions.has('investor:read') } });
  const previewCabin = usePreviewCabinPlan();
  const previewDat = usePreviewDatPlan();
  const confirm = useConfirmPlan();
  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => {
    if (previewCabin.isPending || previewDat.isPending || confirm.isPending) return;
    setForm((f) => ({ ...f, [k]: v }));
    setDraft(null);
    setChecked(new Set());
  };

  const params = () => ({
    start_date: form.start_date,
    session_hours: Number(form.session_hours),
    capacity: Number(form.capacity),
    sessions_per_day: Number(form.sessions_per_day),
    day_start_hour: Number(form.day_start_hour),
    day_end_hour: Number(form.day_end_hour),
    skip_sunday: form.skip_sunday,
    ...(type === 'CABIN' && form.instructor_id ? { instructor_id: form.instructor_id } : {}),
  });

  const onPreview = async () => {
    if (previewCabin.isPending || previewDat.isPending || confirm.isPending) return;
    if (!form.course_id || !form.start_date) {
      toast.error('Chọn khoá học và ngày bắt đầu');
      return;
    }
    setDraft(null);
    setChecked(new Set());
    try {
      const resp =
        type === 'CABIN'
          ? await previewCabin.mutateAsync({ id: form.course_id, data: params() })
          : await previewDat.mutateAsync({
              id: form.course_id,
              data: {
                ...params(),
                days_per_student: Number(form.days_per_student),
                ...(form.investor_id ? { investor_id: form.investor_id } : {}),
              } as DatPlanRequest,
            });
      const d = resp.data;
      setDraft(d ?? null);
      setChecked(new Set((d?.entries ?? []).map((_, i) => i)));
      if (!d?.entries?.length) toast.info('Không sinh được ca nào — xem danh sách loại trừ');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onConfirm = async () => {
    if (
      !draft?.entries?.length ||
      previewCabin.isPending ||
      previewDat.isPending ||
      confirm.isPending
    )
      return;
    const entries = draft.entries.filter((_, i) => checked.has(i)) as PlanEntry[];
    if (!entries.length) {
      toast.error('Chọn ít nhất một ca để xếp lịch');
      return;
    }
    try {
      const resp = await confirm.mutateAsync({ id: form.course_id, data: { entries } });
      const created = resp.data?.entries?.length ?? entries.length;
      toast.success(`Đã xếp ${created} ca ${type === 'CABIN' ? 'cabin' : 'DAT'}`);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/schedules'] });
      setDraft(null);
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const pending = previewCabin.isPending || previewDat.isPending;
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setDraft(null);
        onOpenChange(o);
      }}
      pending={pending || confirm.isPending}
      title={type === 'CABIN' ? 'Sinh lịch Cabin tự động' : 'Sinh lịch DAT tự động'}
      className="max-w-5xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Khoá học" required>
            <Select value={form.course_id} onChange={(e) => set('course_id', e.target.value)}>
              <option value="">— Chọn khoá —</option>
              {(courses.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.license_class}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày bắt đầu" required>
            <CalendarDatePicker
              aria-label="Ngày bắt đầu"
              required
              disabled={pending || confirm.isPending}
              value={form.start_date}
              onValueChange={(v) => set('start_date', v)}
            />
          </Field>
          <Field label="Giờ/ca">
            <Input
              type="number"
              min={1}
              value={form.session_hours}
              onChange={(e) => set('session_hours', e.target.value)}
            />
          </Field>
          <Field label={type === 'CABIN' ? 'Sức chứa/ca' : 'Sức chứa/xe·ca'}>
            <Input
              type="number"
              min={1}
              value={form.capacity}
              onChange={(e) => set('capacity', e.target.value)}
            />
          </Field>
          <Field label="Ca/ngày">
            <Input
              type="number"
              min={1}
              value={form.sessions_per_day}
              onChange={(e) => set('sessions_per_day', e.target.value)}
            />
          </Field>
          <Field label="Giờ mở cửa">
            <Input
              type="number"
              min={0}
              max={23}
              value={form.day_start_hour}
              onChange={(e) => set('day_start_hour', e.target.value)}
            />
          </Field>
          <Field label="Giờ đóng cửa">
            <Input
              type="number"
              min={1}
              max={24}
              value={form.day_end_hour}
              onChange={(e) => set('day_end_hour', e.target.value)}
            />
          </Field>
          {type === 'CABIN' ? (
            <Field label="GV đầu mối mặc định">
              <Select
                value={form.instructor_id}
                onChange={(e) => set('instructor_id', e.target.value)}
              >
                <option value="">— Tự nhóm theo Đầu mối nộp hồ sơ / GV phụ trách —</option>
                {(instructors.data?.data ?? []).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} · {i.full_name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <>
              <Field label="Số ngày DAT/HV" required>
                <Input
                  type="number"
                  min={1}
                  value={form.days_per_student}
                  onChange={(e) => set('days_per_student', e.target.value)}
                />
              </Field>
              {permissions.has('investor:read') && <Field label="Nhà đầu tư">
                <Select
                  value={form.investor_id}
                  onChange={(e) => set('investor_id', e.target.value)}
                >
                  <option value="">— Tất cả —</option>
                  {(investors.data?.data ?? []).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.full_name}
                    </option>
                  ))}
                </Select>
              </Field>}
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium select-none">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
              checked={form.skip_sunday}
              disabled={pending || confirm.isPending}
              onChange={(e) => set('skip_sunday', e.target.checked)}
            />
            <span>Bỏ Chủ nhật khi xếp lịch tự động</span>
          </label>
          <p className="text-xs text-muted-foreground">
            Bản nháp là lịch dự kiến để kiểm tra xung đột trước khi xác nhận, chưa cộng tiến độ học viên.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={draft ? 'outline' : 'default'}
            onClick={onPreview}
            loading={pending}
            disabled={confirm.isPending}
          >
            {pending ? 'Đang sinh nháp...' : 'Xem bản nháp'}
          </Button>
          {draft && (
            <Button
              variant="outline"
              disabled={pending || confirm.isPending}
              onClick={() => setDraft(null)}
            >
              Nhập lại tham số
            </Button>
          )}
        </div>

        {draft && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <StatusBadge label={`${draft.eligible ?? 0} HV đủ điều kiện`} tone="good" />
              {draft.config_note && (
                <StatusBadge label={draft.config_note} tone="warn" />
              )}
              <span className="text-xs text-muted-foreground">
                Sinh lúc {fmtDateTime(draft.generated_at)}
              </span>
            </div>
            <div className="max-h-72 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    <th className="p-2 text-left">Chọn</th>
                    <th className="p-2 text-left">Bắt đầu</th>
                    <th className="p-2 text-left">Kết thúc</th>
                    <th className="p-2 text-left">Số HV</th>
                    <th className="p-2 text-left">Xung đột</th>
                  </tr>
                </thead>
                <tbody>
                  {(draft.entries ?? []).map((e, i) => (
                    <tr key={i} className="border-t">
                      <td className="p-2">
                        <input
                          type="checkbox"
                          aria-label={`Chọn ca ${i + 1}`}
                          checked={checked.has(i)}
                          onChange={(ev) =>
                            setChecked((s) => {
                              const n = new Set(s);
                              if (ev.target.checked) n.add(i);
                              else n.delete(i);
                              return n;
                            })
                          }
                        />
                      </td>
                      <td className="p-2">{fmtDateTime(e.start_at)}</td>
                      <td className="p-2">{e.end_at ? fmtDateTime(e.end_at) : '—'}</td>
                      <td className="p-2">{e.enrollment_ids?.length ?? 0}</td>
                      <td className="p-2">
                        {e.conflicts?.length ? (
                          <StatusBadge label={`${e.conflicts.length} xung đột`} tone="bad" />
                        ) : (
                          <StatusBadge label="Không" tone="good" />
                        )}
                      </td>
                    </tr>
                  ))}
                  {!draft.entries?.length && (
                    <tr>
                      <td colSpan={5} className="p-3 text-center text-muted-foreground">
                        Không có ca nào được sinh.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {!!draft.excluded?.length && (
              <details className="rounded-md border p-3 text-sm">
                <summary className="cursor-pointer font-medium">
                  {draft.excluded.length} học viên chưa đủ điều kiện / bị loại
                </summary>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  {draft.excluded.map((x, i) => (
                    <li key={i}>
                      · {x.student_code ?? x.enrollment_id}: {x.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <Button
              onClick={onConfirm}
              loading={confirm.isPending}
              disabled={pending || !draft.entries?.length || checked.size === 0}
            >
              {confirm.isPending ? 'Đang xếp lịch...' : `Xác nhận xếp ${checked.size} ca`}
            </Button>
          </div>
        )}
      </div>
    </FormDialog>
  );
}

// ---------- Manual schedule editing ----------
function ScheduleEditorDialog({ type, schedule, onClose }: {
  type: 'CABIN' | 'DAT';
  schedule: Schedule | 'new';
  onClose: () => void;
}) {
  const editing = schedule === 'new' ? undefined : schedule;
  const canManage = useScheduleManagement();
  const permissions = useAuthStore((s) => s.permissions);
  const canCourse = permissions.has('course:read');
  const canInstructor = permissions.has('instructor:read');
  const canVehicle = permissions.has('vehicle:read');
  const courses = useListCourses({ per_page: 100 }, { query: { enabled: !editing && canCourse } });
  const instructors = useListInstructors({ per_page: 100 }, { query: { enabled: canInstructor } });
  const vehicles = useListVehicles({ per_page: 100 }, { query: { enabled: canVehicle } });
  const create = useCreateSchedule();
  const update = useUpdateSchedule();
  const lock = useRef(false);
  const pending = create.isPending || update.isPending;
  const [form, setForm] = useState({
    course_id: editing?.course_id ?? '',
    instructor_id: editing?.instructor_id ?? '',
    vehicle_id: editing?.vehicle_id ?? '',
    start_at: localDateTime(editing?.start_at),
    end_at: localDateTime(editing?.end_at),
  });
  const set = (key: keyof typeof form, value: string) => setForm((old) => ({ ...old, [key]: value }));
  const invalid = !form.course_id || !form.start_at ||
    (form.end_at !== '' && new Date(form.end_at) <= new Date(form.start_at));
  async function submit() {
    if (invalid || !canManage || pending || lock.current) return;
    lock.current = true;
    try {
      const start_at = new Date(form.start_at).toISOString();
      const end_at = form.end_at ? new Date(form.end_at).toISOString() : undefined;
      if (editing?.id) {
        await update.mutateAsync({ id: editing.id, data: {
          start_at,
          ...(end_at ? { end_at } : { clear_end_at: true }),
          ...(canInstructor ? form.instructor_id ? { instructor_id: form.instructor_id } : { clear_instructor: true } : {}),
          ...(canVehicle ? form.vehicle_id ? { vehicle_id: form.vehicle_id } : { clear_vehicle: true } : {}),
        } });
      } else {
        await create.mutateAsync({ data: { schedule_type: type, course_id: form.course_id, start_at,
          ...(end_at ? { end_at } : {}),
          ...(canInstructor && form.instructor_id ? { instructor_id: form.instructor_id } : {}),
          ...(canVehicle && form.vehicle_id ? { vehicle_id: form.vehicle_id } : {}),
        } });
      }
      await queryClient.invalidateQueries({ queryKey: ['/api/v1/schedules'] });
      if (editing?.id) await queryClient.invalidateQueries({ queryKey: [`/api/v1/schedules/${editing.id}`] });
      toast.success(editing ? 'Đã cập nhật ca học' : 'Đã tạo ca học. Mở danh sách học viên để phân công.');
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      lock.current = false;
    }
  }
  return <FormDialog open onOpenChange={(o) => !o && onClose()} pending={pending}
    title={editing ? 'Chỉnh sửa ca học' : 'Tạo ca học thủ công'}
    description="Lịch chỉ là kế hoạch; không tự động ghi nhận giờ học hoặc kết quả chính thức."
    footer={<><Button variant="outline" onClick={onClose} disabled={pending}>Quay lại</Button>
      <Button loading={pending} disabled={invalid || !canManage} onClick={() => void submit()}>Lưu ca học</Button></>}>
    <fieldset disabled={pending} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {!editing && <Field label="Khoá học" required><Select value={form.course_id} onChange={(e) => set('course_id', e.target.value)}>
        <option value="">— Chọn khoá —</option>
        {(courses.data?.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
      </Select></Field>}
      {canInstructor && <Field label="Giáo viên"><Select value={form.instructor_id} onChange={(e) => set('instructor_id', e.target.value)}>
        <option value="">— Chưa phân công —</option>
        {editing?.instructor_id && !instructors.data?.data?.some((i) => i.id === editing.instructor_id) &&
          <option value={editing.instructor_id}>Giáo viên hiện tại</option>}
        {(instructors.data?.data ?? []).map((i) => <option key={i.id} value={i.id}>{i.code} · {i.full_name}</option>)}
      </Select></Field>}
      {canVehicle && <Field label="Xe"><Select value={form.vehicle_id} onChange={(e) => set('vehicle_id', e.target.value)}>
        <option value="">— Chưa phân công —</option>
        {editing?.vehicle_id && !vehicles.data?.data?.some((v) => v.id === editing.vehicle_id) &&
          <option value={editing.vehicle_id}>Xe hiện tại</option>}
        {(vehicles.data?.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.plate_number}</option>)}
      </Select></Field>}
      <Field label="Bắt đầu" required><Input type="datetime-local" value={form.start_at} onChange={(e) => set('start_at', e.target.value)} /></Field>
      <Field label="Kết thúc" error={form.end_at && form.start_at && new Date(form.end_at) <= new Date(form.start_at) ? 'Phải sau giờ bắt đầu' : undefined}>
        <Input type="datetime-local" value={form.end_at} onChange={(e) => set('end_at', e.target.value)} />
      </Field>
    </fieldset>
    {(courses.isError || instructors.isError || vehicles.isError) && <p role="alert" className="mt-2 text-sm text-destructive">{getErrorMessage(courses.error ?? instructors.error ?? vehicles.error)}</p>}
  </FormDialog>;
}

// ---------- Participants dialog ----------

function ParticipantsDialog({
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

export default function SchedulesPage({ type }: { type: 'CABIN' | 'DAT' }) {
  const navigate = useNavigate();
  const title = type === 'CABIN' ? 'Lịch Cabin' : 'Lịch DAT';
  const permissions = useAuthStore((s) => s.permissions);
  const canManage = useScheduleManagement();
  const list = useServerList<Filters>({ perPage: 20 });
  const params = {
    page: list.page,
    per_page: list.perPage,
    ...(list.sort ? { sort: list.sort, order: list.order } : {}),
    course_id: list.filters.course_id,
    instructor_id: list.filters.instructor_id,
    vehicle_id: list.filters.vehicle_id,
    ...scheduleDateRange(list.filters.from, list.filters.to),
    schedule_type: type as ListSchedulesScheduleType,
  };
  const query = useListSchedules(params);
  const del = useDeleteSchedule();
  const updateSched = useUpdateSchedule();
  const [viewing, setViewing] = useState<Schedule | null>(null);
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Schedule | null>(null);
  const [editingMeta, setEditingMeta] = useState<Schedule | null>(null);
  const [machineNo, setMachineNo] = useState('');
  const [cabinShift, setCabinShift] = useState('');
  const [genOpen, setGenOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const courses = useListCourses({ per_page: 100 }, { query: { enabled: permissions.has('course:read') } });
  const instructors = useListInstructors({ per_page: 100 }, { query: { enabled: permissions.has('instructor:read') } });
  const vehicles = useListVehicles({ per_page: 100 }, { query: { enabled: permissions.has('vehicle:read') } });
  const courseName = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of courses.data?.data ?? []) if (c.id) m.set(c.id, c.code ?? c.id);
    return m;
  }, [courses.data]);
  const instructorName = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of instructors.data?.data ?? [])
      if (i.id) m.set(i.id, `${i.code ?? ''} ${i.full_name ?? ''}`.trim());
    return m;
  }, [instructors.data]);
  const vehicleName = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of vehicles.data?.data ?? []) if (v.id) m.set(v.id, v.plate_number ?? v.id);
    return m;
  }, [vehicles.data]);

  const onExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const csv = await exportSchedules({
        schedule_type: type,
        ...(list.filters.course_id ? { course_id: list.filters.course_id } : {}),
        ...(list.filters.instructor_id ? { instructor_id: list.filters.instructor_id } : {}),
        ...(list.filters.vehicle_id ? { vehicle_id: list.filters.vehicle_id } : {}),
        ...scheduleDateRange(list.filters.from, list.filters.to),
      });
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lich-${type.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất dữ liệu lịch (nội bộ)');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const copyZaloForSchedule = async (s: Schedule) => {
    try {
      const meta = (s.meta ?? {}) as Record<string, unknown>;
      const machine = meta.machine_no ? String(meta.machine_no) : '';
      const shift = meta.shift ? String(meta.shift) : '';
      let parts = s.participants ?? [];
      if (!parts.length && s.id) {
        const full = await getSchedule(s.id);
        parts = full.data?.participants ?? [];
      }
      const header =
        type === 'CABIN'
          ? `[LỊCH HỌC CABIN MÔ PHỎNG — ${courseName.get(s.course_id ?? '') ?? 'Khoá'}]`
          : `[LỊCH THỰC HÀNH DAT — ${courseName.get(s.course_id ?? '') ?? 'Khoá'}]`;
      const lines = [
        header,
        `• Thời gian: ${fmtDateTime(s.start_at)}${s.end_at ? ` → ${fmtDateTime(s.end_at)}` : ''}`,
        ...(shift ? [`• Ca học: ${shift}`] : []),
        ...(type === 'CABIN'
          ? [`• Máy Cabin: ${machine || 'Theo điều phối phòng máy'}`]
          : [`• Xe tập lái: ${s.vehicle_id ? (vehicleName.get(s.vehicle_id) ?? '—') : '—'}`]),
        `• Giáo viên phụ trách: ${s.instructor_id ? (instructorName.get(s.instructor_id) ?? '—') : '—'}`,
        `• Số lượng học viên: ${parts.length} HV`,
        'Vui lòng mang theo CCCD & Thẻ học viên có mặt trước 15 phút.',
      ];
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Đã sao chép tin nhắn lịch học để dán gửi Zalo');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns: ServerColumn<Schedule>[] = [
    {
      id: 'time',
      header: 'Thời gian',
      sortKey: 'start_at',
      cell: (s) => (
        <div>
          <p className="font-medium">{fmtDateTime(s.start_at)}</p>
          <p className="text-xs text-muted-foreground">
            {s.end_at ? `→ ${fmtDateTime(s.end_at)}` : 'Chưa có giờ kết thúc'}
          </p>
        </div>
      ),
    },
    {
      id: 'course',
      header: 'Khoá học',
      cell: (s) => courseName.get(s.course_id ?? '') ?? '—',
    },
    {
      id: 'instructor',
      header: 'Giáo viên',
      cell: (s) => (s.instructor_id ? instructorName.get(s.instructor_id) ?? '—' : '—'),
    },
    type === 'CABIN'
      ? {
          id: 'cabin_machine',
          header: 'Máy Cabin / Ca',
          cell: (s) => {
            const meta = (s.meta ?? {}) as Record<string, unknown>;
            const m = meta.machine_no ? `Máy ${String(meta.machine_no)}` : '';
            const sh = meta.shift ? String(meta.shift) : '';
            return m || sh ? (
              <span className="text-xs font-medium">{[m, sh].filter(Boolean).join(' · ')}</span>
            ) : (
              <span className="text-xs text-muted-foreground">Chưa gán máy</span>
            );
          },
        }
      : {
          id: 'vehicle',
          header: 'Xe',
          cell: (s) => (s.vehicle_id ? vehicleName.get(s.vehicle_id) ?? '—' : '—'),
        },
    {
      id: 'count',
      header: 'HV tham gia',
      cell: (s) => s.participants?.length ?? 0,
    },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: (s) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="ops-row-action"
            onClick={() => void copyZaloForSchedule(s)}
            title="Gửi Zalo"
            aria-label="Sao chép lịch gửi Zalo"
          >
            <Copy size={15} />
          </Button>
          {type === 'CABIN' && canManage && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="ops-row-action"
                title="Gán máy Cabin"
                aria-label="Gán máy Cabin"
                onClick={() => {
                  const meta = (s.meta ?? {}) as Record<string, unknown>;
                  setMachineNo(meta.machine_no ? String(meta.machine_no) : '');
                  setCabinShift(meta.shift ? String(meta.shift) : '');
                  setEditingMeta(s);
                }}
              >
                <Settings2 size={15} />
              </Button>
            </>
          )}
          <Button variant="ghost" size="icon" className="ops-row-action" onClick={() => setViewing(s)} title="Xem HV" aria-label="Xem HV">
            <Eye size={15} />
          </Button>
          {canManage && <>
            <Button variant="ghost" size="icon" className="ops-row-action" onClick={() => setEditing(s)} title="Sửa lịch" aria-label="Sửa lịch"><Pencil size={15} /></Button>
            <Button variant="ghost" size="icon" className="ops-row-action" onClick={() => setDeleting(s)} title="Huỷ lịch" aria-label="Huỷ lịch"><Trash2 size={15} /></Button>
          </>}
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Lịch thực hành — {title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lịch dự kiến — kết quả học thực tế ghi nhận qua trạng thái tham gia / import.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ImportDataButton kind={type === 'CABIN' ? 'cabin' : 'dat'} label={type === 'CABIN' ? 'Nhập kết quả Cabin' : 'Nhập kết quả DAT'} />
          {/* HDSD §14: "Bấm Sao chép sang Excel để gửi lịch cho giáo
              viên" — toàn bộ lịch theo bộ lọc hiện tại. */}
          <CopyTableButton
            label="Sao chép sang Excel"
            scope="filtered"
            headers={['Bắt đầu', 'Kết thúc', 'Khoá học', 'Giáo viên', 'Xe', 'HV tham gia']}
            rows={async () => {
              const { rows, truncated } = await fetchAllFiltered((p) =>
                listSchedules({
                  ...p,
                  schedule_type: type,
                  ...(list.filters.course_id ? { course_id: list.filters.course_id } : {}),
                  ...(list.filters.instructor_id
                    ? { instructor_id: list.filters.instructor_id }
                    : {}),
                  ...(list.filters.vehicle_id ? { vehicle_id: list.filters.vehicle_id } : {}),
                  ...scheduleDateRange(list.filters.from, list.filters.to),
                  sort: 'start_at',
                }),
              );
              if (truncated) {
                toast.warning('Lịch vượt 2.000 dòng — chỉ sao chép phần đầu, hãy lọc thêm.');
              }
              return rows.map((s) => [
                fmtDateTime(s.start_at),
                fmtDateTime(s.end_at),
                courseName.get(s.course_id ?? '') ?? '',
                s.instructor_id ? (instructorName.get(s.instructor_id) ?? '') : '',
                s.vehicle_id ? (vehicleName.get(s.vehicle_id) ?? '') : '',
                s.participants?.length ?? 0,
              ]);
            }}
          />
          <Button variant="outline" onClick={onExport} disabled={exporting}>
            <Download size={15} />
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </Button>
          {canManage && permissions.has('course:read') && <>
            <Button variant="outline" onClick={() => setEditing('new')}><Plus size={15} /> Tạo ca học</Button>
            <Button onClick={() => setGenOpen(true)}>
              <Wand2 size={15} />
              Sinh lịch {type === 'CABIN' ? 'cabin' : 'DAT'}
            </Button>
          </>}
        </div>
      </header>

      <Tabs
        label="Loại lịch thực hành"
        value={type}
        onChange={(next) => {
          if (next === type) return;
          navigate(adminPagePath(next === 'CABIN' ? 'cabins' : 'dat'));
        }}
        items={[
          { value: 'CABIN', label: 'Lịch học Cabin' },
          { value: 'DAT', label: 'Lịch học DAT' },
        ]}
      />

      <div className={cn(panel, 'grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-5')}>
        <Field label="Khoá học">
          <Select
            value={list.filters.course_id ?? ''}
            onChange={(e) => list.setFilter('course_id', e.target.value || undefined)}
          >
            <option value="">— Tất cả —</option>
            {(courses.data?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Giáo viên">
          <Select
            value={list.filters.instructor_id ?? ''}
            onChange={(e) => list.setFilter('instructor_id', e.target.value || undefined)}
          >
            <option value="">— Tất cả —</option>
            {(instructors.data?.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.code} · {i.full_name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Xe">
          <Select
            value={list.filters.vehicle_id ?? ''}
            onChange={(e) => list.setFilter('vehicle_id', e.target.value || undefined)}
          >
            <option value="">— Tất cả —</option>
            {(vehicles.data?.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_number}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Từ ngày">
          <CalendarDatePicker
            aria-label="Từ ngày"
            value={list.filters.from ?? ''}
            onValueChange={(v) => list.setFilter('from', v || undefined)}
          />
        </Field>
        <Field label="Đến ngày">
          <CalendarDatePicker
            aria-label="Đến ngày"
            value={list.filters.to ?? ''}
            onValueChange={(v) => list.setFilter('to', v || undefined)}
          />
        </Field>
      </div>

      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(s) => s.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Lọc theo các điều kiện phía trên"
        preferenceKey={`schedules-${type.toLowerCase()}`}
        filterKey={JSON.stringify(list.filters)}
        hideSearch
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />

      {genOpen && canManage && <PlanGeneratorDialog type={type} open onOpenChange={setGenOpen} />}
      {viewing && <ParticipantsDialog key={viewing.id} schedule={viewing} onClose={() => setViewing(null)} />}
      {editing && canManage && <ScheduleEditorDialog type={type} schedule={editing} onClose={() => setEditing(null)} />}
      {editingMeta && canManage && (
        <FormDialog
          open={!!editingMeta}
          onOpenChange={(o) => !o && setEditingMeta(null)}
          title="Gán số máy Cabin & ca học"
          description="Cập nhật máy Cabin mô phỏng và nhãn ca học để gửi lịch Zalo cho giáo viên & học viên."
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Số máy Cabin">
              <Input
                value={machineNo}
                maxLength={30}
                placeholder="VD: Cabin 01, Cabin 02..."
                onChange={(e) => setMachineNo(e.target.value)}
              />
            </Field>
            <Field label="Ca học">
              <Select value={cabinShift} onChange={(e) => setCabinShift(e.target.value)}>
                <option value="">— Tự động theo giờ —</option>
                <option value="Ca sáng (07:30 - 11:30)">Ca sáng (07:30 - 11:30)</option>
                <option value="Ca chiều (13:30 - 17:30)">Ca chiều (13:30 - 17:30)</option>
                <option value="Ca tối (18:00 - 21:00)">Ca tối (18:00 - 21:00)</option>
              </Select>
            </Field>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditingMeta(null)}>
              Đóng
            </Button>
            <Button
              disabled={updateSched.isPending}
              onClick={async () => {
                if (!editingMeta.id) return;
                try {
                  const nextMeta = {
                    ...(editingMeta.meta ?? {}),
                    machine_no: machineNo.trim() || undefined,
                    shift: cabinShift || undefined,
                  };
                  await updateSched.mutateAsync({
                    id: editingMeta.id,
                    data: { meta: nextMeta },
                  });
                  void queryClient.invalidateQueries({ queryKey: ['/api/v1/schedules'] });
                  toast.success('Đã cập nhật số máy Cabin & ca học');
                  setEditingMeta(null);
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
            >
              {updateSched.isPending ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </div>
        </FormDialog>
      )}
      <ConfirmDialog
        confirmLabel="Hủy lịch"
        tone="destructive"
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Huỷ lịch?"
        description="Huỷ lịch học này cùng danh sách học viên tham gia. Tiến độ đào tạo đã ghi nhận sẽ không bị ảnh hưởng."
        pending={del.isPending}
        onConfirm={async () => {
          if (!deleting?.id) return;
          try {
            await del.mutateAsync({ id: deleting.id });
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/schedules'] });
            setDeleting(null);
            toast.success('Đã huỷ lịch');
          } catch (err) {
            setDeleting(null);
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </section>
  );
}