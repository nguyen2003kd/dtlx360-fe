import ImportDataButton from './ImportDataDialog';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  BarChart3,
  Camera,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Trash2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { PersonCell, Tabs, SearchSelect, Dropdown } from '@/components/ui/premium-controls';
import { Drawer } from '@/components/shared/Drawer';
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
  useGetEnrollmentProgress,
  useGetEnrollment,
  useUpdateEnrollment,
  useListEnrollments,
  useMarkEnrollmentDocument,
  useUpdateEnrollmentProgress,
} from '@/api/endpoints/enrollments/enrollments';
import type { ProgressDomain } from '@/api/models/progressDomain';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListStudentAlerts } from '@/api/endpoints/alerts/alerts';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import {
  applicationFormHtml,
  commitmentFormHtml,
  printPages,
  trainingContractHtml,
  type IntakePrintData,
} from '@/lib/print';
import {
  useExamHistory,
  useListExamSessions,
} from '@/api/endpoints/examination/examination';
import {
  useListInstructors,
  useUpdateInstructor,
} from '@/api/endpoints/instructors/instructors';
import type {
  CreateStudentRequest,
  DocEntry,
  Enrollment,
  Progress,
  Student,
  UpdateStudentRequest,
} from '@/api/models';
import { ListStudentsAlert } from '@/api/models';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from './common';
import { DomainsTable } from './ProgressDomains';
import { domainLabel, fmtDate } from './format';
import { WORKFLOW_STEP_LABELS as WORKFLOW_STEPS, workflowStepLabel } from '@/lib/workflow-steps';
import { completeIntake } from './student-intake';
import { EnrollmentDocumentsPanel, DOC_TYPES, type DocType } from './EnrollmentDocumentsPanel';

const ALERT_GROUPS: Array<[ListStudentsAlert, string]> = [
  [ListStudentsAlert.health_check_expired, 'Khám SK hết hạn'],
  [ListStudentsAlert.dossier_incomplete, 'Hồ sơ chưa đủ'],
  [ListStudentsAlert.c08_violations, 'Vi phạm C08'],
  [ListStudentsAlert.ekyc_unverified, 'Chưa xác thực định danh'],
  [ListStudentsAlert.progress_below_standard, 'Tiến độ thấp'],
  [ListStudentsAlert.cccd_address_changed, 'CCCD đổi địa chỉ'],
];

function stepLabel(step?: number) {
  return workflowStepLabel(step);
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
      pending={pending}
      title={isNew ? 'Tạo hồ sơ học viên riêng' : `Sửa hồ sơ ${editing?.code ?? ''}`}
      className={!isNew ? 'max-w-4xl' : undefined}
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
            hint="Số CCCD là duy nhất trên hệ thống — không cho phép tạo trùng."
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
        {isNew && (
          <p className="rounded-md border border-emerald-200 bg-emerald-50/50 p-2.5 text-xs text-muted-foreground">
            Mẹo: Nút <b>Tạo hồ sơ riêng</b> chỉ lưu thông tin cá nhân cơ bản. Nếu muốn quét QR CCCD, chọn
            khóa học, gán giáo viên và đánh dấu giấy tờ ngay trong một bước, hãy dùng nút{' '}
            <b>Tiếp nhận &amp; ghi danh</b>. Sau khi ghi danh khóa học, bạn có thể tải lên Ảnh chân dung,
            bản chụp CCCD và giấy khám sức khỏe.
          </p>
        )}
        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Đóng
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? 'Đang lưu...' : isNew ? 'Tạo hồ sơ' : 'Lưu thông tin cá nhân'}
          </Button>
        </div>
      </form>
      {!isNew && editing?.id && (
        <div className="ops-dialog-form mt-2 border-t pt-4">
          <StudentInlineDossierSection studentId={editing.id} />
        </div>
      )}
    </FormDialog>
  );
}

function StudentInlineDossierSection({ studentId }: { studentId: string }) {
  const perms = useAuthStore((s) => s.permissions);
  const canReadEnrollments = hasPermission(perms, 'enrollment:read');
  const canReadCourses = hasPermission(perms, 'course:read');
  const q = useListStudentEnrollments(
    studentId,
    { per_page: 50 },
    { query: { enabled: canReadEnrollments } },
  );
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: canReadCourses } },
  );
  const [selectedId, setSelectedId] = useState<string>('');
  const [editingMetaId, setEditingMetaId] = useState<string>('');

  if (!canReadEnrollments) return null;
  if (q.isPending) return <Loading label="Đang tải hồ sơ giấy tờ theo khóa học..." />;
  const rows = q.data?.data ?? [];
  if (!rows.length) {
    return (
      <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">Ảnh chân dung, tệp CCCD &amp; giấy tờ đính kèm</p>
        <p className="mt-1">
          Học viên này chưa được ghi danh vào khóa học nào. Hãy bấm menu <b>⋯ → Ghi danh vào khoá</b>{' '}
          trên dòng học viên để gắn khóa học, sau đó tải lên Ảnh chân dung, CCCD, Giấy khám sức khỏe và
          các biểu mẫu hồ sơ ngay tại đây.
        </p>
      </div>
    );
  }
  const active = rows.find((r) => r.id === selectedId) ?? rows[0];
  const courseName = (cid?: string) =>
    (courses.data?.data ?? []).find((c) => c.id === cid)?.code ?? 'Khóa đang học';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Ảnh chân dung, CCCD &amp; giấy tờ hồ sơ
          </h3>
          {rows.length === 1 && (
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
              {courseName(active.course_id)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rows.length > 1 && (
            <Select
              value={active.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              aria-label="Chọn khóa ghi danh"
              className="w-44"
            >
              {rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {courseName(r.course_id)}
                </option>
              ))}
            </Select>
          )}
          {active.id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditingMetaId(active.id ?? '')}
            >
              <Pencil className="h-3.5 w-3.5" />
              Giáo viên &amp; Ngày khám SK
            </Button>
          )}
        </div>
      </div>
      <EnrollmentDocumentsPanel key={active.id} enrollment={active} />
      {editingMetaId && (
        <EnrollmentEditDialog id={editingMetaId} onClose={() => setEditingMetaId('')} />
      )}
    </div>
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
  // [Alignment-02 §7/HDSD §11.1] Hai vai trò riêng biệt: giáo viên
  // phụ trách (instructor_id) và đầu mối nộp hồ sơ
  // (contact_instructor_id — lịch cabin/DAT xếp theo đầu mối).
  instructor_id: z.string(),
  contact_instructor_id: z.string(),
  health_check_date: z.string(),
});
type IntakeValues = z.infer<typeof intakeSchema>;

// Giấy tờ đánh dấu đã nhận lúc tiếp nhận — đúng danh mục §11.1.
const INTAKE_RECEIVED_DOCS: DocType[] = [
  'portrait',
  'cccd',
  'health_check',
  'application_form',
  'commitment',
  'training_contract',
];

function IntakeDialog({ onClose, existing }: { onClose: () => void; existing?: Student }) {
  const [savedId, setSavedId] = useState<string | null>(existing?.id ?? null);
  const savedIdRef = useRef<string | null>(existing?.id ?? null);
  const inFlight = useRef(false);
  const [uncertain, setUncertain] = useState(false);
  const permissions = useAuthStore((state) => state.permissions);
  const parseQR = useParseStudentQR();
  const parseQRImage = useParseStudentQRImage();
  const qrImageInput = useRef<HTMLInputElement>(null);
  const createStudent = useCreateStudent();
  const createEnrollment = useCreateEnrollment();
  const markDoc = useMarkEnrollmentDocument();
  const courses = useListCourses(
    { per_page: 100, status: 'OPEN' },
    { query: { enabled: permissions.has('course:read') } },
  );
  const investors = useListInvestors(
    { per_page: 100 },
    { query: { enabled: permissions.has('investor:read') } },
  );
  const instructors = useListInstructors(
    { per_page: 100 },
    { query: { enabled: permissions.has('instructor:read') } },
  );
  const updateInstructor = useUpdateInstructor();
  const canWriteInstructor = permissions.has('instructor:manage');
  const [receivedDocs, setReceivedDocs] = useState<Set<DocType>>(() => new Set());
  const [cccdWarning, setCccdWarning] = useState('');
  const pending =
    createStudent.isPending ||
    createEnrollment.isPending ||
    markDoc.isPending ||
    parseQR.isPending ||
    parseQRImage.isPending;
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
      code: existing?.code ?? '',
      full_name: existing?.full_name ?? '',
      cccd_number: existing?.cccd_number ?? '',
      birth_year: existing?.birth_year ? String(existing.birth_year) : '',
      phone: existing?.phone ?? '',
      address: existing?.address ?? '',
      course_id: '',
      investor_id: '',
      instructor_id: '',
      contact_instructor_id: '',
      health_check_date: '',
    },
  });

  const selectedInstructor = (instructors.data?.data ?? []).find(
    (t) => t.id === watch('contact_instructor_id'),
  );

  const applyParsed = (d: NonNullable<Awaited<ReturnType<typeof parseQR.mutateAsync>>>) => {
    if (d.cccd_number) setValue('cccd_number', d.cccd_number);
    if (d.full_name) setValue('full_name', d.full_name);
    if (d.birth_year) setValue('birth_year', String(d.birth_year));
    if (d.address) setValue('address', d.address);
    if (d.cccd_exists && d.existing_student_id && d.existing_student_code) {
      savedIdRef.current = d.existing_student_id;
      setSavedId(d.existing_student_id);
      setValue('code', d.existing_student_code);
      setCccdWarning(
        d.address_differs
          ? 'Địa chỉ QR khác hồ sơ đã lưu. Kiểm tra và cập nhật tại màn hình hồ sơ nếu cần; ghi danh không sửa thông tin gốc.'
          : 'Đã tìm thấy hồ sơ trong phạm vi của bạn. Chỉ tạo ghi danh mới.',
      );
    } else if (d.cccd_exists) {
      setCccdWarning(
        `CCCD ${d.cccd_number} đã có hồ sơ${d.existing_student_code ? ` (${d.existing_student_code})` : ' ngoài phạm vi của bạn'} — mở hồ sơ hiện có để ghi danh, không tạo trùng.`,
      );
    }
    toast.success('Đã đọc QR — kiểm tra lại trước khi lưu (đọc QR ≠ xác thực định danh)');
  };

  const onParseQR = async () => {
    const raw = watch('qr_data').trim();
    if (!raw || pending || savedIdRef.current || inFlight.current) return;
    setCccdWarning('');
    try {
      const d = await parseQR.mutateAsync({ data: { qr_data: raw } });
      if (d) applyParsed(d);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onPickQRImage = async (file: File | undefined) => {
    if (!file || pending || savedIdRef.current || inFlight.current) return;
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 100 * 1024 * 1024) {
      toast.error('Chọn ảnh JPEG/PNG không quá 100 MB.');
      return;
    }
    setCccdWarning('');
    try {
      const d = await parseQRImage.mutateAsync({ data: { file } });
      if (d) applyParsed(d);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (pending || inFlight.current || uncertain || (!savedIdRef.current && cccdWarning)) return;
    if (
      !permissions.has('enrollment:write') ||
      (!savedIdRef.current && !permissions.has('student:manage'))
    )
      return;
    inFlight.current = true;
    const studentData: CreateStudentRequest = {
      code: values.code.trim(),
      full_name: values.full_name.trim(),
      ...(values.cccd_number ? { cccd_number: values.cccd_number.trim() } : {}),
      ...(values.birth_year ? { birth_year: Number(values.birth_year) } : {}),
      ...(values.phone ? { phone: values.phone } : {}),
      ...(values.address ? { address: values.address } : {}),
    };
    try {
      await completeIntake(
        savedIdRef.current,
        studentData,
        {
          course_id: values.course_id,
          ...(values.investor_id ? { investor_id: values.investor_id } : {}),
          ...(values.instructor_id ? { instructor_id: values.instructor_id } : {}),
          ...(values.contact_instructor_id ? { contact_instructor_id: values.contact_instructor_id } : {}),
          ...(values.health_check_date ? { health_check_date: values.health_check_date } : {}),
        },
        {
          createStudent: async (data) => {
            const res = await createStudent.mutateAsync({ data });
            if (!res.data?.id) {
              setUncertain(true);
              void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
            }
            return res.data?.id;
          },
          onStudentSaved: (id) => {
            savedIdRef.current = id;
            setSavedId(id);
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
          },
          createEnrollment: async (data) => {
            const result = await createEnrollment.mutateAsync({ data });
            const eid = result.data?.id;
            if (eid) {
              const outcomes = await Promise.allSettled([...receivedDocs].map((docType) => markDoc.mutateAsync({ id: eid, docType, data: { has_paper: true } })));
              if (outcomes.some((outcome) => outcome.status === 'rejected')) toast.error('Đã ghi danh, một số giấy tờ chưa được đánh dấu. Kiểm tra lại hồ sơ.');
            }
            return result;
          },
        },
      );
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
      toast.success('Đã ghi danh học viên vào khoá');
      onClose();
    } catch (err) {
      if (savedIdRef.current) {
        setError('root', {
          type: 'server',
          message: `Hồ sơ đã được lưu. Có thể sửa thông tin ghi danh và thử lại: ${getErrorMessage(err)}`,
        });
      } else if (toApiError(err).code === 'CONFLICT') {
        setError('cccd_number', {
          type: 'server',
          message: 'CCCD hoặc mã đã tồn tại — chọn hồ sơ hiện có để ghi danh.',
        });
      } else if (!applyServerValidation(err, setError)) {
        setError('root', { type: 'server', message: getErrorMessage(err) });
      }
    } finally {
      inFlight.current = false;
    }
  });

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !pending && !inFlight.current && onClose()}
      pending={pending}
      title={savedId ? 'Ghi danh hồ sơ hiện có' : 'Tiếp nhận hồ sơ + ghi danh'}
      description="Quét hoặc dán dữ liệu mã QR trên thẻ CCCD (từ máy quét/ứng dụng) hoặc nhập thủ công. Hệ thống giải mã nội bộ an toàn, không gửi dữ liệu ra bên ngoài."
      className="max-w-4xl"
    >
      {/* [§11.1] Luồng hai bước theo tài liệu: hồ sơ gốc khai báo ở
          hệ thống của Sở trước, DTLX 360 chỉ ghi nhận để theo dõi —
          không giả lập xác nhận từ hệ thống Sở. */}
      <p className="mb-3 rounded-md bg-blue-50 p-2 text-sm text-blue-800">
        Hồ sơ học viên được nhập vào hệ thống quản lý, giám sát đào
        tạo lái xe của Sở trước, sau đó ghi nhận vào DTLX 360 để theo
        dõi. Khi Lưu, phần mềm kiểm tra lưu lượng của nhà đầu tư — hết
        lưu lượng sẽ báo.
      </p>
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        {!savedId && (
          <div className="rounded-md border p-3">
            <Field
              label="Payload QR CCCD"
              hint="Dạng: cccd|cmnd_cũ|họ tên|ddMMyyyy|giới tính|địa chỉ|…"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  className="flex-1"
                  placeholder="0790…|…|NGUYEN VAN A|01011990|Nam|…|…"
                  {...register('qr_data')}
                />
                <Button type="button" variant="outline" onClick={onParseQR} disabled={pending}>
                  <QrCode className="h-4 w-4" />
                  {parseQR.isPending ? 'Đang đọc...' : 'Đọc QR'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => qrImageInput.current?.click()}
                  disabled={pending}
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
              Ảnh thẻ CCCD chứa mã QR (JPEG/PNG ≤ 100 MB) — giải mã phía máy chủ, ảnh không được lưu
              lại.
            </p>
            {cccdWarning && (
              <p role="alert" className="mt-2 rounded-md bg-amber-50 p-2 text-sm text-amber-800">
                {cccdWarning}
              </p>
            )}
          </div>
        )}
        {savedId && (
          <p role="status" className="rounded-md border p-3 text-sm">
            Hồ sơ gốc đã có. Không tạo lại hoặc sửa hồ sơ tại bước này. {cccdWarning}
          </p>
        )}

        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-3">
          <Field label="Mã học viên" required error={errors.code?.message}>
            <Input placeholder="HV-2026-001" readOnly={!!savedId} {...register('code')} />
          </Field>
          <Field
            label="Họ tên"
            required
            error={errors.full_name?.message}
            className="sm:col-span-2"
          >
            <Input readOnly={!!savedId} {...register('full_name')} />
          </Field>
          <Field label="Số CCCD" error={errors.cccd_number?.message}>
            <Input readOnly={!!savedId} {...register('cccd_number')} />
          </Field>
          <Field label="Năm sinh" error={errors.birth_year?.message}>
            <Input type="number" min={1900} readOnly={!!savedId} {...register('birth_year')} />
          </Field>
          <Field label="Điện thoại" error={errors.phone?.message}>
            <Input readOnly={!!savedId} {...register('phone')} />
          </Field>
          <Field label="Địa chỉ" error={errors.address?.message} className="sm:col-span-3">
            <Input readOnly={!!savedId} {...register('address')} />
          </Field>
        </fieldset>

        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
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
            label="Giáo viên phụ trách"
            error={errors.instructor_id?.message}
            hint="GV dạy/phụ trách học viên — khác với đầu mối nộp hồ sơ"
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
          <Field
            label="Đầu mối nộp hồ sơ (thầy)"
            error={errors.contact_instructor_id?.message}
            hint={
              selectedInstructor
                ? `SĐT: ${selectedInstructor.phone ?? '—'} · Zalo: ${selectedInstructor.has_zalo ? 'Có' : 'Không'} · Lịch cabin/DAT xếp theo đầu mối này`
                : 'Lịch cabin, DAT được xếp theo đầu mối này'
            }
          >
            <Select {...register('contact_instructor_id')}>
              <option value="">Chưa phân công</option>
              {(instructors.data?.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.full_name}
                </option>
              ))}
            </Select>
            {/* ORM-049 ([D] §11.1) — toggle "Thầy có Zalo" ngay tại
                intake: PATCH instructor.has_zalo của đầu mối đang
                chọn (chỉ khi có quyền instructor:write). */}
            {selectedInstructor?.id && canWriteInstructor && (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!selectedInstructor.has_zalo}
                  disabled={updateInstructor.isPending}
                  onChange={(e) =>
                    updateInstructor.mutate(
                      {
                        id: selectedInstructor.id!,
                        data: { has_zalo: e.target.checked },
                      },
                      {
                        onSuccess: () => {
                          toast.success(
                            e.target.checked
                              ? 'Đã đánh dấu thầy có Zalo'
                              : 'Đã bỏ đánh dấu Zalo',
                          );
                          void queryClient.invalidateQueries({
                            queryKey: ['/api/v1/instructors'],
                          });
                        },
                        onError: (err) => toast.error(getErrorMessage(err)),
                      },
                    )
                  }
                />
                Thầy có Zalo
              </label>
            )}
          </Field>
          <Field label="Ngày khám sức khoẻ" error={errors.health_check_date?.message}>
            <Input type="date" {...register('health_check_date')} />
          </Field>
        </fieldset>

        {/* [§11.1] Đánh dấu giấy tờ bản giấy đã nhận khi tiếp nhận —
            ghi has_paper, không phải upload file. */}
        <fieldset className="space-y-2 rounded-md border p-3">
          <legend className="px-1 text-xs font-medium text-muted-foreground">
            Giấy tờ đã nhận (bản giấy)
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {INTAKE_RECEIVED_DOCS.map((dt) => {
              const label =
                DOC_TYPES.find(([k]) => k === dt)?.[1] ?? dt;
              const checked = receivedDocs.has(dt);
              return (
                <label
                  key={dt}
                  className="flex items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setReceivedDocs((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.add(dt);
                        else n.delete(dt);
                        return n;
                      })
                    }
                  />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>

        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending || uncertain || (!savedId && !!cccdWarning)}>
            {pending ? 'Đang xử lý...' : savedId ? 'Ghi danh' : 'Tiếp nhận & ghi danh'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

// ---------- Per-student alerts (ORM-054 / [D] §11.3) ----------

function StudentAlertsCard({ studentId }: { studentId: string }) {
  const q = useListStudentAlerts(
    { student_id: studentId },
    { query: { retry: false } },
  );
  const items = Object.values(q.data?.data?.groups ?? {}).flat();
  return (
    <div className="mt-4 rounded-md border p-3">
      <h3 className="mb-2 text-sm font-semibold">Cảnh báo của học viên</h3>
      {q.isPending && <Loading label="Đang tải cảnh báo..." />}
      {q.isError && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(q.error)}
        </p>
      )}
      {q.data && !items.length && (
        <p className="text-sm text-muted-foreground">Không có cảnh báo.</p>
      )}
      {items.map((a, i) => (
        <div key={i} className="border-b py-2 text-sm last:border-none">
          <div className="flex items-center gap-2">
            <StatusBadge
              label={a.severity === 'GAP' ? 'Gấp' : 'Chú ý'}
              tone={a.severity === 'GAP' ? 'bad' : 'warn'}
            />
            <span className="font-medium">{a.action ?? ''}</span>
          </div>
          {a.detail && (
            <p className="mt-1 text-muted-foreground">{a.detail}</p>
          )}
          {(a.missing ?? []).length > 0 && (
            <p className="mt-1 text-muted-foreground">
              Thiếu: {a.missing!.join(', ')}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

// ---------- Enrollment progress (5 chỉ số BC-03 §6) ----------

function ProgressPanel({ enrollment }: { enrollment: Enrollment }) {
  const q = useGetEnrollmentProgress(enrollment.id ?? '');
  const canWrite = hasPermission(
    useAuthStore((s) => s.permissions),
    'enrollment:write',
  );
  const save = useUpdateEnrollmentProgress();
  const [manual, setManual] = useState<{
    theory?: string; cabin?: string; km?: string; night?: string; auto?: string;
  } | null>(null);
  const enrollmentId = enrollment.id ?? '';
  if (q.isPending) return <Loading label="Đang tải tiến độ..." />;
  if (q.isError)
    return (
      <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const view = q.data?.data;
  if (!view) return <EmptyState title="Chưa có dữ liệu tiến độ" />;
  // Record nguồn MANUAL (key "manual") — giá trị nhập tay hiện có;
  // totals = records import/lịch + record này (ORM-056).
  const manualRec = (d?: ProgressDomain) =>
    d?.records?.find((r) => r.key === 'manual');
  const startEdit = () =>
    setManual({
      theory: String(manualRec(view.progress?.theory)?.hours ?? ''),
      cabin: String(manualRec(view.progress?.cabin)?.hours ?? ''),
      km: String(manualRec(view.progress?.dat)?.km ?? ''),
      night: String(manualRec(view.progress?.dat)?.night_hours ?? ''),
      auto: String(manualRec(view.progress?.dat)?.auto_hours ?? ''),
    });
  const num = (s?: string) =>
    s === undefined || s.trim() === '' ? undefined : Number(s);
  const onSave = async () => {
    if (!manual) return;
    const body = {
      theory_hours: num(manual.theory),
      cabin_hours: num(manual.cabin),
      dat_km: num(manual.km),
      dat_night_hours: num(manual.night),
      dat_auto_hours: num(manual.auto),
    };
    for (const v of Object.values(body)) {
      if (v !== undefined && (Number.isNaN(v) || v < 0)) {
        toast.error('Giá trị phải là số không âm.');
        return;
      }
    }
    try {
      await save.mutateAsync({ id: enrollmentId, data: body });
      toast.success('Đã lưu tiến độ nhập tay');
      setManual(null);
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/enrollments/${enrollmentId}/progress`],
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  const fields: ['theory' | 'cabin' | 'km' | 'night' | 'auto', string][] = [
    ['theory', 'Giờ lý thuyết'],
    ['cabin', 'Giờ cabin'],
    ['km', 'Km DAT'],
    ['night', 'Giờ DAT ban đêm'],
    ['auto', 'Giờ DAT số tự động'],
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          label={view.ready_for_exam ? 'Đủ định mức đào tạo' : 'Chưa đủ điều kiện'}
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
        Đối chiếu với định mức chương trình cố định của khoá học — “đủ định mức” ở đây là đánh giá
        giờ học/km tích lũy, chưa thay thế bước xét tốt nghiệp chính thức.
      </p>
      <DomainsTable domains={view.domains} />
      {canWrite && (
        <div className="rounded-md border p-3">
          <p className="mb-2 text-xs font-medium">Nhập tay tiến độ</p>
          {manual === null ? (
            <Button variant="outline" onClick={startEdit}>
              Nhập tay giờ/km
            </Button>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {fields.map(([k, label]) => (
                  <Field key={k} label={label}>
                    <Input
                      type="number"
                      min={0}
                      step="0.5"
                      value={manual[k] ?? ''}
                      onChange={(e) =>
                        setManual((m) => m && { ...m, [k]: e.target.value })
                      }
                    />
                  </Field>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Giờ/km nhập tay cộng vào dữ liệu import — lưu lại thay thế lần nhập trước.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setManual(null)}>
                  Huỷ
                </Button>
                <Button onClick={() => void onSave()} disabled={save.isPending}>
                  {save.isPending ? 'Đang lưu...' : 'Lưu tiến độ'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Enrollment documents (hồ sơ giấy tờ) ----------

// ---------- Student detail ----------

// ---------- Enrollment exam history (ORM-057/058/062 — [D] §11.3
// thẻ Tốt nghiệp + thẻ Sát hạch + tiền thi lại) ----------

const EXAM_PART_LABELS: Record<string, string> = {
  LT: 'Lý thuyết',
  SH: 'Sa hình',
  DT: 'Đường trường',
  MP: 'Mô phỏng',
};
const examPartLabel = (code: string) => EXAM_PART_LABELS[code] ?? code;
const PART_RESULT_LABELS: Record<string, string> = {
  PASS: 'Đạt',
  FAIL: 'Trượt',
  ABSENT: 'Vắng',
  NOT_TAKEN: 'Chưa thi',
};

function EnrollmentExamHistory({ enrollmentId }: { enrollmentId: string }) {
  const q = useExamHistory(enrollmentId, { query: { retry: false } });
  const sessions = useListExamSessions({ per_page: 100 });
  const sessionById = new Map(
    (sessions.data?.data ?? []).map((s) => [s.id, s]),
  );
  if (q.isPending) return <Loading label="Đang tải kết quả..." />;
  if (q.isError)
    return (
      <p role="alert" className="p-2 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const rows = q.data?.data ?? [];
  if (!rows.length)
    return (
      <p className="p-2 text-sm text-muted-foreground">
        Chưa có kỳ tốt nghiệp/sát hạch nào.
      </p>
    );
  const grad = rows.filter((r) => r.session_type === 'GRADUATION');
  const official = rows.filter((r) => r.session_type === 'OFFICIAL_EXAM');
  const renderRow = (c: (typeof rows)[number]) => {
    const sess = c.session_id ? sessionById.get(c.session_id) : undefined;
    const scores = c.scores ?? {};
    const entries = Object.entries(scores);
    const remaining = entries
      .filter(([, v]) => v.result && v.result !== 'PASS')
      .map(([k]) => examPartLabel(k));
    return (
      <div key={c.id} className="border-b py-2 text-sm last:border-none">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            label={c.result_status ?? '—'}
            tone={
              c.result_status === 'PASS'
                ? 'good'
                : c.result_status === 'FAIL'
                  ? 'bad'
                  : 'muted'
            }
          />
          {sess?.exam_date && <span>{fmtDate(sess.exam_date)}</span>}
          {sess?.name && (
            <span className="text-muted-foreground">{sess.name}</span>
          )}
          {c.sbd && <span>SBD {c.sbd}</span>}
        </div>
        {entries.length > 0 && (
          <p className="mt-1 text-muted-foreground">
            {entries
              .map(([k, v]) =>
                `${examPartLabel(k)}: ${v.score ?? '—'} (${PART_RESULT_LABELS[v.result ?? ''] ?? v.result ?? '—'})`,
              )
              .join(' · ')}
          </p>
        )}
        {remaining.length > 0 && (
          <p className="mt-1 text-amber-700">
            Phần còn phải thi: {remaining.join(', ')}
          </p>
        )}
        {(c.fee_amount ?? 0) > 0 && (
          <p className="mt-1 text-muted-foreground">
            Lệ phí thi lại: phải nộp {(c.fee_amount ?? 0).toLocaleString('vi-VN')}đ · đã nộp{' '}
            {(c.fee_paid ?? 0).toLocaleString('vi-VN')}đ
          </p>
        )}
      </div>
    );
  };
  // ORM-062 — tổng hợp phí thi lại của riêng HV trong hồ sơ.
  const feeDue = official.reduce((s, c) => s + (c.fee_amount ?? 0), 0);
  const feePaid = official.reduce((s, c) => s + (c.fee_paid ?? 0), 0);
  return (
    <div className="space-y-3">
      <div>
        <h4 className="text-sm font-semibold">Tốt nghiệp</h4>
        {grad.length ? (
          grad.map(renderRow)
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có.</p>
        )}
      </div>
      <div>
        <h4 className="text-sm font-semibold">Sát hạch</h4>
        {official.length ? (
          official.map(renderRow)
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có.</p>
        )}
        {official.length > 0 && (
          <p className="mt-1 text-sm">
            Tiền thi lại: phải nộp <b>{feeDue.toLocaleString('vi-VN')}đ</b> · đã nộp{' '}
            <b>{feePaid.toLocaleString('vi-VN')}đ</b>
            {feeDue > feePaid && (
              <span className="text-amber-700">
                {' '}
                — còn thiếu {(feeDue - feePaid).toLocaleString('vi-VN')}đ
              </span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function EnrollmentRows({ studentId }: { studentId: string }) {
  const perms = useAuthStore((s) => s.permissions);
  const q = useListStudentEnrollments(studentId, { per_page: 50 });
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'course:read') } },
  );
  const [expanded, setExpanded] = useState<string | null>(null);
  const [docsOpenId, setDocsOpenId] = useState<string | null>(null);
  const [editingMetaId, setEditingMetaId] = useState<string>('');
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
            <th>Khám SK</th>
            <th>Giấy tờ</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => {
            const docs = (e.documents ?? {}) as Record<string, DocEntry | undefined>;
            const present = Object.values(docs).filter((d) => d?.file_key || d?.has_paper).length;
            const open = expanded === e.id;
            const docsOpen = docsOpenId === e.id;
            return (
              <Fragment key={e.id}>
                <tr>
                  <td className="font-medium">{courseName(e.course_id)}</td>
                  <td>{stepLabel(e.workflow_step)}</td>
                  <td>{fmtDate(e.health_check_date)}</td>
                  <td>{present} mục</td>
                  <td>
                    {e.id && (
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          variant={docsOpen ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => {
                            setDocsOpenId(docsOpen ? null : e.id!);
                            setExpanded(null);
                          }}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {docsOpen ? 'Đóng giấy tờ' : 'Ảnh & giấy tờ'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingMetaId(e.id!)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          GV &amp; Khám SK
                        </Button>
                        <Button
                          variant="soft"
                          size="sm"
                          onClick={() => {
                            setExpanded(open ? null : e.id!);
                            setDocsOpenId(null);
                          }}
                        >
                          {open ? 'Thu gọn' : 'Kết quả thi'}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
                {docsOpen && e.id && (
                  <tr>
                    <td colSpan={5} className="bg-muted/30 p-3">
                      <EnrollmentDocumentsPanel enrollment={e} />
                    </td>
                  </tr>
                )}
                {open && e.id && (
                  <tr>
                    <td colSpan={5} className="bg-muted/40 px-4">
                      <EnrollmentExamHistory enrollmentId={e.id} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {editingMetaId && (
        <EnrollmentEditDialog id={editingMetaId} onClose={() => setEditingMetaId('')} />
      )}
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
              <StatusBadge label="Đã ghi nhận định danh" tone="good" />
            ) : (
              <StatusBadge label="Chưa xác thực" tone="warn" />
            )}
          </DetailRow>
          <EkycPanel studentId={studentId} ekyc={ekyc} />
          <DetailRow label="Vi phạm C08">
            {(s.violations ?? []).length ? `${s.violations!.length} bản ghi` : 'Không'}
          </DetailRow>
          <DetailRow label="Đổi địa chỉ trên CCCD">
            {s.cccd_address_changed ? 'Có' : 'Không'}
          </DetailRow>
          {/* ORM-054 ([D] §11.3 thẻ Thông tin) — cảnh báo của riêng
              HV trong hồ sơ, cùng nguồn với trang Cảnh báo chung. */}
          <StudentAlertsCard studentId={studentId} />
        </div>
      )}
      {tab === 'enrollments' && (
        <div className="space-y-3">
          <EnrollmentRows studentId={studentId} />
          <p className="text-xs text-muted-foreground">
            Bấm <b>Ảnh &amp; giấy tờ</b> ngay trên dòng khóa học để tải lên hoặc xem Ảnh chân dung,
            CCCD, Giấy khám sức khỏe và các biểu mẫu pháp lý.
          </p>
        </div>
      )}
    </div>
  );
}

// [Alignment-02 §9/HDSD §11.3+§18.2] Ghi nhận xác thực định danh —
// status/method/verified_at/note. Không tích hợp VNeID/chip reader/
// nhận diện mặt; đọc QR ≠ xác thực.
const EKYC_METHODS: Array<[string, string]> = [
  ['CHIP_READER', 'Đầu đọc chip'],
  ['VNEID', 'VNeID'],
  ['FACE_RECOGNITION', 'Nhận diện khuôn mặt'],
];

function EkycPanel({
  studentId,
  ekyc,
}: {
  studentId: string;
  ekyc: Record<string, unknown>;
}) {
  const canManage = hasPermission(
    useAuthStore((s) => s.permissions),
    'student:manage',
  );
  const update = useUpdateStudent();
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<string>(
    (ekyc.status as string) ?? 'UNVERIFIED',
  );
  const [method, setMethod] = useState<string>(
    (ekyc.method as string) ?? '',
  );
  const [verifiedAt, setVerifiedAt] = useState<string>(
    (ekyc.verified_at as string) ?? '',
  );
  const [note, setNote] = useState<string>((ekyc.note as string) ?? '');

  const methodLabel = (m: unknown) =>
    EKYC_METHODS.find(([k]) => k === m)?.[1] ?? (m ? String(m) : '—');
  const verified = ekyc.status === 'VERIFIED';

  const save = () => {
    const payload: Record<string, unknown> = { status };
    if (status === 'VERIFIED') {
      payload.method = method || null;
      payload.verified_at = verifiedAt || null;
      payload.note = note || null;
    } else {
      payload.method = null;
      payload.verified_at = null;
      payload.note = note || null;
    }
    update.mutate(
      { id: studentId, data: { ekyc_info: payload } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({
            queryKey: ['/api/v1/students'],
          });
          setEditing(false);
          toast.success('Đã ghi nhận trạng thái định danh');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="mt-1 rounded-md border p-3">
      {!editing ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge
            label={verified ? 'Đã xác thực' : 'Chưa xác thực'}
            tone={verified ? 'good' : 'warn'}
          />
          <span>Cách: {methodLabel(ekyc.method)}</span>
          <span>
            Ngày:{' '}
            {ekyc.verified_at ? fmtDate(String(ekyc.verified_at)) : '—'}
          </span>
          {!!ekyc.note && <span className="text-muted-foreground">Ghi chú: {String(ekyc.note)}</span>}
          {canManage && (
            <Button
              variant="outline"
              className="ml-auto"
              onClick={() => setEditing(true)}
            >
              Cập nhật
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Trạng thái xác thực" required>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="UNVERIFIED">Chưa xác thực</option>
              <option value="VERIFIED">Đã xác thực</option>
            </Select>
          </Field>
          <Field label="Phương thức">
            <Select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              disabled={status !== 'VERIFIED'}
            >
              <option value="">—</option>
              {EKYC_METHODS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày xác thực">
            <Input
              type="date"
              value={verifiedAt}
              onChange={(e) => setVerifiedAt(e.target.value)}
              disabled={status !== 'VERIFIED'}
            />
          </Field>
          <Field label="Ghi chú">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button
              variant="outline"
              onClick={() => setEditing(false)}
            >
              Huỷ
            </Button>
            <Button onClick={save} disabled={update.isPending}>
              {update.isPending ? 'Đang lưu...' : 'Lưu định danh'}
            </Button>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        DTLX 360 chỉ ghi nhận trạng thái xác thực — không tích hợp
        VNeID/đầu đọc chip/nhận diện khuôn mặt; đọc QR CCCD không phải
        xác thực định danh.
      </p>
    </div>
  );
}

// ---------- Enrollment tab (list + filters + delete + docs) ----------

function EnrollmentEditDialog({ id, onClose }: { id: string; onClose: () => void }) {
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

function EnrollmentsTab() {
  // ORM-073 — deep-link từ Quy trình khóa học: ?course_id&workflow_step
  // pre-fill bộ lọc (bấm số HV từng bước → danh sách tương ứng).
  const [searchParams] = useSearchParams();
  const list = useServerList<{
    course_id?: string;
    investor_id?: string;
    instructor_id?: string;
    workflow_step?: string;
  }>({
    perPage: 10,
    sort: 'created_at',
    order: 'desc',
    filters: {
      course_id: searchParams.get('course_id') ?? undefined,
      workflow_step: searchParams.get('workflow_step') ?? undefined,
    },
  });
  const params = {
    ...list.params,
    ...(list.filters.workflow_step ? { workflow_step: Number(list.filters.workflow_step) } : {}),
  };
  const perms = useAuthStore((s) => s.permissions);
  const query = useListEnrollments(params);
  const students = useListStudents(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'student:read') } },
  );
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'course:read') } },
  );
  const investors = useListInvestors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'investor:read') } },
  );
  const instructors = useListInstructors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'instructor:read') } },
  );
  const [deleting, setDeleting] = useState<Enrollment | null>(null);
  const [docsFor, setDocsFor] = useState<Enrollment | null>(null);
  const [editingEnrollmentId, setEditingEnrollmentId] = useState('');
  const [progressFor, setProgressFor] = useState<Enrollment | null>(null);
  const [printFor, setPrintFor] = useState<Enrollment | null>(null);
  const canReadSetting = hasPermission(
    useAuthStore((s) => s.permissions),
    'setting:read',
  );
  const centerSetting = useGetSetting('center.info', {
    query: { enabled: canReadSetting && !!printFor },
  });
  const printStudentQ = useGetStudent(printFor?.student_id ?? '', {
    query: { enabled: !!printFor?.student_id },
  });
  const del = useDeleteEnrollment();
  const permissions = useAuthStore((s) => s.permissions);
  const role = useAuthStore((s) => s.user?.role);
  const canWrite = hasPermission(permissions, 'enrollment:write') &&
    !!role && !['INVESTOR','TEACHER','STUDENT','OWNER'].includes(role);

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
        // ORM-052 — cột tiến độ LT/DAT ngay trên danh sách (HDSD
        // §11.2); đọc từ enrollment.progress JSONB.
        id: 'progress',
        header: 'Tiến độ',
        cell: (e) => {
          const p = e.progress as Progress | undefined;
          const th = p?.theory?.hours ?? 0;
          const km = p?.dat?.km ?? 0;
          if (!th && !km)
            return <span className="text-xs text-muted-foreground">—</span>;
          return (
            <span className="text-xs">
              LT {th}h · DAT {km}km
            </span>
          );
        },
      },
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
              title="Ảnh chân dung, CCCD & hồ sơ giấy tờ"
              aria-label="Hồ sơ giấy tờ"
              onClick={() => setDocsFor(e)}
            >
              <FileText className="h-4 w-4" />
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
            {canWrite && e.id && <Button variant="ghost" className="ops-row-action" title="Chỉnh sửa ghi danh"
              aria-label="Chỉnh sửa ghi danh" onClick={() => setEditingEnrollmentId(e.id ?? '')}><Pencil className="h-4 w-4" /></Button>}
            <Button
              variant="ghost"
              className="ops-row-action"
              title="In biểu mẫu tiếp nhận (Đơn / Cam kết / Hợp đồng)"
              aria-label="In biểu mẫu"
              onClick={() => setPrintFor(e)}
            >
              <Printer className="h-4 w-4" />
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
        hideSearch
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
        Bước quy trình được cập nhật tự động theo tiến trình nghiệp vụ (Báo cáo 1, xét tốt nghiệp và sát hạch).
      </p>

      {editingEnrollmentId && canWrite && <EnrollmentEditDialog key={editingEnrollmentId} id={editingEnrollmentId} onClose={() => setEditingEnrollmentId('')} />}
      <FormDialog
        open={!!docsFor}
        onOpenChange={(open) => !open && setDocsFor(null)}
        title="Hồ sơ giấy tờ của ghi danh"
        className="max-w-4xl"
      >
        {docsFor && (
          <EnrollmentDocumentsPanel
            enrollment={(query.data?.data ?? []).find((e) => e.id === docsFor.id) ?? docsFor}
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

      <FormDialog
        open={!!printFor}
        onOpenChange={(open) => !open && setPrintFor(null)}
        title="In biểu mẫu hồ sơ tiếp nhận"
        description="Bản in tự động điền thông tin học viên và khóa học để học viên ký trực tiếp khi nộp hồ sơ."
      >
        {printFor && (() => {
          const st =
            printStudentQ.data?.data ??
            (students.data?.data ?? []).find((x) => x.id === printFor.student_id);
          const co = (courses.data?.data ?? []).find((c) => c.id === printFor.course_id);
          const centerVal = (centerSetting.data?.data?.value ?? {}) as Record<string, string>;
          const pData: IntakePrintData = {
            student_code: st?.code,
            full_name: st?.full_name,
            cccd_number: st?.cccd_number,
            birth_year: st?.birth_year,
            phone: st?.phone,
            address: st?.address,
            course_code: co?.code,
            course_name: co?.name,
            license_class: co?.license_class,
            health_check_date: printFor.health_check_date,
            center_name: centerVal.name,
            center_address: centerVal.address,
            center_phone: centerVal.phone,
          };
          return (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border bg-muted/30 p-3">
                <p className="font-medium">
                  {st?.code ?? '—'} — {st?.full_name ?? 'Đang tải...'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Khóa: {co?.code ?? '—'} ({co?.license_class ?? '—'}) · CCCD:{' '}
                  {st?.cccd_number ?? '—'}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button
                  variant="outline"
                  onClick={() => void printPages(applicationFormHtml(pData))}
                >
                  <Printer className="h-4 w-4" />
                  1. Đơn đề nghị học & sát hạch
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void printPages(commitmentFormHtml(pData))}
                >
                  <Printer className="h-4 w-4" />
                  2. Bản cam kết học viên
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void printPages(trainingContractHtml(pData))}
                >
                  <Printer className="h-4 w-4" />
                  3. Hợp đồng đào tạo lái xe
                </Button>
                <Button
                  onClick={() =>
                    void printPages(
                      [
                        applicationFormHtml(pData),
                        commitmentFormHtml(pData),
                        trainingContractHtml(pData),
                      ].join('\n'),
                    )
                  }
                >
                  <Printer className="h-4 w-4" />
                  In trọn bộ 3 biểu mẫu
                </Button>
              </div>
            </div>
          );
        })()}
      </FormDialog>

      <ConfirmDialog
        confirmLabel="Xóa ghi danh"
        tone="destructive"
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Xoá ghi danh?"
        description="Xoá hồ sơ ghi danh này và hoàn trả lại suất lưu lượng cho nhà đầu tư."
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
  // ORM-073 — ?tab=enrollments từ deep-link bấm số HV từng bước.
  const [tab, setTab] = useState<'students' | 'enrollments'>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'enrollments'
      ? 'enrollments'
      : 'students',
  );
  const [form, setForm] = useState<Student | 'new' | null>(null);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [enrolling, setEnrolling] = useState<Student | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Student | null>(null);
  // ORM-070: deep-link ?student=<id> — trang Cảnh báo mở đúng hồ sơ
  // học viên cần xử lý thay vì trang danh sách chung.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const sid = searchParams.get('student');
    if (sid) {
      setViewingId(sid);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('student');
        return next;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const del = useDeleteStudent();
  const canManage = hasPermission(
    useAuthStore((s) => s.permissions),
    'student:manage',
  );
  const canEnroll = useAuthStore(
    (s) => s.permissions.has('enrollment:write') && s.permissions.has('course:read'),
  );

  const columns: ServerColumn<Student>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Mã HV',
        sortKey: 'code',
        cell: (s) => <span className="font-semibold text-slate-800">{s.code}</span>,
      },
      {
        id: 'name',
        header: 'Họ tên',
        sortKey: 'full_name',
        cell: (s) => <PersonCell name={s.full_name} />,
      },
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
            <StatusBadge label="Đã định danh" tone="good" />
          ) : (
            <span className="text-muted-foreground">Chưa</span>
          ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (s) => (
          <div className="ui-row-actions">
            <Button
              variant="ghost"
              className="ops-row-action"
              size="icon"
              disabled={!s.id}
              title="Xem hồ sơ"
              aria-label={`Xem hồ sơ ${s.full_name ?? s.code ?? ''}`}
              onClick={() => s.id && setViewingId(s.id)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {canManage && s.id && (
              <Button
                variant="ghost"
                size="icon"
                className="ops-row-action"
                aria-label={`Sửa hồ sơ ${s.full_name ?? s.code ?? ''}`}
                title="Sửa hồ sơ"
                onClick={() => setForm(s)}
              >
                <Pencil size={16} />
              </Button>
            )}
            {s.id && (canEnroll || canManage) && (
              <Dropdown
                compact
                label={`Thao tác hồ sơ ${s.full_name ?? s.code ?? ''}`}
                items={[
                  ...(canEnroll && s.id
                    ? [
                        {
                          label: 'Ghi danh vào khoá',
                          icon: <Plus size={16} />,
                          onSelect: () => setEnrolling(s),
                        },
                      ]
                    : []),
                  ...(canManage
                    ? [
                        {
                          label: 'Xoá',
                          icon: <Trash2 size={16} />,
                          danger: true,
                          onSelect: () => setDeleting(s),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </div>
        ),
      },
    ],
    [canManage, canEnroll],
  );

  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Học viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tiếp nhận & ghi danh vào khóa học, hoặc tạo hồ sơ riêng để bổ sung ghi danh sau.
          </p>
        </div>
        <div className="ui-page-actions">
          <ImportDataButton kind="theory" label="Nhập tệp tổng hợp học trực tuyến" />
          {canManage && canEnroll && (
            <Button onClick={() => setIntakeOpen(true)}>
              <QrCode className="h-4 w-4" />
              Tiếp nhận & ghi danh
            </Button>
          )}
          <Can permission="student:manage">
            <Button variant={canEnroll ? 'outline' : 'default'} onClick={() => setForm('new')}>
              <Plus className="h-4 w-4" />
              Tạo hồ sơ riêng
            </Button>
          </Can>
        </div>
      </header>

      <Tabs
        label="Phân hệ học viên"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'students', label: 'Hồ sơ học viên' },
          { value: 'enrollments', label: 'Ghi danh khóa học' },
        ]}
      />

      {tab === 'students' ? (
        <ServerTable
          data={query.data?.data}
          meta={query.data?.meta}
          columns={columns}
          preferenceKey="students-master"
          onResetFilters={list.resetFilters}
          filterKey={JSON.stringify(list.filters)}
          contextActions={(s) => (
            <>
              <Button variant="outline" onClick={() => s.id && setViewingId(s.id)} disabled={!s.id}>
                <Eye size={16} />
                Xem hồ sơ
              </Button>
              {canManage && s.id && (
                <Button variant="outline" onClick={() => setForm(s)}>
                  <Pencil size={16} />
                  Chỉnh sửa
                </Button>
              )}
              {canEnroll && s.id && (
                <Button onClick={() => setEnrolling(s)}>
                  <Plus size={16} />
                  Ghi danh
                </Button>
              )}
            </>
          )}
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
              <div className="w-52 max-w-full">
                <SearchSelect
                  label="Lọc cảnh báo"
                  value={list.filters.alert ?? ''}
                  onChange={(value) =>
                    list.setFilter('alert', (value || undefined) as ListStudentsAlert | undefined)
                  }
                  choices={[
                    { value: '', label: 'Cảnh báo: tất cả' },
                    ...ALERT_GROUPS.map(([value, label]) => ({ value, label })),
                  ]}
                />
              </div>
            </div>
          }
        />
      ) : (
        <EnrollmentsTab />
      )}

      {intakeOpen && <IntakeDialog onClose={() => setIntakeOpen(false)} />}
      {enrolling && <IntakeDialog existing={enrolling} onClose={() => setEnrolling(null)} />}
      {form !== null && <StudentFormDialog student={form} onClose={() => setForm(null)} />}

      <Drawer
        open={!!viewingId}
        onOpenChange={(open) => !open && setViewingId(null)}
        title="Chi tiết học viên"
      >
        {viewingId && <StudentDetail studentId={viewingId} />}
      </Drawer>

      <ConfirmDialog
        confirmLabel="Xóa hồ sơ"
        tone="destructive"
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