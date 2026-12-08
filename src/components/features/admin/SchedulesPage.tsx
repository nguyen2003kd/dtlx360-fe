import { useMemo, useState } from 'react';
import { Copy, Download, Eye, Settings2, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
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
  useDeleteSchedule,
  useGetSchedule,
  useListSchedules,
  usePreviewCabinPlan,
  usePreviewDatPlan,
  useUpdateSchedule,
} from '@/api/endpoints/schedules/schedules';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListVehicles } from '@/api/endpoints/vehicles/vehicles';
import { useListEnrollments } from '@/api/endpoints/enrollments/enrollments';
import { useListStudents } from '@/api/endpoints/students/students';
import type {
  DatPlanRequest,
  ListSchedulesScheduleType,
  PlanDraft,
  PlanEntry,
  Schedule,
} from '@/api/models';
import { StatusBadge } from './common';
import { fmtDateTime } from './format';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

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
  const courses = useListCourses({ per_page: 100 });
  const instructors = useListInstructors({ per_page: 100 });
  const investors = useListInvestors({ per_page: 100 });
  const previewCabin = usePreviewCabinPlan();
  const previewDat = usePreviewDatPlan();
  const confirm = useConfirmPlan();
  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const params = () => ({
    start_date: form.start_date,
    session_hours: Number(form.session_hours),
    capacity: Number(form.capacity),
    sessions_per_day: Number(form.sessions_per_day),
    day_start_hour: Number(form.day_start_hour),
    day_end_hour: Number(form.day_end_hour),
    ...(type === 'CABIN' && form.instructor_id ? { instructor_id: form.instructor_id } : {}),
  });

  const onPreview = async () => {
    if (!form.course_id || !form.start_date) {
      toast.error('Chọn khoá học và ngày bắt đầu');
      return;
    }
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
    if (!draft?.entries?.length) return;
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
            <Input
              type="date"
              value={form.start_date}
              onChange={(e) => set('start_date', e.target.value)}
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
            <Field label="GV đầu mối (fallback)">
              <Select
                value={form.instructor_id}
                onChange={(e) => set('instructor_id', e.target.value)}
              >
                <option value="">— Tự nhóm theo GV phụ trách —</option>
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
              <Field label="Nhà đầu tư">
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
              </Field>
            </>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Tham số vận hành do người dùng nhập — giá trị chính thức chờ xác nhận (G2). Preview là
          lịch dự kiến, không ghi tiến độ học viên.
        </p>
        <div className="flex gap-2">
          <Button onClick={onPreview} disabled={pending}>
            {pending ? 'Đang sinh nháp...' : 'Xem nháp (preview)'}
          </Button>
          {draft && (
            <Button variant="outline" onClick={() => setDraft(null)}>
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
            <Button onClick={onConfirm} disabled={confirm.isPending || !draft.entries?.length}>
              {confirm.isPending ? 'Đang xếp lịch...' : `Xác nhận xếp ${checked.size} ca`}
            </Button>
          </div>
        )}
      </div>
    </FormDialog>
  );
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
  const enrollments = useListEnrollments(
    { course_id: schedule?.course_id, per_page: 200 },
    { query: { enabled: !!schedule?.course_id } },
  );
  const students = useListStudents(
    { per_page: 500 },
    { query: { enabled: !!schedule } },
  );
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
  return (
    <FormDialog
      open={!!schedule}
      onOpenChange={(o) => !o && onClose()}
      title="Học viên tham gia"
      className="max-w-2xl"
    >
      {detail.isPending ? (
        <Loading label="Đang tải danh sách..." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Học viên</th>
              <th className="p-2">Trạng thái</th>
              <th className="p-2">Kết quả ghi nhận</th>
            </tr>
          </thead>
          <tbody>
            {(participants ?? []).map((p) => (
              <tr key={p.id} className="border-b last:border-none">
                <td className="p-2">{codeOf.get(p.enrollment_id ?? '') ?? p.enrollment_id}</td>
                <td className="p-2">
                  <StatusBadge
                    label={PARTICIPANT_LABELS[p.status ?? ''] ?? p.status}
                    tone={PARTICIPANT_TONES[p.status ?? ''] ?? 'muted'}
                  />
                </td>
                <td className="p-2 text-xs text-muted-foreground">
                  {p.result_meta && Object.keys(p.result_meta).length
                    ? JSON.stringify(p.result_meta)
                    : '—'}
                </td>
              </tr>
            ))}
            {!participants?.length && (
              <tr>
                <td colSpan={3} className="p-3 text-center text-muted-foreground">
                  Chưa có học viên nào trong ca này.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </FormDialog>
  );
}

// ---------- Main page ----------

export default function SchedulesPage({ type }: { type: 'CABIN' | 'DAT' }) {
  const title = type === 'CABIN' ? 'Lịch Cabin' : 'Lịch DAT';
  const list = useServerList<Filters>({ perPage: 20 });
  const params = {
    page: list.page,
    per_page: list.perPage,
    ...(list.sort ? { sort: list.sort, order: list.order } : {}),
    ...(list.filters as Record<string, unknown>),
    schedule_type: type as ListSchedulesScheduleType,
  };
  const query = useListSchedules(params);
  const del = useDeleteSchedule();
  const updateSched = useUpdateSchedule();
  const [viewing, setViewing] = useState<Schedule | null>(null);
  const [deleting, setDeleting] = useState<Schedule | null>(null);
  const [editingMeta, setEditingMeta] = useState<Schedule | null>(null);
  const [machineNo, setMachineNo] = useState('');
  const [cabinShift, setCabinShift] = useState('');
  const [genOpen, setGenOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const courses = useListCourses({ per_page: 100 });
  const instructors = useListInstructors({ per_page: 100 });
  const vehicles = useListVehicles({ per_page: 100 });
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
        ...(list.filters.from ? { from: list.filters.from } : {}),
        ...(list.filters.to ? { to: list.filters.to } : {}),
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
      header: '',
      cell: (s) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            onClick={() => void copyZaloForSchedule(s)}
            title="Sao chép lịch gửi Zalo"
            aria-label="Sao chép lịch gửi Zalo"
          >
            <Copy size={15} />
          </Button>
          {type === 'CABIN' && (
            <Can permission="schedule:manage">
              <Button
                variant="ghost"
                title="Gán số máy Cabin & ca học"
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
            </Can>
          )}
          <Button variant="ghost" onClick={() => setViewing(s)} aria-label="Xem HV">
            <Eye size={15} />
          </Button>
          <Can permission="schedule:manage">
            <Button variant="ghost" onClick={() => setDeleting(s)} aria-label="Huỷ lịch">
              <Trash2 size={15} />
            </Button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lịch dự kiến — kết quả học thực tế ghi nhận qua trạng thái tham gia / import.
          </p>
        </div>
        <div className="flex gap-2">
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
                  ...(list.filters.from ? { from: list.filters.from } : {}),
                  ...(list.filters.to ? { to: list.filters.to } : {}),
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
          <Can permission="schedule:manage">
            <Button onClick={() => setGenOpen(true)}>
              <Wand2 size={15} />
              Sinh lịch {type === 'CABIN' ? 'cabin' : 'DAT'}
            </Button>
          </Can>
        </div>
      </header>

      <div className={cn(panel, 'flex flex-wrap items-end gap-3')}>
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
          <Input
            type="date"
            value={list.filters.from ?? ''}
            onChange={(e) => list.setFilter('from', e.target.value || undefined)}
          />
        </Field>
        <Field label="Đến ngày">
          <Input
            type="date"
            value={list.filters.to ?? ''}
            onChange={(e) => list.setFilter('to', e.target.value || undefined)}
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
        hideSearch
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />

      <PlanGeneratorDialog type={type} open={genOpen} onOpenChange={setGenOpen} />
      <ParticipantsDialog schedule={viewing} onClose={() => setViewing(null)} />
      {editingMeta && (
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
