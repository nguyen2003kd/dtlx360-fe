import { useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, FileDown, Pencil, Plus, Printer, Sparkles, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { Field, Input, Select } from '@/components/shared/Field';
import { FileDropzone } from '@/components/shared/FileDropzone';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { hasAnyPermission, hasPermission } from '@/auth/permissions';
import { useServerList } from '@/hooks/use-server-list';
import { applyServerValidation } from '@/lib/api-validation';
import { toApiError } from '@/lib/api-error';
import { getErrorMessage } from '@/utils/error';
import { printPages, printTableHtml } from '@/lib/print';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  useCreateCourse,
  useDeleteCourse,
  useGenerateTrainingPlan,
  useGetCourse,
  useGetCourseProgressStats,
  useListCourseProgress,
  useListCourses,
  useSetCourseTrainingPlan,
  useUpdateCourse,
} from '@/api/endpoints/courses/courses';
import {
  useConfirmC08Import,
  useConfirmDatImport,
  useConfirmTheoryImport,
  usePreviewC08Import,
  usePreviewDatImport,
  usePreviewTheoryImport,
  getImportTemplate,
} from '@/api/endpoints/imports/imports';
import {
  useConfirmQuotaAllocation,
  useListQuotaAllocations,
  usePreviewQuotaAllocation,
} from '@/api/endpoints/quota/quota';
import {
  exportReport1,
  useApproveReport1,
  useFileReport1,
  usePreviewReport1,
  useSubmitReport1,
} from '@/api/endpoints/report1/report1';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import type {
  Course,
  CreateCourseRequest,
  FacilityComparison,
  ImportReport,
  TrainingPlanStage,
  UpdateCourseRequest,
} from '@/api/models';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from './common';
import { DomainCell } from './ProgressDomains';
import { DOMAIN_ORDER, domainLabel, fmtDate } from './format';

const STAGE_LABELS: Record<string, string> = {
  THEORY: 'Lý thuyết',
  CABIN: 'Cabin',
  DAT: 'DAT đường trường',
  PRACTICE_YARD: 'Sa hình',
  GRADUATION: 'Xét tốt nghiệp',
};

const REPORT1_LABELS: Record<string, { label: string; tone: 'warn' | 'good' | 'muted' }> = {
  SUBMITTED: { label: 'Đã nộp', tone: 'warn' },
  APPROVED: { label: 'Đã duyệt nội bộ', tone: 'good' },
  FILED: { label: 'Đã gửi Sở', tone: 'good' },
};

const SNAPSHOT_FIELDS: Array<[string, string]> = [
  ['license_class', 'Hạng đào tạo'],
  ['duration_months', 'Thời lượng (tháng)'],
  ['total_hours', 'Tổng giờ'],
  ['theory_hours', 'Giờ lý thuyết'],
  ['practice_hours', 'Giờ thực hành'],
  ['cabin_hours', 'Giờ cabin'],
  ['dat_km', 'Km DAT'],
  ['dat_night_hours', 'Giờ DAT ban đêm'],
  ['dat_auto_hours', 'Giờ DAT số tự động'],
  ['passing_score', 'Điểm đạt'],
];

/** Snapshot semantics: `0` is a real value; a missing key means "chưa cấu hình". */
function SnapshotValue({ value }: { value: unknown }) {
  if (value === undefined || value === null)
    return <span className="text-xs text-amber-700">Chưa cấu hình</span>;
  return <span className="font-medium">{String(value)}</span>;
}

const formSchema = z
  .object({
    code: z.string().trim().min(1, 'Vui lòng nhập mã khoá').max(50),
    name: z.string().trim().min(1, 'Vui lòng nhập tên khoá').max(200),
    license_class: z.string().trim().min(1, 'Chọn hạng đào tạo').max(10),
    start_date: z.string(),
    end_date: z.string(),
    target_students: z.string(),
    status: z.enum(['OPEN', 'CLOSED']),
  })
  .refine(
    (v) => !v.start_date || !v.end_date || v.end_date >= v.start_date,
    { path: ['end_date'], message: 'Ngày bế giảng phải sau ngày khai giảng' },
  );
type FormValues = z.infer<typeof formSchema>;

/** License-class options = các hạng đã cấu hình trong `training.programs`. */
function useLicenseClasses(): string[] {
  const programs = useGetSetting('training.programs');
  return useMemo(() => {
    const value = programs.data?.data?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.keys(value as Record<string, unknown>).sort();
  }, [programs.data]);
}

function CourseFormDialog({
  course,
  onClose,
}: {
  course: Course | null | 'new';
  onClose: () => void;
}) {
  const isNew = course === 'new';
  const editing = isNew ? null : course;
  const classes = useLicenseClasses();
  const create = useCreateCourse();
  const update = useUpdateCourse();
  const pending = create.isPending || update.isPending;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: editing?.code ?? '',
      name: editing?.name ?? '',
      license_class: editing?.license_class ?? '',
      start_date: editing?.start_date?.slice(0, 10) ?? '',
      end_date: editing?.end_date?.slice(0, 10) ?? '',
      target_students: editing?.target_students ? String(editing.target_students) : '',
      status: editing?.status ?? 'OPEN',
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    const onError = (err: unknown) => {
      const apiErr = toApiError(err);
      if (apiErr.code === 'CONFLICT') {
        setError('code', { type: 'server', message: 'Mã khoá đã tồn tại.' });
        return;
      }
      const mapped = applyServerValidation(err, setError);
      if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
    };
    if (isNew) {
      const data: CreateCourseRequest = {
        code: values.code.trim(),
        name: values.name.trim(),
        license_class: values.license_class.trim(),
        ...(values.start_date ? { start_date: values.start_date } : {}),
        ...(values.end_date ? { end_date: values.end_date } : {}),
        ...(values.target_students ? { target_students: Number(values.target_students) } : {}),
      };
      create.mutate(
        { data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
            toast.success(`Đã tạo khoá ${values.code}`);
            onClose();
          },
          onError,
        },
      );
    } else if (editing?.id) {
      const data: UpdateCourseRequest = {
        name: values.name.trim(),
        license_class: values.license_class.trim(),
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        ...(values.target_students ? { target_students: Number(values.target_students) } : {}),
        status: values.status,
      };
      update.mutate(
        { id: editing.id, data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
            toast.success('Đã cập nhật khoá học');
            onClose();
          },
          onError,
        },
      );
    }
  });

  return (
    <FormDialog
      open={course !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={isNew ? 'Thêm khoá học' : `Sửa khoá ${editing?.code ?? ''}`}
      description={
        isNew
          ? 'Định mức giờ học và quãng đường sẽ được áp dụng cố định vào khoá theo hạng xe tại thời điểm tạo.'
          : 'Định mức đào tạo của khoá đã được cố định — việc đổi thông tin không ghi đè định mức ban đầu.'
      }
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mã khoá" required={isNew} error={errors.code?.message}>
            <Input disabled={!isNew} placeholder="K-B2-2026-01" {...register('code')} />
          </Field>
          <Field label="Tên khoá" required error={errors.name?.message}>
            <Input {...register('name')} />
          </Field>
          <Field
            label="Hạng đào tạo"
            required
            error={errors.license_class?.message}
            hint={
              classes.length
                ? 'Mã hạng lấy từ cấu hình chương trình đào tạo (B số sàn / B số tự động / C1… tuỳ cấu hình trung tâm).'
                : 'Chưa có hạng đào tạo trong mục Cài đặt — nhập mã hạng thủ công.'
            }
          >
            {classes.length ? (
              <Select {...register('license_class')}>
                <option value="">Chọn hạng</option>
                {classes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            ) : (
              <Input placeholder="B2" {...register('license_class')} />
            )}
          </Field>
          <Field label="Chỉ tiêu học viên" error={errors.target_students?.message}>
            <Input type="number" min={1} {...register('target_students')} />
          </Field>
          <Field label="Ngày khai giảng" error={errors.start_date?.message}>
            <Input type="date" {...register('start_date')} />
          </Field>
          <Field label="Ngày bế giảng" error={errors.end_date?.message}>
            <Input type="date" {...register('end_date')} />
          </Field>
          {!isNew && (
            <Field label="Trạng thái khoá" error={errors.status?.message}>
              <Select {...register('status')}>
                <option value="OPEN">Đang mở</option>
                <option value="CLOSED">Đã đóng</option>
              </Select>
            </Field>
          )}
        </div>
        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? 'Đang lưu...' : isNew ? 'Tạo khoá' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function StageTable({ stages }: { stages: TrainingPlanStage[] }) {
  if (!stages.length) return <EmptyState title="Chưa có kế hoạch đào tạo" />;
  return (
    <div className="ops-table-scroll">
      <table>
        <thead>
          <tr>
            <th>Giai đoạn</th>
            <th>Giờ</th>
            <th>Km</th>
            <th>Ban đêm</th>
            <th>Số tự động</th>
            <th>Từ ngày</th>
            <th>Đến ngày</th>
            <th>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((s, i) => (
            <tr key={i}>
              <td className="font-medium">{STAGE_LABELS[s.type] ?? s.type}</td>
              <td>{s.hours ?? '—'}</td>
              <td>{s.km ?? '—'}</td>
              <td>{s.night_hours ?? '—'}</td>
              <td>{s.auto_hours ?? '—'}</td>
              <td>{fmtDate(s.start_at)}</td>
              <td>{fmtDate(s.end_at)}</td>
              <td className="text-muted-foreground">{s.note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tab Kế hoạch đào tạo — sinh nháp từ snapshot → chỉnh sửa → lưu. */
function PlanTab({ course }: { course: Course }) {
  const courseId = course.id ?? '';
  const setPlan = useSetCourseTrainingPlan();
  const [wantDraft, setWantDraft] = useState(false);
  const draft = useGenerateTrainingPlan(courseId, {
    query: { enabled: wantDraft, staleTime: 0, retry: false },
  });
  const [edited, setEdited] = useState<TrainingPlanStage[] | null>(null);
  const canManage = hasPermission(useAuthStore((s) => s.permissions), 'course:manage');

  const draftData = draft.data?.data;
  const stages = edited ?? course.training_plan?.stages ?? [];

  const generateError = draft.isError ? toApiError(draft.error) : null;

  const savePlan = () => {
    if (!edited || setPlan.isPending) return;
    setPlan.mutate(
      { id: courseId, data: { stages: edited } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
          setEdited(null);
          setWantDraft(false);
          toast.success('Đã lưu kế hoạch đào tạo');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Tạo kế hoạch giảng dạy dự kiến dựa trên định mức của khóa học — chỉ ghi nhận chính thức khi bạn bấm Lưu.
        </p>
        <Can permission="course:manage">
          <Button
            variant="outline"
            disabled={draft.isFetching}
            onClick={() => {
              setWantDraft(true);
              if (wantDraft) void draft.refetch();
            }}
          >
            <Sparkles className="h-4 w-4" />
            {draft.isFetching ? 'Đang sinh...' : 'Sinh nháp từ định mức'}
          </Button>
        </Can>
      </div>

      {generateError && (
        <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
          {generateError.code === 'CONFIGURATION_REQUIRED'
            ? 'Thiếu cấu hình số giờ lý thuyết bắt buộc. Vui lòng bổ sung tại Cài đặt → Định mức chương trình rồi tạo lại.'
            : generateError.message}
        </p>
      )}

      {draftData && (
        <div className="rounded-md border border-amber-200 bg-amber-50/50 p-3 text-sm">
          <p className="font-medium">
            Bản nháp vừa tạo{draftData.partial ? ' — THIẾU DỮ LIỆU ĐỊNH MỨC' : ''}
          </p>
          {!!draftData.missing?.length && (
            <p className="mt-1 text-amber-800">
              Định mức còn thiếu: {draftData.missing.join(', ')} — bổ sung trong Cài đặt → Định mức
              chương trình (áp dụng cho các khoá tạo mới về sau).
            </p>
          )}
          <p className="mt-1">
            Bế giảng dự kiến: <b>{fmtDate(draftData.expected_end_date)}</b>
            {draftData.expected_end_date ? '' : ' (thiếu duration_months hoặc ngày khai giảng)'}
          </p>
          <Can permission="course:manage">
            <Button
              className="mt-2"
              variant="outline"
              onClick={() => setEdited(draftData.stages ?? [])}
            >
              Nạp nháp để chỉnh sửa
            </Button>
          </Can>
        </div>
      )}

      {edited ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">Chỉnh sửa nháp (chưa lưu)</p>
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Giai đoạn</th>
                  <th>Giờ</th>
                  <th>Km</th>
                  <th>Ban đêm</th>
                  <th>Số tự động</th>
                  <th>Từ ngày</th>
                  <th>Đến ngày</th>
                </tr>
              </thead>
              <tbody>
                {edited.map((s, i) => (
                  <tr key={i}>
                    <td className="font-medium">{STAGE_LABELS[s.type] ?? s.type}</td>
                    {(['hours', 'km', 'night_hours', 'auto_hours'] as const).map((k) => (
                      <td key={k}>
                        <Input
                          type="number"
                          min={0}
                          className="w-20"
                          value={s[k] ?? ''}
                          onChange={(e) =>
                            setEdited((cur) =>
                              (cur ?? []).map((x, j) =>
                                j === i
                                  ? {
                                      ...x,
                                      [k]:
                                        e.target.value === ''
                                          ? undefined
                                          : Number(e.target.value),
                                    }
                                  : x,
                              ),
                            )
                          }
                        />
                      </td>
                    ))}
                    {(['start_at', 'end_at'] as const).map((k) => (
                      <td key={k}>
                        <Input
                          type="date"
                          className="w-36"
                          value={s[k] ?? ''}
                          onChange={(e) =>
                            setEdited((cur) =>
                              (cur ?? []).map((x, j) =>
                                j === i ? { ...x, [k]: e.target.value || undefined } : x,
                              ),
                            )
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <Button onClick={savePlan} disabled={setPlan.isPending || !canManage}>
              {setPlan.isPending ? 'Đang lưu...' : 'Lưu kế hoạch'}
            </Button>
            <Button variant="outline" onClick={() => setEdited(null)}>
              Huỷ chỉnh sửa
            </Button>
          </div>
        </div>
      ) : (
        <StageTable stages={stages} />
      )}
    </div>
  );
}

/** Tab Phân bổ lưu lượng — preview (hệ số quota.config) → confirm. */
/** [Alignment-02 §6/HDSD Hình 18 tr.23] Đối chiếu lưu lượng với CSVC:
 *  capacity = min(phòng LT×500, phòng kỹ thuật×500, sân tập×1.000).
 *  Thiếu khai báo → CONFIGURATION_REQUIRED, không tự suy diễn. */
function FacilityComparePanel({
  facility,
}: {
  facility?: FacilityComparison | null;
}) {
  if (!facility) return null;
  return (
    <div className="rounded-md border p-3 space-y-1.5">
      <h4 className="text-sm font-semibold">
        Đối chiếu lưu lượng với cơ sở vật chất
      </h4>
      <p className="text-xs text-muted-foreground">
        Năng lực = min(phòng lý thuyết × 500, phòng kỹ thuật ô tô ×
        500, sân tập lái ô tô × 1.000) — theo công thức nêu trong tài
        liệu (đ.c k.1 Đ.9 / đ.b k.3 Đ.9).
      </p>
      {facility.configured ? (
        <div className="flex flex-wrap gap-4 text-sm">
          <span>
            Phòng LT: <b>{facility.theory_rooms}</b>
          </span>
          <span>
            Phòng kỹ thuật: <b>{facility.tech_rooms}</b>
          </span>
          <span>
            Sân tập: <b>{facility.yards}</b>
          </span>
          <span>
            Được phép: <b>{facility.capacity}</b>
          </span>
          <span>
            Đang đào tạo: <b>{facility.in_training ?? 0}</b>
          </span>
          {facility.capacity != null &&
            (facility.in_training ?? 0) > facility.capacity && (
              <StatusBadge
                label="Vượt năng lực CSVC đã khai báo"
                tone="warn"
              />
            )}
        </div>
      ) : (
        <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">
          Chưa khai báo đủ 3 chỉ số CSVC trong <code>quota.config</code>{' '}
          (Cài đặt → Lưu lượng) — CONFIGURATION_REQUIRED, hệ thống
          không tự suy diễn năng lực.
        </p>
      )}
    </div>
  );
}

export function QuotaTab({ course }: { course: Course }) {
  const courseId = course.id ?? '';
  const permissions = useAuthStore((s) => s.permissions);
  const canLock = hasPermission(permissions, 'quota:lock');
  const canManage = hasPermission(permissions, 'course:manage');
  const preview = usePreviewQuotaAllocation(courseId, {
    query: { enabled: !course.quota_locked, retry: false },
  });
  const locked = useListQuotaAllocations(courseId, {
    query: { enabled: !!course.quota_locked },
  });
  const confirm = useConfirmQuotaAllocation();
  const updateCourse = useUpdateCourse();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // ORM-040 ([D] §10) — nhập "Số học viên của khoá" ngay trên
  // trang phân bổ (trước khi chốt).
  const [targetInput, setTargetInput] = useState(
    course.target_students != null ? String(course.target_students) : '',
  );
  const p = preview.data?.data;

  if (course.quota_locked) {
    const rows = locked.data?.data ?? [];
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label="Đã chốt lưu lượng" tone="good" />
          {/* HDSD §10: "Bấm Sao chép bảng để gửi cho các nhà đầu tư." */}
          <CopyTableButton
            label="Sao chép bảng"
            scope="filtered"
            headers={[
              'Nhà đầu tư',
              'Điểm',
              'Phần lẻ khoá trước',
              'Được nộp',
              'Đã nộp',
              'Phần lẻ chuyển khoá sau',
              'Tình trạng',
            ]}
            rows={() =>
              rows.map((r) => [
                r.investor_code || r.investor_id || '',
                r.points ?? '',
                r.prev_remainder ?? '',
                r.allocated_slots ?? '',
                r.submitted_slots ?? '',
                r.next_remainder ?? '',
                (r.submitted_slots ?? 0) >= (r.allocated_slots ?? 0) &&
                (r.allocated_slots ?? 0) > 0
                  ? 'Đã đủ'
                  : 'Còn nhận',
              ])
            }
          />
        </div>
        {locked.isPending ? (
          <Loading label="Đang tải phân bổ..." />
        ) : (
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nhà đầu tư</th>
                  <th>Điểm</th>
                  <th>Phần lẻ trước</th>
                  <th>Được nộp</th>
                  <th>Đã nộp</th>
                  <th>Phần lẻ sau</th>
                  <th>Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">
                      {r.investor_code || r.investor_id}
                    </td>
                    <td>{r.points}</td>
                    <td>{r.prev_remainder}</td>
                    <td>{r.allocated_slots}</td>
                    <td>{r.submitted_slots}</td>
                    <td>{r.next_remainder}</td>
                    <td>
                      {(r.submitted_slots ?? 0) >= (r.allocated_slots ?? 0) &&
                      (r.allocated_slots ?? 0) > 0 ? (
                        <StatusBadge label="Đã đủ" tone="good" />
                      ) : (
                        <StatusBadge label="Còn nhận" tone="warn" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Phân bổ đã chốt là bất biến — không chỉnh sửa số liệu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {preview.isPending && <Loading label="Đang tính preview..." />}
      {preview.isError && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
          {getErrorMessage(preview.error)}
        </p>
      )}
      {p && (
        <>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <span className="flex items-center gap-2">
              Số học viên của khoá:
              <Input
                type="number"
                min={1}
                className="h-8 w-24"
                value={targetInput}
                disabled={!canManage || updateCourse.isPending}
                onChange={(e) => setTargetInput(e.target.value)}
                aria-label="Số học viên của khoá"
              />
              {canManage && (
                <Button
                  variant="outline"
                  disabled={
                    updateCourse.isPending ||
                    !Number.isInteger(Number(targetInput)) ||
                    Number(targetInput) < 1
                  }
                  onClick={() =>
                    updateCourse.mutate(
                      {
                        id: courseId,
                        data: { target_students: Number(targetInput) },
                      },
                      {
                        onSuccess: () => {
                          toast.success('Đã cập nhật số học viên của khoá');
                          void queryClient.invalidateQueries({
                            queryKey: [`/api/v1/courses/${courseId}`],
                          });
                          void queryClient.invalidateQueries({
                            queryKey: [
                              `/api/v1/courses/${courseId}/quota-allocation/preview`,
                            ],
                          });
                        },
                        onError: (err) => toast.error(getErrorMessage(err)),
                      },
                    )
                  }
                >
                  Lưu
                </Button>
              )}
            </span>
            <span>
              Tổng điểm đủ điều kiện: <b>{p.total_points ?? 0}</b>
            </span>
            <span>
              Lưu lượng được phép:{' '}
              {p.coefficients_configured ? <b>{p.total_points_value ?? 0}</b> : '—'}
            </span>
            <span>
              Trần Sở cấp:{' '}
              {p.dept_max_quota != null ? <b>{p.dept_max_quota}</b> : 'Chưa cấu hình'}
            </span>
          </div>
          {!p.coefficients_configured && (
            <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              Chưa cấu hình hệ số lưu lượng cho hạng <b>{course.license_class}</b> trong{' '}
              <code>quota.config</code> — hệ thống KHÔNG tự giả lập hệ số. Phân bổ chỉ tiêu vẫn
              tính theo điểm đủ điều kiện; đối chiếu lưu lượng Sở chờ G1.
            </p>
          )}
          {p.exceeds_dept_quota && (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-amber-800">
              Chỉ tiêu khoá vượt lưu lượng đủ điều kiện ({p.total_points_value}) — kiểm tra lại
              nguồn lực trước khi chốt.
            </p>
          )}
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nhà đầu tư</th>
                  <th>Điểm</th>
                  <th>Hệ số</th>
                  <th>Số tính ra</th>
                  <th>Phần lẻ trước</th>
                  <th>Được nộp</th>
                  <th>Đã nộp</th>
                  <th>Phần lẻ sau</th>
                  <th>Tình trạng</th>
                </tr>
              </thead>
              <tbody>
                {(p.allocations ?? []).map((a) => (
                  <tr key={a.investor_id}>
                    <td className="font-medium">
                      {a.code || a.investor_id}
                      {a.full_name ? ` — ${a.full_name}` : ''}
                    </td>
                    <td>{a.points}</td>
                    <td>{a.coefficient ?? '—'}</td>
                    <td>{a.share_raw?.toFixed(2)}</td>
                    <td>{a.prev_remainder}</td>
                    <td className="font-semibold">{a.allocated_slots}</td>
                    {/* ORM-041 ([D] §10) — Đã nộp + Tình trạng. */}
                    <td>{a.submitted_slots ?? 0}</td>
                    <td>{a.next_remainder}</td>
                    <td>
                      {(a.submitted_slots ?? 0) >= (a.allocated_slots ?? 0) &&
                      (a.allocated_slots ?? 0) > 0 ? (
                        <StatusBadge label="Đã đủ" tone="good" />
                      ) : (
                        <StatusBadge label="Còn nhận" tone="warn" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <FacilityComparePanel facility={p.facility} />
          <div className="flex items-center gap-2">
            {/* HDSD §10: "Bấm Sao chép bảng để gửi cho các nhà đầu tư." */}
            <CopyTableButton
              label="Sao chép bảng"
              scope="page"
              headers={[
                'Nhà đầu tư',
                'Điểm',
                'Hệ số',
                'Số tính ra',
                'Phần lẻ khoá trước',
                'Được nộp',
                'Đã nộp',
                'Phần lẻ chuyển khoá sau',
                'Tình trạng',
              ]}
              rows={() =>
                (p.allocations ?? []).map((a) => [
                  `${a.code || a.investor_id}${a.full_name ? ` — ${a.full_name}` : ''}`,
                  a.points ?? '',
                  a.coefficient ?? '',
                  a.share_raw?.toFixed(2) ?? '',
                  a.prev_remainder ?? '',
                  a.allocated_slots ?? '',
                  a.submitted_slots ?? 0,
                  a.next_remainder ?? '',
                  (a.submitted_slots ?? 0) >= (a.allocated_slots ?? 0) &&
                    (a.allocated_slots ?? 0) > 0
                    ? 'Đã đủ'
                    : 'Còn nhận',
                ])
              }
            />
            {canLock && (
              <Button
                variant="warning"
                onClick={() => setConfirmOpen(true)}
                loading={confirm.isPending}
              >
                Chốt phân bổ
              </Button>
            )}
            <Button variant="outline" onClick={() => preview.refetch()}>
              Tính lại
            </Button>
          </div>
          <ConfirmDialog
            confirmLabel="Chốt phân bổ"
            tone="warning"
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Chốt phân bổ lưu lượng?"
            description="Hệ thống kiểm tra lại toàn bộ điểm năng lực tại thời điểm chốt — nếu nguồn lực xe/giáo viên đã thay đổi so với bản xem trước thì cần tính lại. Sau khi chốt sẽ không thể hoàn tác."
            pending={confirm.isPending}
            onConfirm={async () => {
              try {
                await confirm.mutateAsync({
                  id: courseId,
                  data: {
                    expected_total_points: p.total_points,
                    preview_hash: p.preview_hash,
                  },
                });
                void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
                setConfirmOpen(false);
                toast.success('Đã chốt phân bổ');
              } catch (err) {
                setConfirmOpen(false);
                toast.error(getErrorMessage(err));
              }
            }}
          />
        </>
      )}
    </div>
  );
}

/** Tab Báo cáo 1 — preview đầy đủ + submit/approve/file + export CSV. */
function Report1Tab({ course }: { course: Course }) {
  const courseId = course.id ?? '';
  const permissions = useAuthStore((s) => s.permissions);
  const canSubmit = hasAnyPermission(permissions, ['enrollment:write', 'report:approve']);
  const canApprove = hasPermission(permissions, 'report:approve');
  const q = usePreviewReport1(courseId);
  const submit = useSubmitReport1();
  const approve = useApproveReport1();
  const file = useFileReport1();
  const [action, setAction] = useState<'submit' | 'approve' | 'file' | null>(null);
  const [exporting, setExporting] = useState(false);
  const pending = submit.isPending || approve.isPending || file.isPending;

  const run = async (kind: 'submit' | 'approve' | 'file') => {
    try {
      if (kind === 'submit') await submit.mutateAsync({ id: courseId });
      else if (kind === 'approve') await approve.mutateAsync({ id: courseId });
      else await file.mutateAsync({ id: courseId });
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
      setAction(null);
      toast.success(
        kind === 'submit'
          ? 'Đã nộp Báo cáo 1 (hồ sơ đủ điều kiện chuyển sang bước 2)'
          : kind === 'approve'
            ? 'Đã duyệt nội bộ Báo cáo 1'
            : 'Đã ghi nhận gửi Sở',
      );
    } catch (err) {
      setAction(null);
      toast.error(getErrorMessage(err));
    }
  };

  const onExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const csv = await exportReport1(courseId);
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-1-${course.code ?? courseId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất dữ liệu báo cáo (nội bộ)');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  if (q.isPending) return <Loading label="Đang tải báo cáo..." />;
  if (q.isError)
    return (
      <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const d = q.data?.data;
  if (!d) return <EmptyState />;

  const status = d.status ?? undefined;
  const badge = status ? REPORT1_LABELS[status] : undefined;
  const center = (d.center ?? {}) as Record<string, unknown>;
  const stages = d.training_plan?.stages ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge
            label={badge?.label ?? 'Chưa lập'}
            tone={badge?.tone ?? 'muted'}
          />
          {d.submitted_at && (
            <span className="text-muted-foreground">
              Nộp lúc {new Date(d.submitted_at).toLocaleString('vi-VN')}
            </span>
          )}
          {d.exceeds_target && (
            <StatusBadge label="Vượt chỉ tiêu khoá" tone="warn" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {/* HDSD §9.2: "Kiểm tra, bấm In hoặc Sao chép sang Excel." */}
          <CopyTableButton
            label="Sao chép sang Excel"
            scope="filtered"
            headers={[
              'Mã HV',
              'Họ tên',
              'CCCD',
              'Năm sinh',
              'Nhà đầu tư',
              'Giáo viên',
              'Xe',
              'Khám SK',
              'Hồ sơ',
            ]}
            rows={() =>
              (d.students ?? []).map((s) => [
                s.student_code ?? '',
                s.full_name ?? '',
                s.cccd_number ?? '',
                s.birth_year ?? '',
                s.investor_code ?? s.investor_name ?? '',
                s.instructor_name ?? '',
                s.vehicle_plate ?? '',
                fmtDate(s.health_check_date),
                s.complete ? 'Đủ' : `Thiếu ${(s.missing ?? []).join('; ')}`,
              ])
            }
          />
          <Button
            variant="outline"
            onClick={() =>
              void printPages(
                printTableHtml({
                  title: `Danh sách học viên — ${d.course?.name ?? course.code ?? ''}`,
                  subtitle: `Báo cáo 1 · ${d.total_students ?? 0} hồ sơ · In lúc ${new Date().toLocaleString('vi-VN')}`,
                  headers: [
                    'Mã HV',
                    'Họ tên',
                    'CCCD',
                    'Năm sinh',
                    'Nhà đầu tư',
                    'Giáo viên',
                    'Xe',
                    'Khám SK',
                    'Hồ sơ',
                  ],
                  rows: (d.students ?? []).map((s) => [
                    s.student_code ?? '',
                    s.full_name ?? '',
                    s.cccd_number ?? '',
                    s.birth_year ?? '',
                    s.investor_code ?? s.investor_name ?? '',
                    s.instructor_name ?? '',
                    s.vehicle_plate ?? '',
                    fmtDate(s.health_check_date),
                    s.complete ? 'Đủ' : `Thiếu ${(s.missing ?? []).join('; ')}`,
                  ]),
                  draftNote: 'Bản in nội bộ — dữ liệu chuẩn bị cho mẫu 02, không phải phôi của Sở.',
                }),
              )
            }
          >
            <Printer className="h-4 w-4" />
            In danh sách HV
          </Button>
          {/* HDSD §9.2: "Bấm Sổ phân công GV, xe để in sổ phân công giáo viên, xe của khoá." */}
          <Button
            variant="outline"
            disabled={!d.instructors?.length}
            onClick={() =>
              void printPages(
                printTableHtml({
                  title: `Sổ phân công giáo viên — xe · ${d.course?.name ?? course.code ?? ''}`,
                  subtitle: `In lúc ${new Date().toLocaleString('vi-VN')}`,
                  headers: ['Mã GV', 'Họ tên', 'Loại', 'Xe', 'HV phụ trách', 'Đầu mối'],
                  rows: (d.instructors ?? []).map((i) => [
                    i.code ?? '',
                    i.full_name ?? '',
                    i.instructor_type ?? '',
                    i.vehicle_plate ?? '',
                    i.assigned_count ?? 0,
                    i.contact_count ?? 0,
                  ]),
                  draftNote: 'Bản in nội bộ — sổ phân công GV/xe của khoá.',
                }),
              )
            }
          >
            <Printer className="h-4 w-4" />
            In sổ phân công GV, xe
          </Button>
          <Button variant="outline" onClick={onExport} disabled={exporting}>
            <FileDown className="h-4 w-4" />
            {exporting ? 'Đang xuất...' : 'Xuất CSV (nội bộ)'}
          </Button>
          {canSubmit && !status && (
            <Button onClick={() => setAction('submit')} disabled={pending}>
              Nộp báo cáo 1
            </Button>
          )}
          {canApprove && status === 'SUBMITTED' && (
            <Button variant="success" onClick={() => setAction('approve')} disabled={pending}>
              Duyệt nội bộ
            </Button>
          )}
          {canApprove && status === 'APPROVED' && (
            <Button onClick={() => setAction('file')} disabled={pending}>
              Ghi nhận đã gửi Sở
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Dữ liệu chuẩn bị cho mẫu 01/02/03 + sổ phân công — KHÔNG phải biểu mẫu chính thức của
        Sở; "Ghi nhận đã gửi Sở" chỉ xác nhận thủ công, không kết nối hệ thống Sở.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border p-3 text-sm">
          <h3 className="mb-2 font-semibold">Khoá học</h3>
          <p>
            {d.course?.name} — hạng {d.course?.license_class} · {d.total_students} hồ sơ (
            <span className="text-emerald-700">{d.complete_count} đủ</span> ·{' '}
            <span className="text-amber-700">{d.incomplete_count} thiếu</span>) / chỉ tiêu{' '}
            {d.course?.target_students ?? '—'}
          </p>
          <p className="text-muted-foreground">
            {fmtDate(d.course?.start_date)} → {fmtDate(d.course?.end_date)}
          </p>
        </div>
        <div className="rounded-md border p-3 text-sm">
          <h3 className="mb-2 font-semibold">Trung tâm</h3>
          {Object.keys(center).length ? (
            <p>
              {String(center.name ?? '—')} · {String(center.address ?? '')}
            </p>
          ) : (
            <p className="text-amber-700">Chưa cấu hình center.info</p>
          )}
        </div>
      </div>

      {!!stages.length && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Kế hoạch đào tạo</h3>
          <StageTable stages={stages} />
        </div>
      )}

      {!!d.quota_check?.length && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Đối chiếu lưu lượng từng nhà đầu tư</h3>
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nhà đầu tư</th>
                  <th>Được nộp</th>
                  <th>Đã nộp (chốt)</th>
                  <th>Hồ sơ thực</th>
                </tr>
              </thead>
              <tbody>
                {d.quota_check.map((r) => (
                  <tr key={r.investor_id}>
                    <td className="font-medium">{r.code || r.investor_id}</td>
                    <td>{r.allocated_slots}</td>
                    <td>{r.submitted_slots}</td>
                    <td
                      className={cn(
                        (r.enrolled ?? 0) > (r.allocated_slots ?? 0) && 'font-semibold text-red-600',
                      )}
                    >
                      {r.enrolled}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!!d.instructors?.length && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">
            Giáo viên của khóa + lịch sử vào/ra ({d.instructors.length})
          </h3>
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Mã GV</th>
                  <th>Họ tên</th>
                  <th>Loại</th>
                  <th>Trạng thái</th>
                  <th>Xe</th>
                  <th>HV phụ trách</th>
                  <th>Đầu mối</th>
                  <th>Vào/ra</th>
                </tr>
              </thead>
              <tbody>
                {d.instructors.map((i) => {
                  const hist = i.history ?? [];
                  const last = hist[hist.length - 1];
                  return (
                    <tr key={i.instructor_id}>
                      <td className="font-medium">{i.code}</td>
                      <td>{i.full_name}</td>
                      <td>{i.instructor_type ?? '—'}</td>
                      <td>
                        <StatusBadge
                          label={i.status === 'ACTIVE' ? 'Đang làm' : 'Nghỉ'}
                          tone={i.status === 'ACTIVE' ? 'good' : 'muted'}
                        />
                      </td>
                      <td>{i.vehicle_plate ?? '—'}</td>
                      <td>{i.assigned_count ?? 0}</td>
                      <td>{i.contact_count ?? 0}</td>
                      <td
                        title={hist
                          .map(
                            (h) =>
                              `${h.to === 'ACTIVE' ? 'Vào' : 'Ra'} ${fmtDate(h.at)}${h.note ? ` — ${h.note}` : ''}`,
                          )
                          .join('\n')}
                      >
                        {hist.length === 0
                          ? '—'
                          : `${hist.length} sự kiện${last ? ` · gần nhất: ${last.to === 'ACTIVE' ? 'Vào' : 'Ra'} ${fmtDate(last.at)}` : ''}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold">
          Danh sách học viên + sổ phân công ({d.students?.length ?? 0})
        </h3>
        <div className="ops-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mã HV</th>
                <th>Họ tên</th>
                <th>CCCD</th>
                <th>Năm sinh</th>
                <th>Nhà đầu tư</th>
                <th>Giáo viên</th>
                <th>Xe</th>
                <th>Khám SK</th>
                <th>Hồ sơ</th>
              </tr>
            </thead>
            <tbody>
              {(d.students ?? []).map((s) => (
                <tr key={s.enrollment_id}>
                  <td className="font-medium">{s.student_code}</td>
                  <td>{s.full_name}</td>
                  <td>{s.cccd_number ?? '—'}</td>
                  <td>{s.birth_year ?? '—'}</td>
                  <td>{s.investor_code ?? s.investor_name ?? '—'}</td>
                  <td>{s.instructor_name ?? '—'}</td>
                  <td>{s.vehicle_plate ?? '—'}</td>
                  <td>{fmtDate(s.health_check_date)}</td>
                  <td>
                    {s.complete ? (
                      <StatusBadge label="Đủ" tone="good" />
                    ) : (
                      <span title={(s.missing ?? []).join(', ')}>
                        <StatusBadge
                          label={`Thiếu ${s.missing?.length ?? 0}`}
                          tone="warn"
                        />
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        confirmLabel={
          action === 'submit'
            ? 'Nộp Báo cáo 1'
            : action === 'approve'
              ? 'Duyệt nội bộ'
              : 'Ghi nhận đã gửi Sở'
        }
        tone={action === 'approve' ? 'success' : 'warning'}
        open={action !== null}
        onOpenChange={(o) => !o && setAction(null)}
        title={
          action === 'submit'
            ? 'Nộp Báo cáo 1?'
            : action === 'approve'
              ? 'Duyệt nội bộ Báo cáo 1?'
              : 'Ghi nhận đã gửi Sở?'
        }
        description={
          action === 'submit'
            ? 'Xác nhận nộp Báo cáo 1 và chuyển các học viên đủ điều kiện sang bước 2.'
            : action === 'approve'
              ? 'Phê duyệt nội bộ — chưa gửi Sở.'
              : 'Chỉ ghi nhận thủ công — hệ thống không gửi dữ liệu đến Sở.'
        }
        pending={pending}
        onConfirm={() => action && void run(action)}
      />
    </div>
  );
}

// ---------- Tab Tiến độ — 5 chỉ số theo enrollment + eligibility list ----------

function ProgressTab({ course }: { course: Course }) {
  const courseId = course.id ?? '';
  const rows = useListCourseProgress(courseId);
  const stats = useGetCourseProgressStats(courseId);
  if (rows.isPending) return <Loading label="Đang tải tiến độ..." />;
  if (rows.isError)
    return (
      <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
        {getErrorMessage(rows.error)}
      </p>
    );
  const views = rows.data?.data ?? [];
  const statDomains = stats.data?.data?.domains ?? {};
  const notReady = views.filter((v) => !v.ready_for_exam);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-sm">
        <StatusBadge label={`${views.length} ghi danh`} tone="muted" />
        <StatusBadge
          label={`${stats.data?.data?.ready_for_exam ?? views.filter((v) => v.ready_for_exam).length} đủ điều kiện (view)`}
          tone="good"
        />
        {notReady.length > 0 && (
          <StatusBadge label={`${notReady.length} chưa đủ điều kiện`} tone="warn" />
        )}
      </div>
      {Object.keys(statDomains).length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {DOMAIN_ORDER.filter((k) => statDomains[k]).map((k) => (
            <div key={k} className="rounded-md border p-2 text-center text-sm">
              <p className="text-xs text-muted-foreground">{domainLabel(k)}</p>
              <p className="font-semibold">
                {statDomains[k]?.completed ?? 0}
                <span className="font-normal text-muted-foreground">
                  /{(statDomains[k]?.completed ?? 0) + (statDomains[k]?.uncompleted ?? 0)}
                </span>
              </p>
            </div>
          ))}
        </div>
      )}
      {!views.length ? (
        <EmptyState title="Chưa có ghi danh nào trong khoá" />
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="p-2 text-left">Học viên</th>
                {DOMAIN_ORDER.filter((k) => views.some((v) => v.domains?.[k])).map((k) => (
                  <th key={k} className="p-2 text-left">
                    {domainLabel(k)}
                  </th>
                ))}
                <th className="p-2 text-left">Đánh giá</th>
              </tr>
            </thead>
            <tbody>
              {views.map((v) => (
                <tr key={v.enrollment_id} className="border-t">
                  <td className="p-2">
                    <p className="font-medium">{v.student_code}</p>
                    <p className="text-xs text-muted-foreground">{v.full_name}</p>
                  </td>
                  {DOMAIN_ORDER.filter((k) => views.some((x) => x.domains?.[k])).map((k) => (
                    <td key={k} className="p-2">
                      <DomainCell status={v.domains?.[k]} />
                    </td>
                  ))}
                  <td className="p-2">
                    {v.ready_for_exam ? (
                      <StatusBadge label="Đủ điều kiện" tone="good" />
                    ) : (
                      <div className="space-y-0.5">
                        <StatusBadge label="Chưa đủ" tone="warn" />
                        <p className="text-xs text-muted-foreground">
                          {[...(v.missing ?? []), ...(v.config_missing ?? []).map((k) => `${k} (chưa cấu hình)`)]
                            .map(domainLabel)
                            .join(', ')}
                        </p>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        “Đủ điều kiện” là đánh giá đào tạo tập trung theo định mức snapshot — không phải xét tốt
        nghiệp chính thức; cột “Chưa cấu hình” = thiếu định mức trong snapshot khoá.
      </p>
    </div>
  );
}

// ---------- Tab Import — theory / DAT / C08 (preview → confirm) ----------

interface ImportMutation {
  mutateAsync: (v: { data: { file: File } }) => Promise<{ data?: ImportReport }>;
  isPending: boolean;
}

function ImportCard({
  title,
  description,
  preview,
  confirm,
  courseId,
  templateKind,
}: {
  title: string;
  description: string;
  preview: ImportMutation;
  confirm: ImportMutation;
  courseId: string;
  /** ORM-066 (HDSD §12.1) — nút "Tải tệp mẫu" (.xlsx nội bộ từ
   * ColumnSpec; gắn nhãn chưa khẳng định tương thích LMS/C08). */
  templateKind: 'theory' | 'dat' | 'c08';
}) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const onTemplate = async () => {
    setDownloading(true);
    try {
      const blob = await getImportTemplate(templateKind);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dtlx360-mau-import-${templateKind}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };
  const busy = useRef(false);
  const importing = preview.isPending || confirm.isPending;

  const onPreview = async () => {
    if (!file || importing || busy.current) return;
    busy.current = true;
    setReport(null);
    setConfirmed(false);
    try {
      const resp = await preview.mutateAsync({ data: { file } });
      setReport(resp.data ?? null);
      setConfirmed(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };
  const onConfirm = async () => {
    if (!file || !report || confirmed || importing || busy.current) return;
    busy.current = true;
    try {
      const resp = await confirm.mutateAsync({ data: { file } });
      const r = resp.data;
      toast.success(`Đã ghi ${r?.applied ?? 0} dòng, bỏ trùng ${r?.skipped_duplicates ?? 0}`);
      setReport(r ?? null);
      setConfirmed(true);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
      void queryClient.invalidateQueries({ queryKey: [`/api/v1/courses/${courseId}`] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void onTemplate()}
          disabled={downloading}
          title="Mẫu nội bộ — chưa khẳng định tương thích file phần mềm bên ngoài"
        >
          <FileDown size={14} />
          Tải tệp mẫu
        </Button>
      </div>
      <FileDropzone
        file={file}
        onFileChange={(picked) => {
          if (busy.current) return;
          setFile(picked);
          setReport(null);
          setConfirmed(false);
        }}
        accept=".xlsx,.xls,.csv"
        disabled={importing}
        ariaLabel={`Chọn tệp ${title}`}
        title={`Kéo thả tệp ${title.toLowerCase()} vào đây`}
        hint="hoặc nhấp để chọn từ máy tính · chạy kiểm tra nháp trước khi ghi"
        formats={['XLSX', 'XLS', 'CSV']}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant={file && (!report || confirmed) ? 'default' : 'outline'}
          onClick={onPreview}
          loading={preview.isPending}
          disabled={!file || importing}
        >
          {preview.isPending ? 'Đang kiểm...' : 'Kiểm tra tệp'}
        </Button>
        {report && !confirmed && (
          <Button onClick={onConfirm} loading={confirm.isPending} disabled={importing}>
            {confirm.isPending ? 'Đang ghi...' : 'Nhập dữ liệu'}
          </Button>
        )}
      </div>
      {report && (
        <div className="mt-3 space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <StatusBadge label={`${report.total_rows ?? 0} dòng`} tone="muted" />
            <StatusBadge label={`${report.valid_count ?? 0} hợp lệ`} tone="good" />
            {(report.invalid_count ?? 0) > 0 && (
              <StatusBadge label={`${report.invalid_count} lỗi`} tone="bad" />
            )}
            <StatusBadge label={`${report.applied ?? 0} áp dụng`} tone="good" />
            {(report.skipped_duplicates ?? 0) > 0 && (
              <StatusBadge label={`${report.skipped_duplicates} trùng`} tone="warn" />
            )}
            {(report.skipped_returned ?? 0) > 0 && (
              <StatusBadge label={`${report.skipped_returned} đã trả (C08)`} tone="muted" />
            )}
          </div>
          {!!report.errors?.length && (
            <div className="max-h-40 overflow-auto rounded-md border p-2 text-xs">
              {report.errors.map((e, i) => (
                <p key={i} className="text-destructive">
                  Dòng {e.row}
                  {e.column ? ` · ${e.column}` : ''}: {e.message}
                </p>
              ))}
            </div>
          )}
          {confirmed && <StatusBadge label="Đã ghi vào hệ thống" tone="good" />}
        </div>
      )}
    </div>
  );
}

function ImportsTab({ course }: { course: Course }) {
  const theoryPreview = usePreviewTheoryImport();
  const theoryConfirm = useConfirmTheoryImport();
  const datPreview = usePreviewDatImport();
  const datConfirm = useConfirmDatImport();
  const c08Preview = usePreviewC08Import();
  const c08Confirm = useConfirmC08Import();
  const cid = course.id ?? '';
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Luồng preview → confirm trong transaction; import lại cùng file không cộng dồn (dedup
        key). Mapping cột theo template nội bộ — file mẫu chính thức (LMS/BA GPS/C08) vẫn PENDING.
      </p>
      <ImportCard
        title="Nhập lý thuyết trực tuyến"
        description="Tên cột Excel: student_code (mã học viên hoặc CCCD), course_code, content, total_hours, result, recorded_at, session_date (tuỳ chọn)."
        preview={theoryPreview}
        confirm={theoryConfirm}
        courseId={cid}
        templateKind="theory"
      />
      <ImportCard
        title="Nhập hành trình DAT (BA GPS)"
        description="Tên cột Excel: student_code/CCCD, plate_number, course_code, date, km, hours, night_hours, auto_hours, start_time. Tự động chuẩn hoá biển số/CCCD và đối chiếu danh sách ghi danh."
        preview={datPreview}
        confirm={datConfirm}
        courseId={cid}
        templateKind="dat"
      />
      <ImportCard
        title="Import C08 — vi phạm"
        description="Nhận diện theo CCCD; dòng đã có ngày trả lại được bỏ qua (giữ lịch sử); không tạo trùng vi phạm; C08 không tự chặn xét tốt nghiệp."
        preview={c08Preview}
        confirm={c08Confirm}
        courseId={cid}
        templateKind="c08"
      />
    </div>
  );
}

function CourseDetail({ courseId }: { courseId: string }) {
  const q = useGetCourse(courseId);
  const [tab, setTab] = useState<'info' | 'plan' | 'quota' | 'report1' | 'progress' | 'imports'>(
    'info',
  );
  const permissions = useAuthStore((s) => s.permissions);
  if (q.isPending) return <Loading label="Đang tải khoá học..." />;
  if (q.isError || !q.data?.data)
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const c = q.data.data;
  const snapshot = (c.program_snapshot ?? {}) as Record<string, unknown>;
  const tabs: Array<[typeof tab, string, boolean]> = [
    ['info', 'Thông tin & định mức', true],
    ['plan', 'Kế hoạch đào tạo', true],
    ['quota', 'Phân bổ lưu lượng', hasPermission(permissions, 'quota:read')],
    ['report1', 'Báo cáo 1', hasPermission(permissions, 'report:read')],
    ['progress', 'Tiến độ', true],
    ['imports', 'Import kết quả', hasPermission(permissions, 'data:import')],
  ];
  return (
    <div>
      <div className="mb-4 flex gap-1 border-b">
        {tabs
          .filter(([, , visible]) => visible)
          .map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'border-b-2 px-3 py-2 text-sm font-medium',
                tab === key
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
      </div>
      {tab === 'info' && (
        <div>
          <DetailRow label="Mã khoá">{c.code}</DetailRow>
          <DetailRow label="Tên khoá">{c.name}</DetailRow>
          <DetailRow label="Hạng đào tạo">{c.license_class}</DetailRow>
          <DetailRow label="Khai giảng → Bế giảng">
            {fmtDate(c.start_date)} → {fmtDate(c.end_date)}
          </DetailRow>
          <DetailRow label="Chỉ tiêu">{c.target_students ?? '—'}</DetailRow>
          <DetailRow label="Trạng thái">
            <StatusBadge
              label={c.status === 'CLOSED' ? 'Đã đóng' : 'Đang mở'}
              tone={c.status === 'CLOSED' ? 'muted' : 'good'}
            />
          </DetailRow>
          <DetailRow label="Báo cáo 1">
            {c.report1_status ? (
              <StatusBadge
                label={REPORT1_LABELS[c.report1_status]?.label ?? c.report1_status}
                tone={REPORT1_LABELS[c.report1_status]?.tone ?? 'muted'}
              />
            ) : (
              'Chưa lập'
            )}
          </DetailRow>
          <DetailRow label="Lưu lượng">
            {c.quota_locked ? (
              <StatusBadge label="Đã chốt" tone="good" />
            ) : (
              'Chưa chốt'
            )}
          </DetailRow>
          <h3 className="mb-2 mt-4 text-sm font-semibold">
            Định mức snapshot (read-only — đóng băng lúc tạo)
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SNAPSHOT_FIELDS.map(([key, label]) => (
              <div key={key} className="rounded-md border p-2 text-sm">
                <p className="text-xs text-muted-foreground">{label}</p>
                <SnapshotValue value={snapshot[key]} />
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Giá trị 0 ≠ không áp dụng; “Chưa cấu hình” = trường không có trong snapshot — thiếu
            định mức không đồng nghĩa đã đạt yêu cầu.
          </p>
        </div>
      )}
      {tab === 'plan' && <PlanTab course={c} />}
      {tab === 'quota' && <QuotaTab course={c} />}
      {tab === 'report1' && <Report1Tab course={c} />}
      {tab === 'progress' && <ProgressTab course={c} />}
      {tab === 'imports' && <ImportsTab course={c} />}
    </div>
  );
}

export default function CoursesPage({ mode = 'courses' }: { mode?: 'courses' | 'report1' }) {
  const list = useServerList<{
    status?: string;
    license_class?: string;
    quota_locked?: string;
  }>({ perPage: 10, sort: 'code' });
  const query = useListCourses(list.params);
  const classes = useLicenseClasses();
  const [form, setForm] = useState<Course | 'new' | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Course | null>(null);
  const del = useDeleteCourse();

  const columns: ServerColumn<Course>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Mã khoá',
        sortKey: 'code',
        cell: (c) => <span className="font-semibold text-slate-800">{c.code}</span>,
      },
      { id: 'name', header: 'Tên khoá', sortKey: 'name', cell: (c) => c.name || '—' },
      {
        id: 'class',
        header: 'Hạng',
        sortKey: 'license_class',
        cell: (c) => c.license_class || '—',
      },
      {
        id: 'dates',
        header: 'Khai giảng → Bế giảng',
        cell: (c) => (
          <span className="whitespace-nowrap">
            {fmtDate(c.start_date)} → {fmtDate(c.end_date)}
          </span>
        ),
      },
      {
        id: 'target',
        header: 'Chỉ tiêu',
        sortKey: 'target_students',
        cell: (c) => c.target_students ?? '—',
      },
      {
        id: 'report1',
        header: 'Báo cáo 1',
        cell: (c) =>
          c.report1_status ? (
            <StatusBadge
              label={REPORT1_LABELS[c.report1_status]?.label ?? c.report1_status}
              tone={REPORT1_LABELS[c.report1_status]?.tone ?? 'muted'}
            />
          ) : (
            '—'
          ),
      },
      {
        id: 'quota',
        header: 'Lưu lượng',
        cell: (c) =>
          c.quota_locked ? (
            <StatusBadge label="Đã chốt" tone="good" />
          ) : (
            <span className="text-muted-foreground">Chưa chốt</span>
          ),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        cell: (c) => (
          <StatusBadge
            label={c.status === 'CLOSED' ? 'Đã đóng' : 'Đang mở'}
            tone={c.status === 'CLOSED' ? 'muted' : 'good'}
          />
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (c) => (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Chi tiết"
              aria-label="Chi tiết"
              onClick={() => c.id && setViewingId(c.id)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Can permission="course:manage">
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Chỉnh sửa"
                aria-label="Chỉnh sửa"
                onClick={() => setForm(c)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Xoá"
                aria-label="Xoá"
                onClick={() => setDeleting(c)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </Can>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">
            {mode === 'report1' ? 'Quản lý Báo cáo 1' : 'Khoá học'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === 'report1'
              ? 'Chọn khoá học để rà soát danh sách học viên, lập và nộp Báo cáo 1 cho cơ quan quản lý.'
              : 'Kế hoạch đào tạo, phân bổ lưu lượng và Báo cáo 1 theo khoá.'}
          </p>
        </div>
        {mode !== 'report1' && (
          <Can permission="course:manage">
            <Button onClick={() => setForm('new')}>
              <Plus className="h-4 w-4" />
              Thêm khoá học
            </Button>
          </Can>
        )}
      </header>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(c) => c.id ?? c.code ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm theo mã, tên khoá..."
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
        toolbar={
          <div className="flex flex-wrap gap-2">
            <Select
              value={list.filters.license_class ?? ''}
              onChange={(e) => list.setFilter('license_class', e.target.value || undefined)}
              aria-label="Lọc hạng đào tạo"
              className="w-36"
            >
              <option value="">Mọi hạng</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
              aria-label="Lọc trạng thái"
              className="w-36"
            >
              <option value="">Mọi trạng thái</option>
              <option value="OPEN">Đang mở</option>
              <option value="CLOSED">Đã đóng</option>
            </Select>
            <Select
              value={list.filters.quota_locked ?? ''}
              onChange={(e) =>
                list.setFilter('quota_locked', e.target.value || undefined)
              }
              aria-label="Lọc chốt lưu lượng"
              className="w-40"
            >
              <option value="">Lưu lượng: tất cả</option>
              <option value="true">Đã chốt</option>
              <option value="false">Chưa chốt</option>
            </Select>
          </div>
        }
      />

      {form !== null && <CourseFormDialog course={form} onClose={() => setForm(null)} />}

      <FormDialog
        open={!!viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
        title="Chi tiết khoá học"
        className="max-w-5xl"
      >
        {viewingId && <CourseDetail courseId={viewingId} />}
      </FormDialog>

      <ConfirmDialog
        confirmLabel="Xóa khóa học"
        tone="destructive"
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Xoá khoá ${deleting?.code ?? ''}?`}
        description="Không thể xoá khi khoá học đã có học viên ghi danh, đã chốt lưu lượng hoặc đã nộp Báo cáo 1."
        pending={del.isPending}
        onConfirm={async () => {
          if (!deleting?.id) return;
          try {
            await del.mutateAsync({ id: deleting.id });
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
            setDeleting(null);
            toast.success('Đã xoá khoá');
          } catch (err) {
            setDeleting(null);
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </section>
  );
}