import { useMemo, useRef, useState } from 'react';
import { Download, Pencil, Plus, Printer, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { printPages, printTableHtml } from '@/lib/print';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { getErrorMessage } from '@/utils/error';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { queryClient } from '@/lib/query-client';
import { StatusBadge } from './common';
import { fmtDate } from './format';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useEnrollmentLookup, useStudentLookup } from '@/hooks/use-paged-lookups';
import {
  exportExamCandidates,
  useAddExamCandidate,
  useBulkAddExamCandidates,
  useConfirmExamResultsImport,
  useConfirmExamSession,
  useConfirmSbdImport,
  useCreateExamSession,
  useExamSessionStats,
  useListExamCandidates,
  useListExamRetakes,
  useListExamSessions,
  usePreviewExamResultsImport,
  usePreviewSbdImport,
  useRemoveExamCandidate,
  useSetExamResult,
  useUpdateExamSession,
} from '@/api/endpoints/examination/examination';
import { useGraduationEligibilityPreview } from '@/api/endpoints/graduation/graduation';
import { useExamSessionFees, usePayExamFee } from '@/api/endpoints/exam-fees/exam-fees';
import { useRemitExamFee } from '@/api/endpoints/finance/finance';
import type {
  ExamCandidateView,
  ExamFeeRemitView,
  ExamSession,
  ImportReport,
} from '@/api/models';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';
export type SessionType = 'GRADUATION' | 'OFFICIAL_EXAM';

const SESSION_STATUS: Record<string, string> = {
  PLANNED: 'Dự kiến',
  OPEN: 'Đang mở',
  CONFIRMED: 'Đã chốt',
  CANCELLED: 'Đã huỷ',
};
const SESSION_TONE: Record<string, 'good' | 'warn' | 'bad' | 'muted'> = {
  PLANNED: 'muted',
  OPEN: 'good',
  CONFIRMED: 'warn',
  CANCELLED: 'muted',
};
const RESULT_LABELS: Record<string, string> = {
  PASS: 'Đạt',
  FAIL: 'Không đạt',
  ABSENT: 'Vắng thi',
};
const RESULT_TONE: Record<string, 'good' | 'bad' | 'warn' | 'muted'> = {
  PASS: 'good',
  FAIL: 'bad',
  ABSENT: 'warn',
};
const PART_RESULT_LABELS: Record<string, string> = {
  PASS: 'Đạt',
  FAIL: 'Trượt',
  ABSENT: 'Vắng',
  NOT_TAKEN: 'Chưa thi',
};
const PART_LABELS: Record<string, string> = {
  LT: 'Lý thuyết',
  SH: 'Sa hình',
  DT: 'Đường trường',
  MP: 'Mô phỏng',
};
const ELIGIBILITY_LABELS: Record<string, string> = {
  ELIGIBLE: 'Đủ điều kiện',
  INELIGIBLE: 'Chưa đủ điều kiện',
  UNDETERMINED: 'Chưa xác định',
};
const ELIGIBILITY_TONE: Record<string, 'good' | 'bad' | 'warn' | 'muted'> = {
  ELIGIBLE: 'good',
  INELIGIBLE: 'bad',
  UNDETERMINED: 'warn',
};

function partLabel(code: string): string {
  return PART_LABELS[code] ?? code;
}
function parseParts(csv?: string): string[] {
  return (csv ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
}

function useLicenseClasses(): string[] {
  const programs = useGetSetting('training.programs');
  return useMemo(() => {
    const value = programs.data?.data?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.keys(value as Record<string, unknown>).sort();
  }, [programs.data]);
}

/** enrollment_id → "mã HV · họ tên" cho các picker. */
function useEnrollmentLabels(courseId?: string) {
  const enrollments = useEnrollmentLookup(courseId ? { course_id: courseId } : {});
  const students = useStudentLookup();
  return useMemo(() => {
    const stu = new Map<string, string>();
    for (const s of students.data?.data ?? [])
      if (s.id) stu.set(s.id, `${s.code ?? ''} ${s.full_name ?? ''}`.trim());
    const out = new Map<string, { label: string; step: number; course_id: string }>();
    for (const e of enrollments.data?.data ?? []) {
      if (!e.id) continue;
      out.set(e.id, {
        label:
          (stu.get(e.student_id ?? '') ?? e.id.slice(0, 8)) +
          ` · ${workflowStepLabel(e.workflow_step)}`,
        step: e.workflow_step ?? 0,
        course_id: e.course_id ?? '',
      });
    }
    return {
      map: out,
      loading: enrollments.isPending || students.isPending,
      error: enrollments.error ?? students.error,
    };
  }, [
    enrollments.data,
    students.data,
    enrollments.isPending,
    students.isPending,
    enrollments.error,
    students.error,
  ]);
}

// ============================ Session form ============================

interface SessionForm {
  code: string;
  name: string;
  exam_date: string;
  exam_date_2: string;
  exam_time: string;
  reg_date: string;
  location: string;
  license_classes: string[];
  course_id: string;
}

const EMPTY_SESSION: SessionForm = {
  code: '',
  name: '',
  exam_date: '',
  exam_date_2: '',
  exam_time: '',
  reg_date: '',
  location: '',
  license_classes: [],
  course_id: '',
};

function SessionFormDialog({
  type,
  session,
  onClose,
}: {
  type: SessionType;
  session: ExamSession | null | 'new';
  onClose: () => void;
}) {
  const editing = session === 'new' ? null : session;
  const [form, setForm] = useState<SessionForm>(() => ({
    ...EMPTY_SESSION,
    code: editing?.code ?? '',
    name: editing?.name ?? '',
    exam_date: editing?.exam_date ?? '',
    exam_date_2: editing?.exam_date_2 ?? '',
    exam_time: editing?.exam_time ?? '',
    reg_date: editing?.reg_date ?? '',
    location: editing?.location ?? '',
    license_classes: editing?.license_classes ?? [],
    course_id: (editing?.meta as { course_id?: string } | undefined)?.course_id ?? '',
  }));
  const perms = useAuthStore((s) => s.permissions);
  const classes = useLicenseClasses();
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'course:read') } },
  );
  const create = useCreateExamSession();
  const update = useUpdateExamSession();
  const pending = create.isPending || update.isPending;
  const set = <K extends keyof SessionForm>(k: K, v: SessionForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const title = type === 'GRADUATION' ? 'kỳ xét tốt nghiệp' : 'kỳ sát hạch';

  const submit = async () => {
    if (!form.code.trim()) {
      toast.error('Nhập mã kỳ');
      return;
    }
    if (type === 'GRADUATION' && !form.course_id) {
      toast.error('Chọn khoá học cho kỳ xét tốt nghiệp');
      return;
    }
    try {
      if (editing?.id) {
        await update.mutateAsync({
          id: editing.id,
          data: {
            code: form.code.trim(),
            name: form.name || undefined,
            exam_date: form.exam_date || undefined,
            exam_date_2: form.exam_date_2 || undefined,
            exam_time: form.exam_time || undefined,
            reg_date: form.reg_date || undefined,
            location: form.location || undefined,
            license_classes: form.license_classes,
          },
        });
        toast.success('Đã cập nhật ' + title);
      } else {
        await create.mutateAsync({
          data: {
            session_type: type,
            code: form.code.trim(),
            name: form.name || undefined,
            exam_date: form.exam_date || undefined,
            exam_date_2: form.exam_date_2 || undefined,
            exam_time: form.exam_time || undefined,
            reg_date: type === 'OFFICIAL_EXAM' ? form.reg_date || undefined : undefined,
            location: form.location || undefined,
            license_classes: form.license_classes.length ? form.license_classes : undefined,
            course_id: type === 'GRADUATION' ? form.course_id : undefined,
          },
        });
        toast.success('Đã tạo ' + title);
      }
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/exam-sessions'] });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!session}
      onOpenChange={(o) => !o && onClose()}
      pending={pending}
      title={editing ? `Sửa ${title}` : `Tạo ${title}`}
      className="max-w-3xl"
    >
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <Field label="Mã kỳ" required>
          <Input value={form.code} onChange={(e) => set('code', e.target.value)} />
        </Field>
        <Field label="Tên kỳ" className="sm:col-span-2">
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Ngày thứ nhất" required>
          <Input
            type="date"
            value={form.exam_date}
            onChange={(e) => set('exam_date', e.target.value)}
          />
        </Field>
        <Field label="Ngày thứ hai">
          <Input
            type="date"
            value={form.exam_date_2}
            onChange={(e) => set('exam_date_2', e.target.value)}
          />
        </Field>
        <Field label="Giờ bắt đầu">
          <Input
            type="time"
            value={form.exam_time}
            onChange={(e) => set('exam_time', e.target.value)}
          />
        </Field>
        {type === 'OFFICIAL_EXAM' && (
          <Field
            label="Ngày đăng ký với CSGT"
            hint="Ngày đăng ký hồ sơ với Phòng CSGT — không phải hạn chặn đăng ký."
          >
            <Input
              type="date"
              value={form.reg_date}
              onChange={(e) => set('reg_date', e.target.value)}
            />
          </Field>
        )}
        <Field label="Địa điểm" className="sm:col-span-2">
          <Input value={form.location} onChange={(e) => set('location', e.target.value)} />
        </Field>
        {type === 'GRADUATION' && !editing && (
          <Field label="Khoá học" required className="sm:col-span-2">
            <Select
              value={form.course_id}
              onChange={(e) => set('course_id', e.target.value)}
            >
              <option value="">— Chọn khoá —</option>
              {(courses.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.license_class}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Hạng (rỗng = không ràng buộc)" className="col-span-full">
          <div className="flex flex-wrap gap-3 pt-1">
            {classes.map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={form.license_classes.includes(c)}
                  onChange={(e) =>
                    set(
                      'license_classes',
                      e.target.checked
                        ? [...form.license_classes, c]
                        : form.license_classes.filter((x) => x !== c),
                    )
                  }
                />
                {c}
              </label>
            ))}
            {!classes.length && (
              <span className="text-xs text-muted-foreground">
                Chưa cấu hình hạng trong training.programs — để trống nếu áp dụng mọi hạng.
              </span>
            )}
          </div>
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={pending}>
          Đóng
        </Button>
        <Button onClick={submit} loading={pending}>
          {pending ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Tạo kỳ'}
        </Button>
      </div>
    </FormDialog>
  );
}

// ============================ Result entry ============================

function ResultDialog({
  session,
  candidate,
  onClose,
}: {
  session: ExamSession;
  candidate: ExamCandidateView | null;
  onClose: () => void;
}) {
  const parts = parseParts(candidate?.exam_parts);
  const [overall, setOverall] = useState<string>(candidate?.result_status ?? 'PASS');
  const [reason, setReason] = useState('');
  const [rows, setRows] = useState<Record<string, { score: string; result: string }>>(() => {
    const init: Record<string, { score: string; result: string }> = {};
    for (const p of parts) {
      const existing = candidate?.scores?.[p];
      init[p] = {
        score: existing?.score != null ? String(existing.score) : '',
        result: existing?.result ?? 'PASS',
      };
    }
    return init;
  });
  const setResult = useSetExamResult();
  const pending = setResult.isPending;
  const canManage = useAuthStore((s) => s.permissions.has('exam:manage'));
  const editable = session.status === 'OPEN' && canManage;

  const submit = async () => {
    if (!candidate?.id || !session.id || !editable || pending) return;
    try {
      await setResult.mutateAsync({
        id: session.id,
        cid: candidate.id,
        data: {
          result_status: overall as 'PASS' | 'FAIL' | 'ABSENT',
          reason: overall === 'ABSENT' ? reason || undefined : undefined,
          scores: Object.fromEntries(
            Object.entries(rows).map(([part, r]) => [
              part,
              {
                score: r.score === '' ? undefined : Number(r.score),
                result: r.result as 'PASS' | 'FAIL' | 'ABSENT' | 'NOT_TAKEN',
              },
            ]),
          ),
        },
      });
      toast.success('Đã ghi kết quả');
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${session.id}/candidates`],
      });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!candidate}
      onOpenChange={(o) => !o && onClose()}
      pending={pending}
      title={`Kết quả — ${candidate?.student_code ?? ''} ${candidate?.full_name ?? ''}`}
      className="max-w-2xl"
    >
      {!editable && (
        <p className="mb-3 text-sm text-amber-700">
          Chỉ xem kết quả: kỳ đã đóng hoặc tài khoản không có quyền ghi.
        </p>
      )}
      <div className="space-y-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Phần thi</th>
              <th className="p-2">Điểm</th>
              <th className="p-2">Kết quả phần</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p} className="border-b last:border-none">
                <td className="p-2 font-medium">
                  {partLabel(p)} <span className="text-xs text-muted-foreground">({p})</span>
                </td>
                <td className="p-2">
                  <Input
                    type="number"
                    className="w-24"
                    disabled={!editable}
                    value={rows[p]?.score ?? ''}
                    onChange={(e) =>
                      setRows((r) => ({ ...r, [p]: { ...r[p], score: e.target.value } }))
                    }
                  />
                </td>
                <td className="p-2">
                  <Select
                    disabled={!editable}
                    value={rows[p]?.result ?? 'PASS'}
                    onChange={(e) =>
                      setRows((r) => ({ ...r, [p]: { ...r[p], result: e.target.value } }))
                    }
                  >
                    {Object.entries(PART_RESULT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </td>
              </tr>
            ))}
            {!parts.length && (
              <tr>
                <td colSpan={3} className="p-3 text-center text-muted-foreground">
                  Thí sinh chưa đăng ký phần thi nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {session.session_type === 'OFFICIAL_EXAM' && (
          <p className="text-xs text-muted-foreground">
            Thứ tự thi L→H→Đ theo catalog: một phần chỉ được ghi kết quả khi các phần trước đã
            đạt hoặc còn bảo lưu — hệ thống kiểm tra phía server.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kết quả tổng hợp" required>
            <Select
              disabled={!editable}
              value={overall}
              onChange={(e) => setOverall(e.target.value)}
            >
              {Object.entries(RESULT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          {overall === 'ABSENT' && (
            <Field label="Lý do vắng">
              <Input
                disabled={!editable}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do nếu có"
              />
            </Field>
          )}
        </div>
        {!!Object.keys(candidate?.retained_results ?? {}).length && (
          <div className="text-xs text-muted-foreground">
            <b>Bảo lưu hiện có:</b>{' '}
            {Object.entries(candidate?.retained_results ?? {})
              .filter(([k]) => !k.startsWith('_'))
              .map(([k, v]) => `${partLabel(k)} (${v.result})`)
              .join(', ') || '—'}
          </div>
        )}
      </div>
      {editable && (
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Đóng
          </Button>
          <Can permission="exam:manage">
            <Button onClick={submit} loading={pending}>
              {pending ? 'Đang ghi...' : 'Ghi kết quả'}
            </Button>
          </Can>
        </div>
      )}
    </FormDialog>
  );
}

// ============================ Import card (shared pattern) ============

interface ImportMutation {
  mutateAsync: (v: {
    id: string;
    data: { file: File };
  }) => Promise<{ data?: ImportReport }>;
  isPending: boolean;
}

function SessionImportCard({
  title,
  description,
  preview,
  confirm,
  sessionId,
}: {
  title: string;
  description: string;
  preview: ImportMutation;
  confirm: ImportMutation;
  sessionId: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const busy = useRef(false);
  const importing = preview.isPending || confirm.isPending;

  const onPreview = async () => {
    if (!file || importing || busy.current) return;
    busy.current = true;
    setReport(null);
    setConfirmed(false);
    try {
      const resp = await preview.mutateAsync({ id: sessionId, data: { file } });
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
      const resp = await confirm.mutateAsync({ id: sessionId, data: { file } });
      const r = resp.data;
      toast.success(`Đã ghi ${r?.applied ?? 0} dòng, bỏ trùng ${r?.skipped_duplicates ?? 0}`);
      setReport(r ?? null);
      setConfirmed(true);
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${sessionId}/candidates`],
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className="rounded-lg border bg-card p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          disabled={importing}
          onChange={(e) => {
            if (busy.current) return;
            setFile(e.target.files?.[0] ?? null);
            setReport(null);
            setConfirmed(false);
          }}
        />
        <Button
          variant={file ? 'outline' : 'default'}
          disabled={importing}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={15} />
          {file ? file.name : 'Chọn tệp'}
        </Button>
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

// ============================ Candidate pickers =======================

function AddCandidateDialog({
  session,
  onClose,
}: {
  session: ExamSession | null;
  onClose: () => void;
}) {
  const isGrad = session?.session_type === 'GRADUATION';
  const courseId = (session?.meta as { course_id?: string } | undefined)?.course_id;
  const {
    map: labels,
    loading,
    error: lookupError,
  } = useEnrollmentLabels(isGrad ? courseId : undefined);
  const preview = useGraduationEligibilityPreview(session?.id ?? '', {
    query: { enabled: !!session?.id && isGrad },
  });
  const candidates = useListExamCandidates(session?.id ?? '', {
    query: { enabled: !!session?.id },
  });
  const add = useAddExamCandidate();
  const bulk = useBulkAddExamCandidates();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkResult, setBulkResult] = useState<{
    added?: string[];
    skipped?: { enrollment_id?: string; student_code?: string; reason?: string }[];
  } | null>(null);
  // ORM-095 — "Thêm HV đủ điều kiện": picker mặc định chỉ liệt kê
  // enrollment ở bước 6 (đăng ký SH) hoặc 8 (thi lại) — đúng gate BE
  // RegisterCandidate; toggle hiện tất cả cho trường hợp đặc biệt.
  const [showAll, setShowAll] = useState(false);
  const inSession = useMemo(
    () =>
      new Set(
        (candidates.data?.data ?? []).map((c) => c.enrollment_id).filter(Boolean) as string[],
      ),
    [candidates.data],
  );

  const rows = isGrad ? (preview.data?.data?.rows ?? []) : [];
  const selectable = isGrad
    ? rows.filter((r) => !inSession.has(r.enrollment_id ?? ''))
    : [...labels.entries()]
        .filter(
          ([id, v]) =>
            !inSession.has(id) && (showAll || v.step === 6 || v.step === 8),
        )
        .map(([id, v]) => ({
          enrollment_id: id,
          student_code: v.label,
          full_name: '',
          eligibility: undefined,
        }));

  const onAddPicked = async (allEligible: boolean) => {
    if (!session?.id) return;
    try {
      const resp = await bulk.mutateAsync({
        id: session.id,
        data: allEligible ? { all_eligible: true } : { enrollment_ids: [...picked] },
      });
      const r = resp.data;
      setBulkResult(r ?? null);
      toast.success(
        `Đã thêm ${r?.added?.length ?? 0} học viên` +
          (r?.skipped?.length ? `, bỏ qua ${r.skipped.length}` : ''),
      );
      setPicked(new Set());
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${session.id}/candidates`],
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const onRegister = async () => {
    if (!session?.id || !picked.size) return;
    try {
      for (const eid of picked) {
        await add.mutateAsync({ id: session.id, data: { enrollment_id: eid } });
      }
      toast.success(`Đã đăng ký ${picked.size} thí sinh`);
      setPicked(new Set());
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/exam-sessions/${session.id}/candidates`],
      });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!session}
      onOpenChange={(o) => !o && onClose()}
      pending={add.isPending || bulk.isPending}
      title={isGrad ? 'Thêm học viên vào kỳ xét' : 'Đăng ký thí sinh sát hạch'}
      className="max-w-4xl"
    >
      {isGrad && (
        <p className="mb-3 text-xs text-muted-foreground">
          Điều kiện đánh giá theo 5 chỉ số + hồ sơ + sức khỏe — cùng một logic với màn Điều kiện
          tốt nghiệp. Chọn từng học viên hoặc thêm toàn bộ đủ điều kiện.
        </p>
      )}
      {!isGrad && (
        <label className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(e) => setShowAll(e.target.checked)}
          />
          Hiện tất cả (mặc định chỉ HV ở bước Đăng ký sát hạch / Thi lại)
        </label>
      )}
      {lookupError && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(lookupError)}
        </p>
      )}
      {loading || (isGrad && preview.isPending) ? (
        <Loading label="Đang đánh giá điều kiện..." />
      ) : (
        <div className="max-h-96 overflow-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted">
              <tr>
                <th className="p-2 text-left">Chọn</th>
                <th className="p-2 text-left">Học viên</th>
                {isGrad && <th className="p-2 text-left">Điều kiện</th>}
                {isGrad && <th className="p-2 text-left">Lý do</th>}
              </tr>
            </thead>
            <tbody>
              {selectable.map((r) => {
                const id = r.enrollment_id ?? '';
                const status = r.eligibility?.status;
                const disabled = isGrad && status !== 'ELIGIBLE';
                return (
                  <tr key={id} className="border-t">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${r.student_code ?? id}`}
                        disabled={disabled}
                        checked={picked.has(id)}
                        onChange={(e) =>
                          setPicked((s) => {
                            const n = new Set(s);
                            if (e.target.checked) n.add(id);
                            else n.delete(id);
                            return n;
                          })
                        }
                      />
                    </td>
                    <td className="p-2">
                      {r.student_code} {r.full_name}
                    </td>
                    {isGrad && (
                      <td className="p-2">
                        <StatusBadge
                          label={ELIGIBILITY_LABELS[status ?? ''] ?? status ?? '—'}
                          tone={ELIGIBILITY_TONE[status ?? ''] ?? 'muted'}
                        />
                      </td>
                    )}
                    {isGrad && (
                      <td className="p-2 text-xs text-muted-foreground">
                        {(r.eligibility?.reasons ?? []).join('; ')}
                      </td>
                    )}
                  </tr>
                );
              })}
              {!selectable.length && (
                <tr>
                  <td colSpan={4} className="p-3 text-center text-muted-foreground">
                    Không còn học viên nào để thêm.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {bulkResult?.skipped?.length ? (
        <details className="mt-3 rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {bulkResult.skipped.length} học viên bị bỏ qua
          </summary>
          <ul className="mt-2 space-y-1 text-muted-foreground">
            {bulkResult.skipped.map((s, i) => (
              <li key={i}>
                · {s.student_code ?? s.enrollment_id}: {s.reason}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={add.isPending || bulk.isPending}>
          Đóng
        </Button>
        {isGrad ? (
          <>
            <Can permission="exam:manage">
              <Button
                variant="outline"
                onClick={() => onAddPicked(true)}
                disabled={bulk.isPending}
              >
                Thêm toàn bộ đủ điều kiện
              </Button>
              <Button
                onClick={() => onAddPicked(false)}
                disabled={!picked.size || bulk.isPending}
              >
                Thêm {picked.size} học viên đã chọn
              </Button>
            </Can>
          </>
        ) : (
          <Can permission="exam:manage">
            <Button onClick={onRegister} disabled={!picked.size || add.isPending}>
              Đăng ký {picked.size} thí sinh
            </Button>
          </Can>
        )}
      </div>
    </FormDialog>
  );
}

// ============================ Pay fee dialog ==========================

function PayFeeDialog({
  candidate,
  onClose,
}: {
  candidate: ExamCandidateView | null;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [ref, setRef] = useState('');
  const pay = usePayExamFee();
  const permissions = useAuthStore((s) => s.permissions);
  const user = useAuthStore((s) => s.user);
  // [BUG-05] Thu lệ phí cần finance:write; tài khoản scoped (INVESTOR)
  // bị BE chặn ghi thu (exam/fees.go PayFee) → ẩn luôn nút.
  const canCollectFee =
    hasPermission(permissions, 'finance:write') && user?.role !== 'INVESTOR';
  const debt = (candidate?.fee_amount ?? 0) - (candidate?.fee_paid ?? 0);

  const submit = async () => {
    if (!candidate?.id || !amount) return;
    try {
      await pay.mutateAsync({
        id: candidate.id,
        data: {
          amount: Number(amount),
          payment_method: method,
          reference: ref || undefined,
        },
      });
      toast.success('Đã ghi thu lệ phí');
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/exam-sessions'] });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!candidate}
      onOpenChange={(o) => !o && onClose()}
      pending={pay.isPending}
      title={`Thu lệ phí — ${candidate?.student_code ?? ''} ${candidate?.full_name ?? ''}`}
      className="max-w-md"
    >
      <p className="mb-3 text-sm">
        Phải thu <b>{(candidate?.fee_amount ?? 0).toLocaleString('vi-VN')}đ</b> · đã thu{' '}
        <b>{(candidate?.fee_paid ?? 0).toLocaleString('vi-VN')}đ</b> · còn{' '}
        <b className={debt > 0 ? 'text-destructive' : 'text-green-700'}>
          {debt.toLocaleString('vi-VN')}đ
        </b>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Số tiền (đ)" required>
          <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Hình thức">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="CASH">Tiền mặt</option>
            <option value="TRANSFER">Chuyển khoản</option>
          </Select>
        </Field>
        <Field label="Số phiếu thu / mã GD" className="col-span-2" hint="Khoá chống trùng — trùng sẽ báo lỗi 409.">
          <Input value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={pay.isPending}>
          Đóng
        </Button>
        {canCollectFee && (
          <Button variant="success" onClick={submit} loading={pay.isPending} disabled={pay.isPending || !amount}>
            {pay.isPending ? 'Đang ghi...' : 'Ghi thu'}
          </Button>
        )}
      </div>
    </FormDialog>
  );
}

// ============================ Remit-to-authority dialog ==============
// A03 §6 — lệ phí sát hạch thu hộ → trung tâm nộp cơ quan quản lý
// (EXAM_FEE_REMIT/OUT). Thu hộ ≠ doanh thu; chỉ kỳ OFFICIAL_EXAM —
// quy tắc nộp lệ phí XTN chưa xác nhận (PENDING).

function RemitExamFeeDialog({
  session,
  collected,
  onClose,
  onDone,
}: {
  session: ExamSession | null;
  collected: number;
  onClose: () => void;
  onDone: (v: ExamFeeRemitView) => void;
}) {
  const [amount, setAmount] = useState('');
  const [receiver, setReceiver] = useState('');
  const [method, setMethod] = useState('TRANSFER');
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const remit = useRemitExamFee();

  const submit = async () => {
    if (!session?.id || !amount || !receiver) return;
    try {
      const out = await remit.mutateAsync({
        data: {
          session_id: session.id,
          amount: Number(amount),
          receiver,
          payment_method: method as 'TRANSFER',
          reference: ref || undefined,
          note: note || undefined,
        },
      });
      toast.success('Đã ghi nộp lệ phí cho cơ quan');
      if (out.data) onDone(out.data);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance'] });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!session}
      onOpenChange={(o) => !o && onClose()}
      title={`Nộp lệ phí cơ quan — ${session?.code ?? ''}`}
      description="Khoản TT đã thu hộ của kỳ nộp cho cơ quan quản lý — KHÔNG phải chi vận hành; tổng nộp không vượt đã thu hộ."
      className="max-w-md"
    >
      <p className="mb-3 text-sm">
        Kỳ đã thu hộ <b>{collected.toLocaleString('vi-VN')}đ</b>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Số tiền nộp (đ)" required>
          <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Cơ quan nhận" required hint="Sở GTVT / Tổng cục Đường bộ…">
          <Input value={receiver} onChange={(e) => setReceiver(e.target.value)} />
        </Field>
        <Field label="Hình thức">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="TRANSFER">Chuyển khoản</option>
            <option value="CASH">Tiền mặt</option>
          </Select>
        </Field>
        <Field label="Số chứng từ" hint="Khoá chống trùng — trùng sẽ báo lỗi 409.">
          <Input value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
        <Field label="Ghi chú" className="col-span-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} disabled={remit.isPending || !amount || !receiver}>
          {remit.isPending ? 'Đang ghi...' : 'Ghi nộp cơ quan'}
        </Button>
      </div>
    </FormDialog>
  );
}

// ============================ Session detail ==========================

export function SessionDetail({ session: sourceSession }: { session: ExamSession }) {
  const [confirmedHere, setConfirmedHere] = useState<string | null>(null);
  const session: ExamSession =
    sourceSession.id && sourceSession.id === confirmedHere
      ? { ...sourceSession, status: 'CONFIRMED' }
      : sourceSession;
  const isGrad = session.session_type === 'GRADUATION';
  const candidates = useListExamCandidates(session.id ?? '');
  const stats = useExamSessionStats(session.id ?? '');
  const retakes = useListExamRetakes(session.id ?? '', {
    query: { enabled: !isGrad },
  });
  const confirm = useConfirmExamSession();
  const remove = useRemoveExamCandidate();
  const [addOpen, setAddOpen] = useState(false);
  const [resultFor, setResultFor] = useState<ExamCandidateView | null>(null);
  const [payFor, setPayFor] = useState<ExamCandidateView | null>(null);
  const [removing, setRemoving] = useState<ExamCandidateView | null>(null);
  const [remitOpen, setRemitOpen] = useState(false);
  const [remitView, setRemitView] = useState<ExamFeeRemitView | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tab, setTab] = useState<'list' | 'retakes' | 'fees' | 'imports'>('list');
  const [feeDebtOnly, setFeeDebtOnly] = useState(false);
  const fees = useExamSessionFees(session.id ?? '', {
    query: { enabled: tab === 'fees' },
  });
  const [exporting, setExporting] = useState(false);
  const permissions = useAuthStore((s) => s.permissions);
  const user = useAuthStore((s) => s.user);
  const editable = session.status === 'OPEN';
  // [BUG-05] Thu lệ phí = finance:write (POST exam-candidates/:id/payments);
  // INVESTOR có finance:write nhưng bị BE chặn ghi thu (scoped) → ẩn nút.
  const canCollectFee =
    hasPermission(permissions, 'finance:write') && user?.role !== 'INVESTOR';

  const onExport = async () => {
    if (!session.id || exporting) return;
    setExporting(true);
    try {
      const csv = await exportExamCandidates(session.id);
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${session.code ?? 'ky-thi'}-danh-sach.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất danh sách (nội bộ)');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const onConfirm = async () => {
    if (!session.id || !editable || confirm.isPending || !hasPermission(permissions, 'exam:manage'))
      return;
    try {
      await confirm.mutateAsync({ id: session.id });
      setConfirmedHere(session.id);
      toast.success('Đã chốt kỳ — áp dụng chuyển bước workflow');
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/exam-sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const s = stats.data?.data;
  const sbdPreview = usePreviewSbdImport();
  const sbdConfirm = useConfirmSbdImport();
  const resPreview = usePreviewExamResultsImport();
  const resConfirm = useConfirmExamResultsImport();

  return (
    <div className="space-y-4">
      <div className="ops-panel">
        <div className="ops-panel-head flex-wrap">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2>
                {session.code}
                {session.name ? ` — ${session.name}` : ''}
              </h2>
              <StatusBadge
                label={SESSION_STATUS[session.status ?? ''] ?? session.status}
                tone={SESSION_TONE[session.status ?? ''] ?? 'muted'}
              />
              {!!session.license_classes?.length && (
                <StatusBadge label={'Hạng: ' + session.license_classes.join(', ')} tone="muted" />
              )}
            </div>
            <p>
              {fmtDate(session.exam_date)}
              {session.exam_date_2 ? ` → ${fmtDate(session.exam_date_2)}` : ''}
              {session.exam_time ? ` · ${session.exam_time}` : ''}
              {session.location ? ` · ${session.location}` : ''}
              {session.reg_date ? ` · ĐK CSGT: ${fmtDate(session.reg_date)}` : ''}
            </p>
          </div>
          <div className="ops-heading-actions">
            <Can permission="exam:manage">
              <Button
                onClick={() => setAddOpen(true)}
                disabled={
                  session.status === 'CONFIRMED' ||
                  session.status === 'CANCELLED' ||
                  (!editable && !isGrad)
                }
              >
                <Plus size={15} />
                {isGrad ? 'Thêm học viên' : 'Đăng ký thí sinh'}
              </Button>
            </Can>
            <Button variant="outline" onClick={onExport} disabled={exporting}>
              <Download size={15} />
              Xuất danh sách
            </Button>
            {/* HDSD §16: "Bấm Sao chép danh sách dự sát hạch khi cần
                gửi danh sách." */}
            <CopyTableButton
              label={isGrad ? 'Sao chép danh sách' : 'Sao chép danh sách dự sát hạch'}
              scope="filtered"
              headers={[
                'Mã HV',
                'Họ tên',
                'Khoá',
                isGrad ? 'Điều kiện' : 'SBD',
                'Phần thi',
                'Lệ phí phải thu',
                'Lệ phí đã thu',
                'Kết quả',
              ]}
              rows={() =>
                (candidates.data?.data ?? []).map((c) => [
                  c.student_code ?? '',
                  c.full_name ?? '',
                  c.course_code ?? '',
                  isGrad
                    ? (ELIGIBILITY_LABELS[c.eligibility?.status ?? ''] ??
                      c.eligibility?.status ??
                      '')
                    : (c.sbd ?? ''),
                  parseParts(c.exam_parts).map(partLabel).join(' → '),
                  c.fee_amount ?? '',
                  c.fee_paid ?? '',
                  c.result_status ? (RESULT_LABELS[c.result_status] ?? c.result_status) : '',
                ])
              }
            />
            {/* ORM-082 — báo cáo tổng hợp kỳ cho Giám đốc: thống kê
                + danh sách kết quả, in nội bộ (không phải biểu mẫu Sở). */}
            <Button
              variant="outline"
              onClick={() => {
                const meta = [
                  session.code,
                  session.name,
                  fmtDate(session.exam_date),
                  session.location,
                ]
                  .filter(Boolean)
                  .join(' · ');
                const statRows = s
                  ? [
                      ['Tổng danh sách', s.total_candidates ?? 0],
                      ...(isGrad ? [] : [['Có SBD', s.with_sbd ?? 0]]),
                      ['Có kết quả', s.with_result ?? 0],
                      ['Đạt', s.pass ?? 0],
                      ['Không đạt', s.fail ?? 0],
                      [
                        'Lệ phí phải thu / đã thu / còn nợ',
                        `${(s.total_fee ?? 0).toLocaleString('vi-VN')}đ / ${(
                          s.total_paid ?? 0
                        ).toLocaleString('vi-VN')}đ / ${(s.total_debt ?? 0).toLocaleString(
                          'vi-VN',
                        )}đ`,
                      ],
                    ]
                  : [];
                void printPages(
                  printTableHtml({
                    title: `Báo cáo tổng hợp kỳ ${isGrad ? 'tốt nghiệp' : 'sát hạch'}`,
                    subtitle: meta,
                    headers: ['Chỉ số', 'Giá trị'],
                    rows: statRows,
                    draftNote: 'Bản in nội bộ — không phải biểu mẫu cơ quan quản lý',
                  }) +
                    printTableHtml({
                      title: 'Danh sách kết quả',
                      subtitle: session.code ?? '',
                      headers: [
                        'Mã HV',
                        'Họ tên',
                        'Khoá',
                        isGrad ? 'Điều kiện' : 'SBD',
                        'Kết quả',
                      ],
                      rows: (candidates.data?.data ?? []).map((c) => [
                        c.student_code ?? '',
                        c.full_name ?? '',
                        c.course_code ?? '',
                        isGrad
                          ? (ELIGIBILITY_LABELS[c.eligibility?.status ?? ''] ?? '')
                          : (c.sbd ?? ''),
                        c.result_status
                          ? (RESULT_LABELS[c.result_status] ?? c.result_status)
                          : '',
                      ]),
                    }),
                );
              }}
            >
              <Printer size={15} />
              In báo cáo tổng hợp
            </Button>
            <Can permission="exam:manage">
              <Button
                variant="warning"
                onClick={() => setConfirmOpen(true)}
                disabled={session.status !== 'OPEN' || confirm.isPending}
              >
                Chốt kỳ
              </Button>
            </Can>
          </div>
        </div>
        <div className="ops-panel-body space-y-4">
          {s && (
            <div className="flex flex-wrap gap-2 text-sm">
              <StatusBadge label={`${s.total_candidates ?? 0} danh sách`} tone="muted" />
              {!isGrad && <StatusBadge label={`${s.with_sbd ?? 0} có SBD`} tone="muted" />}
              <StatusBadge label={`${s.with_result ?? 0} có KQ`} tone="muted" />
              <StatusBadge label={`${s.pass ?? 0} đạt`} tone="good" />
              <StatusBadge label={`${s.fail ?? 0} không đạt`} tone="bad" />
              {!isGrad && (
                <StatusBadge
                  label={`Nợ phí ${(s.total_debt ?? 0).toLocaleString('vi-VN')}đ`}
                  tone={(s.total_debt ?? 0) > 0 ? 'warn' : 'good'}
                />
              )}
            </div>
          )}
          <div className="ui-tabs mb-0" role="tablist" aria-label="Phân mục kỳ thi">
            {(
              [
                ['list', isGrad ? 'Học viên' : 'Thí sinh', true],
                ['retakes', 'Thi lại & bảo lưu', !isGrad],
                ['fees', 'Lệ phí', true],
                ['imports', 'Import', !isGrad && hasPermission(permissions, 'data:import')],
              ] as const
            )
              .filter(([, , visible]) => visible)
              .map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  aria-pressed={tab === k}
                  onClick={() => setTab(k)}
                >
                  {l}
                </button>
              ))}
          </div>
        </div>
      </div>

      {(isGrad || tab === 'list') && (
        <div className="ops-data-table">
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Học viên</th>
                  <th>Khoá</th>
                  <th>{isGrad ? 'Điều kiện' : 'SBD'}</th>
                  <th>Phần thi</th>
                  <th>Lệ phí</th>
                  <th>Kết quả</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {(candidates.data?.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td>
                      <p className="font-semibold text-foreground">{c.student_code}</p>
                      <p className="text-xs text-muted-foreground">{c.full_name}</p>
                    </td>
                    <td className="text-xs font-medium">{c.course_code ?? '—'}</td>
                    <td>
                      {isGrad ? (
                        <StatusBadge
                          label={
                            ELIGIBILITY_LABELS[c.eligibility?.status ?? ''] ??
                            c.eligibility?.status ??
                            '—'
                          }
                          tone={ELIGIBILITY_TONE[c.eligibility?.status ?? ''] ?? 'muted'}
                        />
                      ) : (
                        <span className="font-mono font-semibold">{c.sbd || '—'}</span>
                      )}
                    </td>
                    <td className="text-xs">
                      {parseParts(c.exam_parts).map(partLabel).join(' → ') || '—'}
                    </td>
                    <td className="text-xs font-mono">
                      {(c.fee_amount ?? 0).toLocaleString('vi-VN')}đ /{' '}
                      {(c.fee_paid ?? 0).toLocaleString('vi-VN')}đ
                      {(c.fee_amount ?? 0) > (c.fee_paid ?? 0) && (
                        <span className="block font-sans font-semibold text-amber-700">
                          Nợ {((c.fee_amount ?? 0) - (c.fee_paid ?? 0)).toLocaleString('vi-VN')}đ
                        </span>
                      )}
                    </td>
                    <td>
                      {c.result_status ? (
                        <StatusBadge
                          label={RESULT_LABELS[c.result_status] ?? c.result_status}
                          tone={RESULT_TONE[c.result_status] ?? 'muted'}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Chưa có</span>
                      )}
                    </td>
                    <td>
                      <div className="ui-row-actions justify-end">
                        <Button
                          variant={editable && hasPermission(permissions, 'exam:manage') ? 'soft' : 'outline'}
                          size="sm"
                          onClick={() => setResultFor(c)}
                        >
                          {editable && hasPermission(permissions, 'exam:manage')
                            ? 'Ghi kết quả'
                            : 'Xem kết quả'}
                        </Button>
                        {canCollectFee && (
                          <Button variant="outline" size="sm" onClick={() => setPayFor(c)}>
                            Thu phí
                          </Button>
                        )}
                        <Can permission="exam:manage">
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-red-200 text-destructive hover:bg-red-50"
                            disabled={!editable}
                            onClick={() => setRemoving(c)}
                          >
                            Loại khỏi kỳ
                          </Button>
                        </Can>
                      </div>
                    </td>
                  </tr>
                ))}
                {!candidates.data?.data?.length && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      {candidates.isPending ? 'Đang tải...' : 'Chưa có danh sách.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isGrad && tab === 'retakes' && (
        <div className="ops-data-table">
          <div className="ops-table-toolbar">
            <div>
              <h3 className="font-display text-sm font-bold">Thi lại &amp; bảo lưu</h3>
              <p className="text-xs text-muted-foreground">
                Thời hạn bảo lưu tính theo cấu hình của trung tâm. Thí sinh vắng thi phải dự thi lại toàn bộ
                các phần đã đăng ký.
              </p>
            </div>
            <CopyTableButton
              label="Sao chép danh sách thi lại"
              scope="filtered"
              headers={['Học viên', 'Trạng thái', 'Phần phải thi lại', 'Còn bảo lưu', 'Hết bảo lưu', 'Lệ phí dự kiến']}
              rows={() =>
                (retakes.data?.data ?? []).map((r) => [
                  `${r.student_code ?? ''} ${r.full_name ?? ''}`.trim(),
                  r.absent ? 'Vắng thi' : 'Không đạt',
                  (r.parts_to_retake ?? []).map(partLabel).join(', '),
                  (r.retained_valid ?? []).map(partLabel).join(', '),
                  (r.retained_expired ?? []).map(partLabel).join(', '),
                  r.fee_estimate != null
                    ? `${r.fee_estimate.toLocaleString('vi-VN')}đ`
                    : 'Chưa cấu hình phí',
                ])
              }
            />
          </div>
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  {['Học viên', 'Trạng thái', 'Phần phải thi lại', 'Còn bảo lưu', 'Hết bảo lưu', 'Lệ phí dự kiến'].map(
                    (c) => (
                      <th key={c}>{c}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {(retakes.data?.data ?? []).map((r) => (
                  <tr key={r.candidate_id}>
                    <td className="font-medium">
                      {r.student_code} {r.full_name}
                    </td>
                    <td>
                      <StatusBadge
                        label={r.absent ? 'Vắng thi' : 'Không đạt'}
                        tone={r.absent ? 'warn' : 'bad'}
                      />
                    </td>
                    <td className="text-xs">
                      {(r.parts_to_retake ?? []).map(partLabel).join(', ') || '—'}
                    </td>
                    <td className="text-xs font-medium text-emerald-700">
                      {(r.retained_valid ?? []).map(partLabel).join(', ') || '—'}
                    </td>
                    <td className="text-xs font-medium text-destructive">
                      {(r.retained_expired ?? []).map(partLabel).join(', ') || '—'}
                    </td>
                    <td className="font-mono text-xs">
                      {/* ORM-101 — lệ phí thi lại tính theo Cài đặt (fees.schedule); null = chưa cấu hình. */}
                      {r.fee_estimate != null ? (
                        `${r.fee_estimate.toLocaleString('vi-VN')}đ`
                      ) : (
                        <span className="font-sans text-muted-foreground">Chưa cấu hình phí</span>
                      )}
                    </td>
                  </tr>
                ))}
                {!retakes.data?.data?.length && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      Không có thí sinh thi lại.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'fees' && (
        <div className="space-y-4">
          <div className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold">
                {isGrad ? 'Lệ phí xét tốt nghiệp' : 'Lệ phí sát hạch'}
              </h3>
              {fees.data?.data && (
                <div className="flex flex-wrap gap-2 text-sm">
                  <StatusBadge
                    label={`Phải thu ${(fees.data.data.total_fee ?? 0).toLocaleString('vi-VN')}đ`}
                    tone="muted"
                  />
                  <StatusBadge
                    label={`Đã thu ${(fees.data.data.total_paid ?? 0).toLocaleString('vi-VN')}đ`}
                    tone="good"
                  />
                  <StatusBadge
                    label={`Nợ ${(fees.data.data.total_debt ?? 0).toLocaleString('vi-VN')}đ`}
                    tone={(fees.data.data.total_debt ?? 0) > 0 ? 'warn' : 'good'}
                  />
                </div>
              )}
            </div>
            {!isGrad && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3.5 text-sm">
                <div>
                  <p className="font-semibold">Nộp cơ quan quản lý</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Lệ phí sát hạch là khoản thu hộ — trung tâm nộp cho cơ quan quản lý, không tính
                    doanh thu. Tổng nộp không vượt tổng đã thu hộ của kỳ.
                  </p>
                  {remitView && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <StatusBadge
                        label={`Đã nộp ${(remitView.remitted ?? 0).toLocaleString('vi-VN')}đ`}
                        tone="good"
                      />
                      <StatusBadge
                        label={`Còn giữ ${(remitView.outstanding ?? 0).toLocaleString('vi-VN')}đ`}
                        tone={(remitView.outstanding ?? 0) > 0 ? 'warn' : 'muted'}
                      />
                    </div>
                  )}
                </div>
                {canCollectFee && (
                  <Button variant="outline" onClick={() => setRemitOpen(true)}>
                    Ghi nộp cơ quan
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="ops-data-table">
            <div className="ops-table-toolbar">
              {/* ORM-098 (HDSD §16) — lọc "Chưa đóng" chỉ hiện HV còn nợ phí. */}
              <label className="ui-check-label">
                <input
                  type="checkbox"
                  className="ui-checkbox"
                  checked={feeDebtOnly}
                  onChange={(e) => setFeeDebtOnly(e.target.checked)}
                />
                <span>Chỉ hiện chưa đóng</span>
              </label>
            </div>
            <div className="ops-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Học viên</th>
                    <th>Phải thu</th>
                    <th>Đã thu</th>
                    <th>Còn nợ</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {(fees.data?.data?.candidates ?? [])
                    .filter((f) => !feeDebtOnly || (f.debt ?? 0) > 0)
                    .map((f) => (
                      <tr key={f.candidate_id}>
                        <td className="font-medium">
                          {f.student_code} {f.full_name}
                        </td>
                        <td className="font-mono text-xs">
                          {(f.fee_amount ?? 0).toLocaleString('vi-VN')}đ
                        </td>
                        <td className="font-mono text-xs">
                          {(f.fee_paid ?? 0).toLocaleString('vi-VN')}đ
                        </td>
                        <td className="font-mono text-xs">
                          {(f.debt ?? 0) > 0 ? (
                            <span className="font-semibold text-amber-700">
                              {(f.debt ?? 0).toLocaleString('vi-VN')}đ
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="text-right">
                          {(f.debt ?? 0) > 0 && canCollectFee && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const c = (candidates.data?.data ?? []).find(
                                  (x) => x.id === f.candidate_id,
                                );
                                if (c) setPayFor(c);
                              }}
                            >
                              Thu phí
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  {!fees.isPending &&
                    !(fees.data?.data?.candidates ?? []).filter(
                      (f) => !feeDebtOnly || (f.debt ?? 0) > 0,
                    ).length && (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          {feeDebtOnly ? 'Không còn học viên nợ phí.' : 'Chưa có dữ liệu lệ phí.'}
                        </td>
                      </tr>
                    )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!isGrad &&
        tab === 'imports' &&
        (session.status === 'CONFIRMED' || session.status === 'CANCELLED' ? (
          <p className="text-sm text-muted-foreground">Kỳ đã đóng, không thể nhập thêm dữ liệu.</p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Biểu mẫu nhập liệu nội bộ — kiểm tra chặt chẽ thứ tự các môn thi tương tự nhập thủ công; không cho phép cập nhật khi kỳ thi đã khóa kết quả.
            </p>
            <SessionImportCard
              title="Nhập danh sách số báo danh"
              description="Tên cột Excel: student_code (mã học viên hoặc số CCCD), sbd; cột tuỳ chọn cccd. Không cho phép nhập khi kỳ thi đã chốt."
              preview={sbdPreview}
              confirm={sbdConfirm}
              sessionId={session.id ?? ''}
            />
            <SessionImportCard
              title="Nhập kết quả sát hạch"
              description="Đối chiếu theo số báo danh (ưu tiên), mã học viên hoặc CCCD. Tên cột Excel: score_lt/sh/dt/mp, result_lt/sh/dt/mp, result_status."
              preview={resPreview}
              confirm={resConfirm}
              sessionId={session.id ?? ''}
            />
          </div>
        ))}

      <AddCandidateDialog session={addOpen ? session : null} onClose={() => setAddOpen(false)} />
      <ResultDialog
        key={`result-${resultFor?.id ?? 'none'}`}
        session={session}
        candidate={resultFor}
        onClose={() => setResultFor(null)}
      />
      <PayFeeDialog key={`pay-${payFor?.id ?? 'none'}`} candidate={payFor} onClose={() => setPayFor(null)} />
      <RemitExamFeeDialog
        key={remitOpen ? session.id : 'closed'}
        session={remitOpen ? session : null}
        collected={fees.data?.data?.total_paid ?? 0}
        onClose={() => setRemitOpen(false)}
        onDone={setRemitView}
      />
      <ConfirmDialog
        confirmLabel="Chốt kỳ"
        tone="warning"
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Chốt ${isGrad ? 'kỳ xét tốt nghiệp' : 'kỳ sát hạch'}?`}
        description={
          isGrad
            ? 'Đạt → bước 6 (chờ sát hạch), không đạt → bước 4 (đang đào tạo). Hành động không hoàn tác tự ý được.'
            : 'Chốt danh sách kết quả kỳ sát hạch: Đạt → bước 9, không đạt/vắng → bước 8 (thi lại). Kết quả đã chốt là bất biến.'
        }
        pending={confirm.isPending}
        onConfirm={onConfirm}
      />
      <ConfirmDialog
        confirmLabel="Loại khỏi danh sách"
        tone="destructive"
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Loại ${removing?.student_code ?? ''} khỏi danh sách?`}
        description={
          isGrad
            ? 'Học viên quay lại bước 4 nếu đã chuyển; có thể thêm lại sau.'
            : 'Huỷ đăng ký sát hạch của thí sinh này khỏi kỳ.'
        }
        pending={remove.isPending}
        onConfirm={async () => {
          if (!removing?.id || !session.id) return;
          try {
            await remove.mutateAsync({ id: session.id, cid: removing.id });
            toast.success('Đã loại khỏi danh sách');
            setRemoving(null);
            void queryClient.invalidateQueries({
              queryKey: [`/api/v1/exam-sessions/${session.id}/candidates`],
            });
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

// ============================ Pages ===================================

export function ExamSessionsPage({
  type,
  onPick,
  hideHeader = false,
  titleOverride,
  subtitleOverride,
}: {
  type: SessionType;
  onPick?: (s: ExamSession) => void;
  hideHeader?: boolean;
  titleOverride?: string;
  subtitleOverride?: string;
}) {
  const list = useListExamSessions({ session_type: type, per_page: 100 });
  const [editing, setEditing] = useState<ExamSession | null | 'new'>(null);
  const [detail, setDetail] = useState<ExamSession | null>(null);
  const title = titleOverride ?? (type === 'GRADUATION' ? 'Kỳ xét tốt nghiệp' : 'Kỳ sát hạch');
  const subtitle =
    subtitleOverride ??
    (type === 'GRADUATION'
      ? 'Quản lý kỳ xét tốt nghiệp theo hạng và khoá học; chọn học viên đủ điều kiện dự xét.'
      : 'Quản lý ngày đăng ký CSGT, ngày thi, địa điểm, hạng sát hạch, thí sinh, SBD và lệ phí.');

  if (detail) {
    return (
      <div className="space-y-4">
        <header className="ops-page-heading">
          <div>
            <span className="ops-eyebrow">CHI TIẾT KỲ THI</span>
            <h1>{title}</h1>
          </div>
          <div className="ops-heading-actions">
            <Button variant="outline" onClick={() => setDetail(null)}>
              ← Danh sách kỳ
            </Button>
          </div>
        </header>
        <SessionDetail session={list.data?.data?.find((item) => item.id === detail.id) ?? detail} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!hideHeader && (
        <header className="ops-page-heading">
          <div><h1>{title}</h1><p>{subtitle}</p></div>
          <Can permission="exam:manage">
            <div className="ops-heading-actions">
            <Button onClick={() => setEditing('new')}>
              <Plus size={15} />
              Tạo kỳ mới
            </Button>
            </div>
          </Can>
        </header>
      )}
      {list.isPending ? (
        <Loading label="Đang tải danh sách kỳ..." />
      ) : list.isError ? (
        <div role="alert" className={panel}>
          <p>Không tải được danh sách kỳ.</p>
          <Button className="mt-2" onClick={() => list.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : !(list.data?.data ?? []).length ? (
        <EmptyState title="Chưa có kỳ nào" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(list.data?.data ?? []).map((s) => (
            <div key={s.id} className={panel}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{s.code}</p>
                  {s.name && <p className="text-sm text-muted-foreground">{s.name}</p>}
                </div>
                <StatusBadge
                  label={SESSION_STATUS[s.status ?? ''] ?? s.status}
                  tone={SESSION_TONE[s.status ?? ''] ?? 'muted'}
                />
              </div>
              <div className="mt-2 space-y-1 text-sm">
                <p>
                  {fmtDate(s.exam_date)}
                  {s.exam_date_2 ? ` → ${fmtDate(s.exam_date_2)}` : ''}
                  {s.exam_time ? ` · ${s.exam_time}` : ''}
                </p>
                {s.location && <p className="text-muted-foreground">{s.location}</p>}
                {s.reg_date && (
                  <p className="text-xs text-muted-foreground">
                    ĐK CSGT: {fmtDate(s.reg_date)}
                  </p>
                )}
                {!!s.license_classes?.length && (
                  <p className="text-xs">Hạng: {s.license_classes.join(', ')}</p>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <Button onClick={() => (onPick ? onPick(s) : setDetail(s))}>
                  Mở danh sách
                </Button>
                <Can permission="exam:manage">
                  <Button
                   
                    variant="outline"
                    onClick={() => setEditing(s)}
                    disabled={s.status === 'CONFIRMED'}
                  >
                    <Pencil size={13} />
                    Sửa
                  </Button>
                </Can>
              </div>
            </div>
          ))}
        </div>
      )}
      <SessionFormDialog
        type={type}
        session={editing}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}