import { useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { BarChart3, Camera, Eye, Pencil, Plus, QrCode, Trash2, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useServerList } from '@/hooks/use-server-list';
import { applyServerValidation } from '@/lib/api-validation';
import { toApiError } from '@/lib/api-error';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  useCreateStudent,
  useDeleteStudent,
  useGetStudent,
  useListStudentEnrollments,
  useListStudents,
  useParseStudentQR,
  useParseStudentQRImage,
  useUpdateStudent,
} from '@/api/endpoints/students/students';
import {
  useCreateEnrollment,
  useDeleteEnrollment,
  useGetEnrollmentDossierStatus,
  useGetEnrollmentProgress,
  useListEnrollments,
  useMarkEnrollmentDocument,
  useUploadEnrollmentDocument,
} from '@/api/endpoints/enrollments/enrollments';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import type {
  CreateEnrollmentRequest,
  CreateStudentRequest,
  DocEntry,
  Enrollment,
  Student,
  UpdateStudentRequest,
} from '@/api/models';
import { ListStudentsAlert } from '@/api/models';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from './common';
import { DomainsTable } from './ProgressDomains';
import { domainLabel, fmtDate } from './format';

const WORKFLOW_STEPS = [
  'Tiếp nhận hồ sơ',
  'Báo cáo 1',
  'Lý thuyết trực tuyến',
  'Cabin & DAT',
  'Đường trường',
  'Xét tốt nghiệp',
  'Sát hạch',
  'Chờ cấp GPLX',
  'Hoàn thành',
];

const ALERT_GROUPS: Array<[ListStudentsAlert, string]> = [
  [ListStudentsAlert.health_check_expired, 'Khám SK hết hạn'],
  [ListStudentsAlert.dossier_incomplete, 'Hồ sơ chưa đủ'],
  [ListStudentsAlert.c08_violations, 'Vi phạm C08'],
  [ListStudentsAlert.ekyc_unverified, 'Chưa xác thực định danh'],
  [ListStudentsAlert.progress_below_standard, 'Tiến độ thấp'],
  [ListStudentsAlert.cccd_address_changed, 'CCCD đổi địa chỉ'],
];

type DocType =
  | 'portrait'
  | 'cccd'
  | 'health_check'
  | 'application_form'
  | 'commitment'
  | 'training_contract'
  | 'dat_photo'
  | 'gplx'
  | 'other';

const DOC_TYPES: Array<[DocType, string]> = [
  ['portrait', 'Ảnh chân dung'],
  ['cccd', 'Căn cước công dân'],
  ['health_check', 'Giấy khám sức khoẻ'],
  ['application_form', 'Đơn đề nghị học lái xe'],
  ['commitment', 'Bản cam kết'],
  ['training_contract', 'Hợp đồng đào tạo'],
  ['dat_photo', 'Hình nhận dạng DAT'],
  ['gplx', 'GPLX đã có'],
  ['other', 'Khác'],
];

function stepLabel(step?: number) {
  return step && step >= 1 && step <= 9 ? `${step} · ${WORKFLOW_STEPS[step - 1]}` : '—';
}

// ---------- Student form (create/edit — hồ sơ gốc) ----------

const studentSchema = z.object({
  code: z.string().trim().min(1, 'Vui lòng nhập mã học viên').max(50),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  cccd_number: z.string().trim().max(20, 'Tối đa 20 ký tự'),
  birth_year: z.string(),
  phone: z.string().max(20, 'Tối đa 20 ký tự'),
  address: z.string(),
});
type StudentFormValues = z.infer<typeof studentSchema>;

export function StudentFormDialog({
  student,
  preset,
  onClose,
}: {
  student: Student | null | 'new';
  preset?: Partial<StudentFormValues>;
  onClose: () => void;
}) {
  const isNew = student === 'new';
  const editing = isNew ? null : student;
  const create = useCreateStudent();
  const update = useUpdateStudent();
  const pending = create.isPending || update.isPending;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentSchema),
    defaultValues: {
      code: editing?.code ?? preset?.code ?? '',
      full_name: editing?.full_name ?? preset?.full_name ?? '',
      cccd_number: editing?.cccd_number ?? preset?.cccd_number ?? '',
      birth_year: editing?.birth_year
        ? String(editing.birth_year)
        : (preset?.birth_year ?? ''),
      phone: editing?.phone ?? preset?.phone ?? '',
      address: editing?.address ?? preset?.address ?? '',
    },
  });
  // Prefill from QR once mounted
  const applied = useRef(false);
  if (preset && !applied.current) {
    applied.current = true;
    for (const k of Object.keys(preset) as Array<keyof StudentFormValues>) {
      const v = preset[k];
      if (v) setValue(k, v);
    }
  }

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    const onError = (err: unknown) => {
      const apiErr = toApiError(err);
      if (apiErr.code === 'CONFLICT') {
        const existingId = (apiErr.details as Record<string, unknown> | undefined)
          ?.existing_student_id;
        setError('cccd_number', {
          type: 'server',
          message: existingId
            ? `CCCD hoặc mã đã tồn tại (hồ sơ ${String(existingId).slice(0, 8)}…) — mở hồ sơ hiện có thay vì tạo trùng.`
            : 'Mã học viên hoặc CCCD đã tồn tại.',
        });
        return;
      }
      const mapped = applyServerValidation(err, setError);
      if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
    };
    if (isNew) {
      const data: CreateStudentRequest = {
        code: values.code.trim(),
        full_name: values.full_name.trim(),
        ...(values.cccd_number ? { cccd_number: values.cccd_number.trim() } : {}),
        ...(values.birth_year ? { birth_year: Number(values.birth_year) } : {}),
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.address ? { address: values.address } : {}),
      };
      create.mutate(
        { data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
            toast.success(`Đã tiếp nhận hồ sơ ${values.full_name}`);
            onClose();
          },
          onError,
        },
      );
    } else if (editing?.id) {
      const data: UpdateStudentRequest = {
        full_name: values.full_name.trim(),
        cccd_number: values.cccd_number.trim() || undefined,
        ...(values.birth_year ? { birth_year: Number(values.birth_year) } : {}),
        phone: values.phone || null,
        address: values.address || null,
      };
      update.mutate(
        { id: editing.id, data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
            toast.success('Đã cập nhật hồ sơ');
            onClose();
          },
          onError,
        },
      );
    }
  });

  return (
    <FormDialog
      open={student !== null}
      onOpenChange={(open) => !open && onClose()}
      title={isNew ? 'Tiếp nhận hồ sơ học viên' : `Sửa hồ sơ ${editing?.code ?? ''}`}
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mã học viên" required={isNew} error={errors.code?.message}>
            <Input disabled={!isNew} placeholder="HV-2026-001" {...register('code')} />
          </Field>
          <Field label="Họ tên" required error={errors.full_name?.message}>
            <Input {...register('full_name')} />
          </Field>
          <Field
            label="Số CCCD"
            error={errors.cccd_number?.message}
            hint="Duy nhất trên hồ sơ gốc — trùng sẽ bị từ chối (409)."
          >
            <Input {...register('cccd_number')} />
          </Field>
          <Field label="Năm sinh" error={errors.birth_year?.message}>
            <Input type="number" min={1900} {...register('birth_year')} />
          </Field>
          <Field label="Điện thoại" error={errors.phone?.message}>
            <Input {...register('phone')} />
          </Field>
          <Field label="Địa chỉ" error={errors.address?.message}>
            <Input {...register('address')} />
          </Field>
        </div>
        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Đang lưu...' : isNew ? 'Tạo hồ sơ' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

// ---------- Intake dialog: QR CCCD → student + enrollment ----------

const intakeSchema = z.object({
  qr_data: z.string(),
  code: z.string().trim().min(1, 'Vui lòng nhập mã học viên').max(50),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  cccd_number: z.string().trim().max(20, 'Tối đa 20 ký tự'),
  birth_year: z.string(),
  phone: z.string().max(20, 'Tối đa 20 ký tự'),
  address: z.string(),
  course_id: z.string().min(1, 'Chọn khoá'),
  investor_id: z.string(),
  instructor_id: z.string(),
  health_check_date: z.string(),
});
type IntakeValues = z.infer<typeof intakeSchema>;

function IntakeDialog({ onClose }: { onClose: () => void }) {
  const parseQR = useParseStudentQR();
  const parseQRImage = useParseStudentQRImage();
  const qrImageInput = useRef<HTMLInputElement>(null);
  const createStudent = useCreateStudent();
  const createEnrollment = useCreateEnrollment();
  const courses = useListCourses({ per_page: 100, status: 'OPEN' });
  const investors = useListInvestors({ per_page: 100 });
  const instructors = useListInstructors({ per_page: 100 });
  const [cccdWarning, setCccdWarning] = useState('');
  const pending = createStudent.isPending || createEnrollment.isPending;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<IntakeValues>({
    resolver: zodResolver(intakeSchema),
    defaultValues: {
      qr_data: '',
      code: '',
      full_name: '',
      cccd_number: '',
      birth_year: '',
      phone: '',
      address: '',
      course_id: '',
      investor_id: '',
      instructor_id: '',
      health_check_date: '',
    },
  });

  const selectedInstructor = (instructors.data?.data ?? []).find(
    (t) => t.id === watch('instructor_id'),
  );

  const applyParsed = (d: NonNullable<Awaited<ReturnType<typeof parseQR.mutateAsync>>>) => {
    if (d.cccd_number) setValue('cccd_number', d.cccd_number);
    if (d.full_name) setValue('full_name', d.full_name);
    if (d.birth_year) setValue('birth_year', String(d.birth_year));
    if (d.address) setValue('address', d.address);
    if (d.cccd_exists) {
      setCccdWarning(
        `CCCD ${d.cccd_number} đã có hồ sơ${d.existing_student_code ? ` (${d.existing_student_code})` : ' ngoài phạm vi của bạn'} — mở hồ sơ hiện có để ghi danh, không tạo trùng.`,
      );
    }
    toast.success('Đã đọc QR — kiểm tra lại trước khi lưu (đọc QR ≠ xác thực định danh)');
  };

  const onParseQR = async () => {
    const raw = watch('qr_data').trim();
    if (!raw || parseQR.isPending) return;
    setCccdWarning('');
    try {
      const d = await parseQR.mutateAsync({ data: { qr_data: raw } });
      if (d) applyParsed(d);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onPickQRImage = async (file: File | undefined) => {
    if (!file || parseQRImage.isPending) return;
    setCccdWarning('');
    try {
      const d = await parseQRImage.mutateAsync({ data: { file } });
      if (d) applyParsed(d);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    const studentData: CreateStudentRequest = {
      code: values.code.trim(),
      full_name: values.full_name.trim(),
      ...(values.cccd_number ? { cccd_number: values.cccd_number.trim() } : {}),
      ...(values.birth_year ? { birth_year: Number(values.birth_year) } : {}),
      ...(values.phone ? { phone: values.phone } : {}),
      ...(values.address ? { address: values.address } : {}),
    };
    createStudent.mutate(
      { data: studentData },
      {
        onSuccess: (res) => {
          const sid = res.data?.id;
          if (!sid) {
            toast.error('Không lấy được mã hồ sơ vừa tạo');
            return;
          }
          const enrollData: CreateEnrollmentRequest = {
            student_id: sid,
            course_id: values.course_id,
            ...(values.investor_id ? { investor_id: values.investor_id } : {}),
            ...(values.instructor_id ? { contact_instructor_id: values.instructor_id } : {}),
            ...(values.health_check_date
              ? { health_check_date: values.health_check_date }
              : {}),
          };
          createEnrollment.mutate(
            { data: enrollData },
            {
              onSuccess: () => {
                void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
                void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
                toast.success(`Đã tiếp nhận ${values.full_name} và ghi danh vào khoá`);
                onClose();
              },
              onError: (err) =>
                setError('root', {
                  type: 'server',
                  message: `Hồ sơ đã tạo nhưng ghi danh lỗi: ${getErrorMessage(err)}`,
                }),
            },
          );
        },
        onError: (err) => {
          const apiErr = toApiError(err);
          if (apiErr.code === 'CONFLICT') {
            setError('cccd_number', {
              type: 'server',
              message: 'CCCD hoặc mã đã tồn tại — không tạo trùng hồ sơ gốc.',
            });
            return;
          }
          const mapped = applyServerValidation(err, setError);
          if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
        },
      },
    );
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Tiếp nhận hồ sơ + ghi danh"
      description="Dán payload QR CCCD (đọc bằng thiết bị/app quét mã) hoặc nhập tay. Parse phía server — không OCR, không gửi dữ liệu ra ngoài; đọc QR thành công không phải xác thực định danh."
      className="max-w-4xl"
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="rounded-md border p-3">
          <Field label="Payload QR CCCD" hint="Dạng: cccd|cmnd_cũ|họ tên|ddMMyyyy|giới tính|địa chỉ|…">
            <div className="flex gap-2">
              <Input
                placeholder="0790…|…|NGUYEN VAN A|01011990|Nam|…|…"
                {...register('qr_data')}
              />
              <Button
                type="button"
                variant="outline"
                onClick={onParseQR}
                disabled={parseQR.isPending}
              >
                <QrCode className="h-4 w-4" />
                {parseQR.isPending ? 'Đang đọc...' : 'Đọc QR'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => qrImageInput.current?.click()}
                disabled={parseQRImage.isPending}
              >
                <Camera className="h-4 w-4" />
                {parseQRImage.isPending ? 'Đang giải mã...' : 'QR từ ảnh'}
              </Button>
              <input
                ref={qrImageInput}
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  void onPickQRImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </Field>
          <p className="mt-1 text-xs text-muted-foreground">
            Ảnh thẻ CCCD chứa mã QR (JPEG/PNG ≤ 10MB) — giải mã phía server, ảnh không được lưu lại.
          </p>
          {cccdWarning && (
            <p role="alert" className="mt-2 rounded-md bg-amber-50 p-2 text-sm text-amber-800">
              {cccdWarning}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mã học viên" required error={errors.code?.message}>
            <Input placeholder="HV-2026-001" {...register('code')} />
          </Field>
          <Field label="Họ tên" required error={errors.full_name?.message} className="sm:col-span-2">
            <Input {...register('full_name')} />
          </Field>
          <Field label="Số CCCD" error={errors.cccd_number?.message}>
            <Input {...register('cccd_number')} />
          </Field>
          <Field label="Năm sinh" error={errors.birth_year?.message}>
            <Input type="number" min={1900} {...register('birth_year')} />
          </Field>
          <Field label="Điện thoại" error={errors.phone?.message}>
            <Input {...register('phone')} />
          </Field>
          <Field label="Địa chỉ" error={errors.address?.message} className="sm:col-span-3">
            <Input {...register('address')} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Khoá ghi danh" required error={errors.course_id?.message}>
            <Select {...register('course_id')}>
              <option value="">Chọn khoá</option>
              {(courses.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} ({c.license_class})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Nhà đầu tư" error={errors.investor_id?.message}>
            <Select {...register('investor_id')}>
              <option value="">Không gắn NĐT</option>
              {(investors.data?.data ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} — {i.full_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Giáo viên đầu mối"
            error={errors.instructor_id?.message}
            hint={
              selectedInstructor
                ? `SĐT: ${selectedInstructor.phone ?? '—'} · Zalo: ${selectedInstructor.has_zalo ? 'Có' : 'Không'}`
                : undefined
            }
          >
            <Select {...register('instructor_id')}>
              <option value="">Chưa phân công</option>
              {(instructors.data?.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.full_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày khám sức khoẻ" error={errors.health_check_date?.message}>
            <Input type="date" {...register('health_check_date')} />
          </Field>
        </div>

        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Đang tiếp nhận...' : 'Tiếp nhận & ghi danh'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

// ---------- Enrollment progress (5 chỉ số BC-03 §6) ----------

function ProgressPanel({ enrollment }: { enrollment: Enrollment }) {
  const q = useGetEnrollmentProgress(enrollment.id ?? '');
  if (q.isPending) return <Loading label="Đang tải tiến độ..." />;
  if (q.isError)
    return (
      <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const view = q.data?.data;
  if (!view) return <EmptyState title="Chưa có dữ liệu tiến độ" />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          label={view.ready_for_exam ? 'Đủ điều kiện (view)' : 'Chưa đủ điều kiện'}
          tone={view.ready_for_exam ? 'good' : 'warn'}
        />
        {!!view.config_missing?.length && (
          <StatusBadge
            label={`Chưa cấu hình: ${view.config_missing.map(domainLabel).join(', ')}`}
            tone="muted"
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Đối chiếu với định mức đóng băng trong program_snapshot của khoá — “đủ điều kiện” ở đây
        là đánh giá đào tạo tập trung, không phải xét tốt nghiệp chính thức.
      </p>
      <DomainsTable domains={view.domains} />
    </div>
  );
}

// ---------- Enrollment documents (hồ sơ giấy tờ) ----------

function DocumentsPanel({ enrollment }: { enrollment: Enrollment }) {
  const enrollmentId = enrollment.id ?? '';
  const mark = useMarkEnrollmentDocument();
  const upload = useUploadEnrollmentDocument();
  const dossier = useGetEnrollmentDossierStatus(enrollmentId);
  const canWrite = hasPermission(useAuthStore((s) => s.permissions), 'enrollment:write');
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadType, setUploadType] = useState<DocType>('cccd');
  const docs = (enrollment.documents ?? {}) as Record<string, DocEntry | undefined>;
  const rules = dossier.data?.data;
  const statusByType = new Map(
    (rules?.items ?? []).map((it) => [it.doc_type, it]),
  );

  const togglePaper = (docType: DocType, has: boolean) => {
    mark.mutate(
      { id: enrollmentId, docType, data: { has_paper: !has } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/enrollments/${enrollmentId}/dossier-status`],
          });
          toast.success(!has ? 'Đã đánh dấu có bản giấy' : 'Đã bỏ đánh dấu bản giấy');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const onUpload = (file: File) => {
    upload.mutate(
      { id: enrollmentId, data: { file, doc_type: uploadType } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
          void queryClient.invalidateQueries({
            queryKey: [`/api/v1/enrollments/${enrollmentId}/dossier-status`],
          });
          toast.success('Đã tải giấy tờ lên');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Giấy tờ tính “đã nộp” khi có <b>file tải lên</b> hoặc <b>bản giấy</b>
        {rules?.rules_configured
          ? ' — đã áp dụng quy tắc hồ sơ đã cấu hình (một số loại có thể bắt buộc file).'
          : ' — chưa cấu hình quy tắc bắt buộc theo hạng (documents.rules); đánh dấu “Bắt buộc” chỉ là tham khảo.'}
        Upload thành công không đồng nghĩa đủ hồ sơ.
      </p>
      {rules?.rules_configured && (rules.missing_required?.length ?? 0) > 0 && (
        <p role="alert" className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">
          Thiếu giấy tờ bắt buộc: {(rules.missing_required ?? []).join(', ')}
        </p>
      )}
      <div className="ops-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Giấy tờ</th>
              <th>File</th>
              <th>Bản giấy</th>
              <th>Cập nhật</th>
            </tr>
          </thead>
          <tbody>
            {DOC_TYPES.map(([key, label]) => {
              const d = docs[key];
              const hasFile = !!d?.file_key;
              const hasPaper = !!d?.has_paper;
              const rule = statusByType.get(key);
              return (
                <tr key={key}>
                  <td className="font-medium">
                    {label}
                    {rules?.rules_configured && rule?.required && (
                      <StatusBadge label="Bắt buộc" tone="warn" />
                    )}
                  </td>
                  <td>
                    {hasFile ? (
                      <StatusBadge label="Đã tải file" tone="good" />
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={hasPaper}
                        disabled={!canWrite || mark.isPending}
                        onChange={() => togglePaper(key, hasPaper)}
                      />
                      {hasPaper ? 'Đã nộp' : 'Chưa nộp'}
                    </label>
                  </td>
                  <td className="text-muted-foreground">
                    {d?.updated_at || d?.paper_at
                      ? fmtDate(d.updated_at ?? d.paper_at)
                      : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canWrite && (
        <div className="flex flex-wrap items-end gap-2">
          <Select
            value={uploadType}
            onChange={(e) => setUploadType(e.target.value as typeof uploadType)}
            aria-label="Loại giấy tờ"
            className="w-56"
          >
            {DOC_TYPES.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            disabled={upload.isPending}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            {upload.isPending ? 'Đang tải...' : 'Tải file lên'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
              e.target.value = '';
            }}
          />
        </div>
      )}
    </div>
  );
}

// ---------- Student detail ----------

function EnrollmentRows({ studentId }: { studentId: string }) {
  const q = useListStudentEnrollments(studentId, { per_page: 50 });
  const courses = useListCourses({ per_page: 100 });
  const courseName = (id?: string) =>
    (courses.data?.data ?? []).find((c) => c.id === id)?.code ?? id ?? '—';
  if (q.isPending) return <Loading label="Đang tải ghi danh..." />;
  if (q.isError)
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const rows = q.data?.data ?? [];
  if (!rows.length) return <EmptyState title="Chưa ghi danh khoá nào" />;
  return (
    <div className="ops-table-scroll">
      <table>
        <thead>
          <tr>
            <th>Khoá</th>
            <th>Bước</th>
            <th>NĐT</th>
            <th>Khám SK</th>
            <th>Giấy tờ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => {
            const docs = (e.documents ?? {}) as Record<string, DocEntry | undefined>;
            const present = Object.values(docs).filter((d) => d?.file_key || d?.has_paper).length;
            return (
              <tr key={e.id}>
                <td className="font-medium">{courseName(e.course_id)}</td>
                <td>{stepLabel(e.workflow_step)}</td>
                <td className="font-mono text-xs">
                  {e.investor_id ? String(e.investor_id).slice(0, 8) + '…' : '—'}
                </td>
                <td>{fmtDate(e.health_check_date)}</td>
                <td>{present} mục</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function StudentDetail({ studentId }: { studentId: string }) {
  const q = useGetStudent(studentId);
  const [tab, setTab] = useState<'info' | 'enrollments'>('info');
  if (q.isPending) return <Loading label="Đang tải hồ sơ..." />;
  if (q.isError || !q.data?.data)
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const s = q.data.data;
  const ekyc = (s.ekyc_info ?? {}) as Record<string, unknown>;
  return (
    <div>
      <div className="mb-4 flex gap-1 border-b">
        {(
          [
            ['info', 'Thông tin'],
            ['enrollments', 'Ghi danh & giấy tờ'],
          ] as const
        ).map(([key, label]) => (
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
          <DetailRow label="Mã học viên">{s.code}</DetailRow>
          <DetailRow label="Họ tên">{s.full_name}</DetailRow>
          <DetailRow label="CCCD">{s.cccd_number ?? '—'}</DetailRow>
          <DetailRow label="Năm sinh">{s.birth_year ?? '—'}</DetailRow>
          <DetailRow label="Điện thoại">{s.phone ?? '—'}</DetailRow>
          <DetailRow label="Địa chỉ">{s.address ?? '—'}</DetailRow>
          <DetailRow label="Định danh điện tử">
            {Object.keys(ekyc).length ? (
              <StatusBadge label="Có dữ liệu ekyc" tone="good" />
            ) : (
              <StatusBadge label="Chưa xác thực" tone="warn" />
            )}
          </DetailRow>
          <DetailRow label="Vi phạm C08">
            {(s.violations ?? []).length ? `${s.violations!.length} bản ghi` : 'Không'}
          </DetailRow>
          <DetailRow label="Đổi địa chỉ trên CCCD">
            {s.cccd_address_changed ? 'Có' : 'Không'}
          </DetailRow>
        </div>
      )}
      {tab === 'enrollments' && (
        <div className="space-y-3">
          <EnrollmentRows studentId={studentId} />
          <p className="text-xs text-muted-foreground">
            Chọn một ghi danh trong tab “Ghi danh” bên ngoài để quản lý giấy tờ.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------- Enrollment tab (list + filters + delete + docs) ----------

function EnrollmentsTab() {
  const list = useServerList<{
    course_id?: string;
    investor_id?: string;
    instructor_id?: string;
    workflow_step?: string;
  }>({ perPage: 10, sort: 'created_at', order: 'desc' });
  const params = {
    ...list.params,
    ...(list.filters.workflow_step ? { workflow_step: Number(list.filters.workflow_step) } : {}),
  };
  const query = useListEnrollments(params);
  const students = useListStudents({ per_page: 100 });
  const courses = useListCourses({ per_page: 100 });
  const investors = useListInvestors({ per_page: 100 });
  const instructors = useListInstructors({ per_page: 100 });
  const [deleting, setDeleting] = useState<Enrollment | null>(null);
  const [docsFor, setDocsFor] = useState<Enrollment | null>(null);
  const [progressFor, setProgressFor] = useState<Enrollment | null>(null);
  const del = useDeleteEnrollment();
  const canWrite = hasPermission(useAuthStore((s) => s.permissions), 'enrollment:write');

  const studentName = useMemo(
    () => (id?: string) =>
      (students.data?.data ?? []).find((s) => s.id === id)?.full_name ?? '—',
    [students.data],
  );
  const courseLabel = useMemo(
    () => (id?: string) =>
      (courses.data?.data ?? []).find((c) => c.id === id)?.code ?? '—',
    [courses.data],
  );
  const investorLabel = useMemo(
    () => (id?: string | null) =>
      id ? ((investors.data?.data ?? []).find((i) => i.id === id)?.code ?? '—') : '—',
    [investors.data],
  );

  const columns: ServerColumn<Enrollment>[] = useMemo(
    () => [
      {
        id: 'student',
        header: 'Học viên',
        cell: (e) => <span className="font-medium">{studentName(e.student_id)}</span>,
      },
      { id: 'course', header: 'Khoá', cell: (e) => courseLabel(e.course_id) },
      { id: 'investor', header: 'NĐT', cell: (e) => investorLabel(e.investor_id) },
      {
        id: 'step',
        header: 'Bước',
        sortKey: 'workflow_step',
        cell: (e) => stepLabel(e.workflow_step),
      },
      { id: 'health', header: 'Khám SK', cell: (e) => fmtDate(e.health_check_date) },
      {
        id: 'docs',
        header: 'Giấy tờ',
        cell: (e) => {
          const docs = (e.documents ?? {}) as Record<string, DocEntry | undefined>;
          const present = Object.values(docs).filter((d) => d?.file_key || d?.has_paper).length;
          return `${present} mục`;
        },
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (e) => (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Giấy tờ"
              aria-label="Giấy tờ"
              onClick={() => setDocsFor(e)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Tiến độ"
              aria-label="Tiến độ"
              onClick={() => setProgressFor(e)}
            >
              <BarChart3 className="h-4 w-4" />
            </Button>
            {canWrite && (
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Xoá ghi danh"
                aria-label="Xoá ghi danh"
                onClick={() => setDeleting(e)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [studentName, courseLabel, investorLabel, canWrite],
  );

  return (
    <div className="space-y-4">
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
        searchPlaceholder="(Lọc theo select bên dưới — không tìm text)"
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
              value={list.filters.course_id ?? ''}
              onChange={(e) => list.setFilter('course_id', e.target.value || undefined)}
              aria-label="Lọc khoá"
              className="w-44"
            >
              <option value="">Mọi khoá</option>
              {(courses.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.investor_id ?? ''}
              onChange={(e) => list.setFilter('investor_id', e.target.value || undefined)}
              aria-label="Lọc nhà đầu tư"
              className="w-44"
            >
              <option value="">Mọi NĐT</option>
              {(investors.data?.data ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.instructor_id ?? ''}
              onChange={(e) => list.setFilter('instructor_id', e.target.value || undefined)}
              aria-label="Lọc giáo viên"
              className="w-44"
            >
              <option value="">Mọi giáo viên</option>
              {(instructors.data?.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.workflow_step ?? ''}
              onChange={(e) => list.setFilter('workflow_step', e.target.value || undefined)}
              aria-label="Lọc bước quy trình"
              className="w-48"
            >
              <option value="">Mọi bước</option>
              {WORKFLOW_STEPS.map((s, i) => (
                <option key={i + 1} value={String(i + 1)}>
                  {i + 1} · {s}
                </option>
              ))}
            </Select>
          </div>
        }
      />
      <p className="text-xs text-muted-foreground">
        Bước quy trình do hệ thống quản lý — giao diện không ghi trực tiếp; chuyển bước qua
        nghiệp vụ (Báo cáo 1 / transition).
      </p>

      <FormDialog
        open={!!docsFor}
        onOpenChange={(open) => !open && setDocsFor(null)}
        title="Hồ sơ giấy tờ của ghi danh"
        className="max-w-4xl"
      >
        {docsFor && (
          <DocumentsPanel
            enrollment={
              (query.data?.data ?? []).find((e) => e.id === docsFor.id) ??
              docsFor
            }
          />
        )}
      </FormDialog>

      <FormDialog
        open={!!progressFor}
        onOpenChange={(open) => !open && setProgressFor(null)}
        title="Tiến độ học viên"
        className="max-w-3xl"
      >
        {progressFor && <ProgressPanel enrollment={progressFor} />}
      </FormDialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Xoá ghi danh?"
        description="Xoá mềm và giải phóng chỉ tiêu (submitted_slots) của nhà đầu tư trong cùng transaction."
        pending={del.isPending}
        onConfirm={async () => {
          if (!deleting?.id) return;
          try {
            await del.mutateAsync({ id: deleting.id });
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
            setDeleting(null);
            toast.success('Đã xoá ghi danh');
          } catch (err) {
            setDeleting(null);
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

// ---------- Main page ----------

export default function StudentsPage() {
  const list = useServerList<{ cccd_last4?: string; alert?: string }>({
    perPage: 10,
    sort: 'code',
  });
  const query = useListStudents(list.params);
  const [tab, setTab] = useState<'students' | 'enrollments'>('students');
  const [form, setForm] = useState<Student | 'new' | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const del = useDeleteStudent();
  const canManage = hasPermission(useAuthStore((s) => s.permissions), 'student:manage');
  const canEnroll = hasPermission(useAuthStore((s) => s.permissions), 'enrollment:write');

  const columns: ServerColumn<Student>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Mã HV',
        sortKey: 'code',
        cell: (s) => <span className="font-semibold text-slate-800">{s.code}</span>,
      },
      { id: 'name', header: 'Họ tên', sortKey: 'full_name', cell: (s) => s.full_name || '—' },
      {
        id: 'cccd',
        header: 'CCCD',
        cell: (s) => (s.cccd_number ? `…${s.cccd_number.slice(-4)}` : '—'),
      },
      { id: 'birth', header: 'Năm sinh', cell: (s) => s.birth_year ?? '—' },
      { id: 'phone', header: 'Điện thoại', cell: (s) => s.phone || '—' },
      {
        id: 'ekyc',
        header: 'Định danh',
        cell: (s) =>
          Object.keys((s.ekyc_info ?? {}) as object).length ? (
            <StatusBadge label="Có ekyc" tone="good" />
          ) : (
            <span className="text-muted-foreground">Chưa</span>
          ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (s) => (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Chi tiết"
              aria-label="Chi tiết"
              onClick={() => s.id && setViewingId(s.id)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {canManage && (
              <>
                <Button
                  variant="ghost"
                  className="ops-row-action"
                  title="Chỉnh sửa"
                  aria-label="Chỉnh sửa"
                  onClick={() => setForm(s)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  className="ops-row-action"
                  title="Xoá"
                  aria-label="Xoá"
                  onClick={() => setDeleting(s)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </>
            )}
          </div>
        ),
      },
    ],
    [canManage],
  );

  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Học viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Hồ sơ gốc (student master) tách khỏi ghi danh (enrollment) — một học viên có thể học
            nhiều khoá.
          </p>
        </div>
        <div className="flex gap-2">
          {(canManage || canEnroll) && (
            <Button onClick={() => setIntakeOpen(true)}>
              <QrCode className="h-4 w-4" />
              Tiếp nhận hồ sơ
            </Button>
          )}
          <Can permission="student:manage">
            <Button variant="outline" onClick={() => setForm('new')}>
              <Plus className="h-4 w-4" />
              Thêm hồ sơ
            </Button>
          </Can>
        </div>
      </header>

      <div className="mb-4 flex gap-1 border-b">
        {(
          [
            ['students', 'Hồ sơ học viên'],
            ['enrollments', 'Ghi danh (enrollment)'],
          ] as const
        ).map(([key, label]) => (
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

      {tab === 'students' ? (
        <ServerTable
          data={query.data?.data}
          meta={query.data?.meta}
          columns={columns}
          rowKey={(s) => s.id ?? s.code ?? ''}
          isPending={query.isPending}
          isError={query.isError}
          error={query.error}
          onRetry={() => query.refetch()}
          searchInput={list.searchInput}
          onSearchInput={list.setSearchInput}
          searchPlaceholder="Tìm mã, tên, SĐT, CCCD..."
          sort={list.sort}
          order={list.order}
          onToggleSort={list.toggleSort}
          page={list.page}
          onPage={list.setPage}
          perPage={list.perPage}
          onPerPage={list.setPageSize}
          toolbar={
            <div className="flex flex-wrap gap-2">
              <Input
                className="w-36"
                placeholder="4 số cuối CCCD"
                maxLength={4}
                value={list.filters.cccd_last4 ?? ''}
                onChange={(e) =>
                  list.setFilter(
                    'cccd_last4',
                    e.target.value.replace(/\D/g, '') || undefined,
                  )
                }
                aria-label="4 số cuối CCCD"
              />
              <Select
                value={list.filters.alert ?? ''}
                onChange={(e) => list.setFilter('alert', e.target.value || undefined)}
                aria-label="Lọc cảnh báo"
                className="w-52"
              >
                <option value="">Cảnh báo: tất cả</option>
                {ALERT_GROUPS.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          }
        />
      ) : (
        <EnrollmentsTab />
      )}

      {intakeOpen && <IntakeDialog onClose={() => setIntakeOpen(false)} />}
      {form !== null && <StudentFormDialog student={form} onClose={() => setForm(null)} />}

      <FormDialog
        open={!!viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
        title="Chi tiết học viên"
        className="max-w-4xl"
      >
        {viewingId && <StudentDetail studentId={viewingId} />}
      </FormDialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Xoá hồ sơ ${deleting?.code ?? ''}?`}
        description="Xoá mềm — bị chặn khi học viên còn ghi danh hiệu lực. NĐT chỉ sửa/xoá được hồ sơ dùng chung khi không còn ghi danh ở nhà đầu tư khác."
        pending={del.isPending}
        onConfirm={async () => {
          if (!deleting?.id) return;
          try {
            await del.mutateAsync({ id: deleting.id });
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
            setDeleting(null);
            toast.success('Đã xoá hồ sơ');
          } catch (err) {
            setDeleting(null);
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </section>
  );
}
