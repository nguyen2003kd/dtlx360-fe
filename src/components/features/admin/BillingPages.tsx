import { useMemo, useRef, useState } from 'react';
import { Download, Eye, Paperclip, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useServerList } from '@/hooks/use-server-list';
import { getErrorMessage } from '@/utils/error';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  exportSubmissions,
  exportInvoices,
  getListSubmissionsQueryKey,
  getListInvoicesQueryKey,
  getListYardBookingsQueryKey,
  useCancelSubmission,
  useCollectYardFee,
  useCreateInvoice,
  useCreateSubmission,
  useCreateYardBooking,
  useApproveInvoice,
  useRejectInvoice,
  usePayInvoice,
  usePaySubmission,
  useRefundSubmission,
  useGetSubmission,
  useGetInvoice,
  useGetYardBooking,
  useInvoiceFileUrl,
  useUploadInvoiceFile,
  useListEligibleEnrollments,
  useListInvoices,
  useListSubmissions,
  useListYardBookings,
  usePreviewSubmission,
  useRemitYardFee,
  useYardFeeSummary,
} from '@/api/endpoints/finance/finance';
import { useListCourses } from '@/api/endpoints/courses/courses';
import {
  useListExamCandidates,
  useListExamSessions,
} from '@/api/endpoints/examination/examination';
import { useEnrollmentLookup, useStudentLookup } from '@/hooks/use-paged-lookups';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListVehicles } from '@/api/endpoints/vehicles/vehicles';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import type {
  CreateInvoiceRequestKind,
  InvoiceView,
  PaymentRequest,
  SubmissionView,
  SubmissionDetails,
  SubmissionFeeItemInput,
  VehicleInvoiceDetails,
  YardBookingView,
  YardParticipantView,
} from '@/api/models';
import { DetailRow, StatusBadge } from './common';
import { fmtDate, fmtDateTime, fmtMoney, PAYMENT_METHODS } from './format';
import { escapeHtml, printPages } from '@/lib/print';
import { downloadCsv } from './download';
import { MAX_DOC_SIZE, prepareDocumentFile, validateUploadFile } from './upload';
import {
  canConfirmSubmission,
  submissionRequestKey,
  validSubmissionRequest,
  type ConfirmedSubmissionPreview,
} from './submission-preview';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

const SUBMISSION_STATUS: Record<string, { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
  PENDING: { label: 'Chưa thanh toán', tone: 'warn' },
  PARTIAL: { label: 'Thanh toán một phần', tone: 'warn' },
  PAID: { label: 'Đã thanh toán', tone: 'good' },
  CANCELLED: { label: 'Đã huỷ', tone: 'muted' },
};
const INVOICE_KINDS: Record<string, string> = {
  FUEL: 'Xăng dầu',
  REPAIR: 'Sửa chữa',
  MAINTENANCE: 'Bảo dưỡng',
  PARTS: 'Phụ tùng',
  OTHER: 'Rửa xe & khác',
};
const INVOICE_STATUS: Record<string, { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
  PENDING: { label: 'Chờ duyệt', tone: 'warn' },
  APPROVED: { label: 'Đã duyệt', tone: 'good' },
  REJECTED: { label: 'Từ chối', tone: 'bad' },
  CANCELLED: { label: 'Đã huỷ', tone: 'muted' },
};
const PAYERS: Record<string, string> = {
  CENTER: 'Trung tâm',
  INVESTOR: 'Nhà đầu tư',
  INSTRUCTOR_ADVANCE: 'GV ứng trước',
};
const SHIFTS: Record<string, string> = { SANG: 'Ca sáng (07:00)', CHIEU: 'Ca chiều (13:30)' };

function approvalBadge(s?: string) {
  const meta = (s && INVOICE_STATUS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
}
// A03 §8 — tầng duyệt theo spending.limits; BE chỉ fill khi
// approval_status=PENDING. "" + tier_configured=false = thiếu
// cấu hình → approve trả CONFIGURATION_REQUIRED.
const TIER_LABELS: Record<string, { label: string; tone: 'warn' | 'bad' | 'muted' }> = {
  DIRECTOR: { label: 'Chờ GĐ duyệt', tone: 'warn' },
  OWNER: { label: 'Cần CSH duyệt', tone: 'bad' },
  BLOCKED: { label: 'Vượt trần duyệt', tone: 'bad' },
};
function tierBadge(r: InvoiceView) {
  if (r.approval_status !== 'PENDING') return null;
  if (r.tier_configured === false)
    return <StatusBadge label="Chưa cấu hình hạn mức duyệt" tone="warn" />;
  const t = TIER_LABELS[r.required_tier ?? ''];
  return t ? <StatusBadge label={t.label} tone={t.tone} /> : null;
}
function submissionBadge(s?: string) {
  const meta = (s && SUBMISSION_STATUS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
}
type SubmissionExt = SubmissionView;
const detailsOf = (v: { details?: Record<string, unknown> }) =>
  (v.details ?? {}) as SubmissionDetails & VehicleInvoiceDetails;

/** Form ghi nhận tiền — dùng chung cho phiếu nộp, thực chi hóa đơn,
 * thu hộ/nộp TT tập sân. reference = idempotency key. */
export function PaymentFormDialog({
  open,
  onClose,
  title,
  hint,
  showAllowOverpay,
  defaultAmount,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  showAllowOverpay?: boolean;
  defaultAmount?: number;
  onSubmit: (v: PaymentRequest) => Promise<void>;
}) {
  const [amount, setAmount] = useState(defaultAmount ? String(defaultAmount) : '');
  const [method, setMethod] = useState<NonNullable<PaymentRequest['payment_method']>>('CASH');
  const [paidBy, setPaidBy] = useState('');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState('');
  const [note, setNote] = useState('');
  const [allowOverpay, setAllowOverpay] = useState(false);
  const [pending, setPending] = useState(false);
  const submit = async () => {
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error('Nhập số tiền hợp lệ (> 0)');
      return;
    }
    setPending(true);
    try {
      await onSubmit({
        amount: n,
        payment_method: method,
        paid_by: paidBy || undefined,
        reference: reference || undefined,
        paid_at: paidAt || undefined,
        note: note || undefined,
        ...(showAllowOverpay && allowOverpay ? { allow_overpay: true } : {}),
      });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  };
  return (
    <FormDialog
      pending={pending}
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={hint}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Số tiền (VNĐ)" required>
          <Input
            type="number"
            min={1}
            step={1}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Phương thức">
          <Select value={method} onChange={(e) => setMethod(e.target.value as NonNullable<PaymentRequest['payment_method']>)}>
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Người nộp/nhận">
          <Input value={paidBy} maxLength={150} onChange={(e) => setPaidBy(e.target.value)} />
        </Field>
        <Field label="Ngày thanh toán">
          <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
        </Field>
        <Field label="Mã tham chiếu" hint="Mã giao dịch / số chứng từ (không được trùng trên cùng phiếu)">
          <Input value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Ghi chú">
          <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {showAllowOverpay && (
        <label className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={allowOverpay}
            onChange={(e) => setAllowOverpay(e.target.checked)}
          />
          Cho phép thu vượt số phải thu (ghi nhận khoản thu dư để đối trừ hoặc hoàn trả sau)
        </label>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={pending}>
          Đóng
        </Button>
        <Button variant="success" onClick={() => void submit()} loading={pending}>
          {pending ? 'Đang ghi...' : 'Ghi nhận'}
        </Button>
      </div>
    </FormDialog>
  );
}

// ============================ Phiếu nộp hồ sơ ============================

function useFeeCatalog() {
  const q = useGetSetting('fees.schedule');
  return useMemo(() => {
    const value = q.data?.data?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.entries(value as Record<string, { name?: string; amount?: number }>)
      .map(([code, v]) => ({ code, name: v?.name ?? code, amount: v?.amount ?? 0 }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [q.data]);
}

interface SubmissionForm {
  investor_id: string;
  course_id: string;
  enrollment_ids: Set<string>;
  fee_items: SubmissionFeeItemInput[];
  note: string;
}

export function SubmissionCreateDialog({
  onClose,
  scopedCourses,
  investorLabel,
}: {
  onClose: () => void;
  scopedCourses?: { id: string; label: string }[];
  investorLabel?: string;
}) {
  const user = useAuthStore((s) => s.user);
  const isInvestor = user?.role === 'INVESTOR';
  const fixedInvestor = isInvestor ? (user?.linked_entity_id ?? '') : '';
  const permissions = useAuthStore((s) => s.permissions);
  const allowed = permissions.has('finance:write') && (!isInvestor || !!fixedInvestor);
  const [form, setForm] = useState<SubmissionForm>({
    investor_id: fixedInvestor,
    course_id: '',
    enrollment_ids: new Set(),
    fee_items: [],
    note: '',
  });
  const [snapshot, setSnapshot] = useState<ConfirmedSubmissionPreview | null>(null);
  const inFlight = useRef(false);
  const investors = useListInvestors(
    { per_page: 100, is_active: true },
    { query: { enabled: allowed && !isInvestor && permissions.has('investor:read') } },
  );
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: allowed && permissions.has('course:read') && !(scopedCourses && scopedCourses.length > 0) } },
  );
  const courseOptions =
    scopedCourses && scopedCourses.length > 0
      ? scopedCourses
      : (courses.data?.data ?? []).flatMap((c) =>
          c.id ? [{ id: c.id, label: `${c.code ?? c.id}${c.license_class ? ` · ${c.license_class}` : ''}` }] : [],
        );
  const fees = useFeeCatalog();
  const eligible = useListEligibleEnrollments(
    { investor_id: form.investor_id, course_id: form.course_id },
    { query: { enabled: allowed && !!form.investor_id && !!form.course_id } },
  );
  const previewMut = usePreviewSubmission();
  const create = useCreateSubmission();
  const pending = create.isPending || previewMut.isPending;
  const payload = () => ({
    investor_id: form.investor_id,
    course_id: form.course_id,
    enrollment_ids: [...form.enrollment_ids],
    fee_items: form.fee_items.length ? form.fee_items : undefined,
    note: form.note || undefined,
  });
  const currentPayload = payload();
  const preview =
    snapshot?.requestKey === submissionRequestKey(currentPayload) ? snapshot.result : null;
  const validScope =
    allowed &&
    (!isInvestor ||
      (form.investor_id === fixedInvestor && courseOptions.some((c) => c.id === form.course_id)));
  const canPreview = validScope && validSubmissionRequest(currentPayload);
  const canCreate = validScope && canConfirmSubmission(currentPayload, snapshot);
  const blocked = new Map(
    (preview?.blocked_enrollments ?? []).map((b) => [b.enrollment_id ?? '', b.reason ?? '']),
  );
  const validIds = (preview?.enrollment_ids ?? []).filter((id) => !blocked.has(id));

  const onPreview = async () => {
    if (pending || inFlight.current || !canPreview) return;
    inFlight.current = true;
    setSnapshot(null);
    const data = payload();
    try {
      const r = await previewMut.mutateAsync({ data });
      setSnapshot(r.data ? { requestKey: submissionRequestKey(data), result: r.data } : null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      inFlight.current = false;
    }
  };
  const onCreate = async () => {
    if (pending || inFlight.current || !canCreate) return;
    inFlight.current = true;
    try {
      await create.mutateAsync({ data: payload() });
      toast.success('Đã tạo phiếu nộp hồ sơ');
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/submissions'] });
      onClose();
    } catch (err) {
      setSnapshot(null);
      toast.error(getErrorMessage(err));
    } finally {
      inFlight.current = false;
    }
  };
  const toggleEnr = (id?: string) => {
    if (!id) return;
    setForm((f) => {
      const next = new Set(f.enrollment_ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...f, enrollment_ids: next };
    });
    setSnapshot(null);
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && !pending && !inFlight.current && onClose()}
      pending={pending}
      title="Lập phiếu nộp hồ sơ"
      description="Chọn hồ sơ của nhà đầu tư trong khóa và các khoản thu theo biểu phí. Tổng tiền do hệ thống tính — preview trước khi xác nhận."
      className="max-w-4xl"
    >
      <fieldset disabled={pending || !allowed}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nhà đầu tư" required>
            {fixedInvestor ? (
              <Input value={investorLabel || user?.full_name || fixedInvestor} disabled />
            ) : (
              <Select
                value={form.investor_id}
                onChange={(e) => {
                  setForm((f) => ({
                    ...f,
                    investor_id: e.target.value,
                    enrollment_ids: new Set(),
                  }));
                  setSnapshot(null);
                }}
              >
                <option value="">— Chọn nhà đầu tư —</option>
                {(investors.data?.data ?? []).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} — {i.full_name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Khóa học" required>
            <Select
              value={form.course_id}
              onChange={(e) => {
                setForm((f) => ({ ...f, course_id: e.target.value, enrollment_ids: new Set() }));
                setSnapshot(null);
              }}
            >
              <option value="">— Chọn khóa —</option>
              {courseOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {form.investor_id && form.course_id && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-medium">
              Học viên đủ điều kiện ({eligible.data?.data?.length ?? 0})
            </p>
            <div className="max-h-44 overflow-y-auto rounded-md border p-2">
              {eligible.isPending && <p className="p-2 text-sm">Đang tải...</p>}
              {eligible.isError && (
                <p className="p-2 text-sm text-destructive">{getErrorMessage(eligible.error)}</p>
              )}
              {(eligible.data?.data ?? []).map((e) => (
                <label key={e.enrollment_id} className="flex items-center gap-2 px-1 py-1 text-sm">
                  <input
                    type="checkbox"
                    checked={form.enrollment_ids.has(e.enrollment_id ?? '')}
                    onChange={() => toggleEnr(e.enrollment_id)}
                  />
                  {e.student_code} — {e.full_name}
                  <span className="text-xs text-muted-foreground">{workflowStepLabel(e.workflow_step)}</span>
                </label>
              ))}
              {eligible.isSuccess && !(eligible.data?.data ?? []).length && (
                <p className="p-2 text-sm text-muted-foreground">
                  Không có hồ sơ nào đủ điều kiện — mọi học viên đã nằm trong phiếu còn hiệu lực.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Khoản thu theo biểu phí</p>
            <Button
              variant="outline"

              onClick={() => {
                setForm((f) => ({
                  ...f,
                  fee_items: [...f.fee_items, { fee_code: '', quantity: 0 }],
                }));
                setSnapshot(null);
              }}
            >
              <Plus size={14} /> Thêm khoản
            </Button>
          </div>
          {!form.fee_items.length && (
            <p className="text-xs text-muted-foreground">
              Để trống → áp phí SUBMISSION_FEE × số hồ sơ (biểu phí mặc định).
            </p>
          )}
          {form.fee_items.map((item, i) => (
            <div key={i} className="mb-2.5 grid grid-cols-1 items-start gap-2.5 sm:grid-cols-12">
              <Field label="Khoản phí" required className="sm:col-span-5">
                <Select
                  value={item.fee_code}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      fee_items: f.fee_items.map((x, j) =>
                        j === i ? { ...x, fee_code: e.target.value } : x,
                      ),
                    }))
                  }
                >
                  <option value="">— Chọn khoản phí —</option>
                  {fees.map((f) => (
                    <option key={f.code} value={f.code}>
                      {f.code} — {f.name} ({fmtMoney(f.amount)})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Số lượng" hint="0 = theo đầu hồ sơ" className="sm:col-span-3">
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={item.quantity ?? 0}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      fee_items: f.fee_items.map((x, j) =>
                        j === i
                          ? { ...x, quantity: Math.max(0, Math.round(Number(e.target.value))) }
                          : x,
                      ),
                    }))
                  }
                />
              </Field>
              <Field label="Ghi chú" className="sm:col-span-3">
                <Input
                  value={item.note ?? ''}
                  maxLength={300}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      fee_items: f.fee_items.map((x, j) =>
                        j === i ? { ...x, note: e.target.value || undefined } : x,
                      ),
                    }))
                  }
                />
              </Field>
              <Button
                variant="outline"
                size="icon"
                className="sm:col-span-1 sm:mt-6"
                onClick={() => {
                  setForm((f) => ({ ...f, fee_items: f.fee_items.filter((_, j) => j !== i) }));
                  setSnapshot(null);
                }}
              >
                Xoá
              </Button>
            </div>
          ))}
          {!fees.length && form.fee_items.length > 0 && (
            <p className="text-xs text-amber-700">
              Biểu phí trung tâm chưa được cấu hình — vui lòng thiết lập tại mục Cài đặt trước khi lập phiếu thu.
            </p>
          )}
        </div>

        <Field label="Ghi chú phiếu" className="mt-3">
          <Input
            value={form.note}
            maxLength={500}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          />
        </Field>
      </fieldset>
      {preview && (
        <div className="mt-4 rounded-md border bg-slate-50 p-3 text-sm">
          <p className="font-medium">
            Tổng phải thu: {fmtMoney(preview.total_expected)} · {validIds.length} hồ sơ hợp lệ
            {preview.fee_configured === false && (
              <span className="text-amber-700"> · biểu phí chưa cấu hình</span>
            )}
          </p>
          {(preview.fee_items ?? []).length > 0 && (
            <div className="ops-mini-table mt-2">
              <table>
              <thead>
                <tr className="border-b text-left">
                  <th className="p-1">Mã phí</th>
                  <th className="p-1">Tên</th>
                  <th className="p-1 text-right">Đơn giá</th>
                  <th className="p-1 text-right">SL</th>
                  <th className="p-1 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {(preview.fee_items ?? []).map((f, i) => (
                  <tr key={i} className="border-b last:border-none">
                    <td className="p-1">{f.fee_code}</td>
                    <td className="p-1">{f.fee_name}</td>
                    <td className="p-1 text-right">{fmtMoney(f.unit_amount)}</td>
                    <td className="p-1 text-right">{f.quantity}</td>
                    <td className="p-1 text-right">{fmtMoney(f.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          )}
          {(preview.blocked_enrollments ?? []).length > 0 && (
            <p className="mt-2 text-xs text-amber-700">
              {(preview.blocked_enrollments ?? []).length} hồ sơ bị chặn:{' '}
              {(preview.blocked_enrollments ?? [])
                .map((b) => `${b.student_code ?? b.enrollment_id} (${b.reason})`)
                .join('; ')}
            </p>
          )}
        </div>
      )}

      {!canCreate && (
        <p className="mt-3 text-xs text-muted-foreground">
          Xem trước tổng tiền hợp lệ và không còn hồ sơ bị chặn trước khi tạo phiếu. Khi thay đổi dữ
          liệu, cần xem trước lại.
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={pending}>
          Đóng
        </Button>
        <Button
          variant={canCreate ? 'outline' : 'default'}
          loading={previewMut.isPending}
          onClick={() => void onPreview()}
          disabled={pending || !canPreview}
        >
          {previewMut.isPending ? 'Đang tính...' : 'Xem trước tổng tiền'}
        </Button>
        <Button
          variant={canCreate ? 'default' : 'outline'}
          loading={create.isPending}
          onClick={() => void onCreate()}
          disabled={pending || !canCreate}
        >
          {create.isPending ? 'Đang tạo...' : 'Tạo phiếu'}
        </Button>
      </div>
    </FormDialog>
  );
}

export function SubmissionDetailDialog({
  submission,
  onClose,
  onPay,
  onRefund,
}: {
  submission: SubmissionView | null;
  onClose: () => void;
  onPay?: (s: SubmissionView) => void;
  onRefund?: (s: SubmissionExt) => void;
}) {
  const id = submission?.id;
  const q = useGetSubmission(id ?? '', { query: { enabled: !!id } });
  const view = q.data?.data as SubmissionExt | undefined;
  const d = view?.details ? detailsOf(view as { details?: Record<string, unknown> }) : {};
  const canWrite = hasPermission(useAuthStore((s) => s.permissions), 'finance:write');
  const outstanding = view?.outstanding ?? 0;
  const overpaid = view?.overpaid_amount ?? 0;
  const refunded = view?.refunded_amount ?? 0;
  return (
    <FormDialog
      open={!!submission}
      onOpenChange={(o) => !o && onClose()}
      title={`Phiếu nộp ${view?.investor_code ?? ''} — ${view?.investor_name ?? ''}`}
      className="max-w-3xl"
    >
      {q.isPending && <p className="p-2 text-sm">Đang tải...</p>}
      {q.isError && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(q.error)}
        </p>
      )}
      {view && !q.isError && (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-x-4">
            <DetailRow label="Ngày lập">{fmtDateTime(view.created_at)}</DetailRow>
            <DetailRow label="Trạng thái">{submissionBadge(view.approval_status)}</DetailRow>
            <DetailRow label="Khóa học">{String(d.course_code ?? '—')}</DetailRow>
            <DetailRow label="Số hồ sơ">{(d.enrollment_ids ?? []).length}</DetailRow>
            <DetailRow label="Tổng phải thu">{fmtMoney(view.amount)}</DetailRow>
            <DetailRow label="Đã thu ròng">{fmtMoney(view.paid_amount)}</DetailRow>
            <DetailRow label="Còn nợ">
              <span className={outstanding > 0 ? 'font-semibold text-amber-700' : ''}>
                {fmtMoney(outstanding)}
              </span>
            </DetailRow>
            {overpaid > 0 && (
              <DetailRow label="Thu dư (chờ hoàn)">
                <span className="font-semibold text-sky-700">{fmtMoney(overpaid)}</span>
              </DetailRow>
            )}
            {refunded > 0 && (
              <DetailRow label="Đã hoàn tiền dư">{fmtMoney(refunded)}</DetailRow>
            )}
            {d.fee_per_student != null && !d.fee_items?.length && (
              <DetailRow label="Đơn giá/hồ sơ">{fmtMoney(d.fee_per_student)}</DetailRow>
            )}
          </div>
          {(d.fee_items ?? []).length > 0 && (
            <div>
              <p className="mb-1 font-medium">Chi tiết khoản thu theo biểu phí</p>
              <div className="ops-mini-table">
                <table>
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-1">Mã phí</th>
                    <th className="p-1">Tên</th>
                    <th className="p-1 text-right">Đơn giá</th>
                    <th className="p-1 text-right">SL</th>
                    <th className="p-1 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {(d.fee_items ?? []).map((f, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-1">{f.fee_code}</td>
                      <td className="p-1">{f.fee_name}</td>
                      <td className="p-1 text-right">{fmtMoney(f.unit_amount)}</td>
                      <td className="p-1 text-right">{f.quantity}</td>
                      <td className="p-1 text-right">{fmtMoney(f.total_amount)}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </div>
          )}
          <div>
            <p className="mb-1 font-medium">Lịch sử thanh toán</p>
            {(d.payments ?? []).length ? (
              <div className="ops-mini-table">
                <table>
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-1">Ngày</th>
                    <th className="p-1 text-right">Số tiền</th>
                    <th className="p-1">Phương thức</th>
                    <th className="p-1">Tham chiếu</th>
                    <th className="p-1">Người nộp</th>
                  </tr>
                </thead>
                <tbody>
                  {(d.payments ?? []).map((p, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-1">{fmtDate(p.paid_at)}</td>
                      <td className="p-1 text-right">{fmtMoney(p.amount)}</td>
                      <td className="p-1">{PAYMENT_METHODS[p.payment_method ?? ''] ?? '—'}</td>
                      <td className="p-1">{p.reference ?? '—'}</td>
                      <td className="p-1">{p.paid_by ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Chưa ghi nhận khoản thanh toán nào.</p>
            )}
          </div>
          {(d.refunds ?? []).length > 0 && (
            <div>
              <p className="mb-1 font-medium">Lịch sử hoàn tiền thu dư</p>
              <div className="ops-mini-table">
                <table>
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-1">Ngày</th>
                    <th className="p-1 text-right">Số tiền hoàn</th>
                    <th className="p-1">Phương thức</th>
                    <th className="p-1">Tham chiếu</th>
                    <th className="p-1">Người nhận</th>
                  </tr>
                </thead>
                <tbody>
                  {(d.refunds ?? []).map((p, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-1">{fmtDate(p.paid_at)}</td>
                      <td className="p-1 text-right text-rose-700">-{fmtMoney(p.amount)}</td>
                      <td className="p-1">{PAYMENT_METHODS[p.payment_method ?? ''] ?? '—'}</td>
                      <td className="p-1">{p.reference ?? '—'}</td>
                      <td className="p-1">{p.paid_by ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            {/* ORM-064 — in phiếu nộp (bản in nội bộ; phôi phiếu thu
                chính thức chờ khách hàng cung cấp). */}
            <Button
              variant="outline"
              onClick={() => void printPages(submissionReceiptHtml(view as SubmissionView, d))}
            >
              In phiếu
            </Button>
            {onRefund && canWrite && view.approval_status !== 'CANCELLED' && overpaid > 0 && (
              <Button variant="outline" onClick={() => onRefund(view)}>
                Hoàn tiền thu dư
              </Button>
            )}
            {onPay && canWrite && view.approval_status !== 'CANCELLED' && (
              <Button onClick={() => view && onPay(view as SubmissionView)}>
                {outstanding > 0 ? 'Ghi nhận thanh toán' : 'Ghi thu bổ sung'}
              </Button>
            )}
          </div>
        </div>
      )}
    </FormDialog>
  );
}

/** Bản in phiếu nộp hồ sơ — HTML nội bộ, không phải phôi phiếu thu. */
function submissionReceiptHtml(
  s: SubmissionView,
  d: ReturnType<typeof detailsOf>,
): string {
  const feeRows = (d.fee_items ?? [])
    .map(
      (f) =>
        `<tr><td>${escapeHtml(f.fee_code ?? '')}</td><td>${escapeHtml(f.fee_name ?? '')}</td>` +
        `<td style="text-align:right">${escapeHtml(fmtMoney(f.unit_amount))}</td>` +
        `<td style="text-align:right">${f.quantity ?? ''}</td>` +
        `<td style="text-align:right">${escapeHtml(fmtMoney(f.total_amount))}</td></tr>`,
    )
    .join('');
  const payRows = (d.payments ?? [])
    .map(
      (p) =>
        `<tr><td>${escapeHtml(fmtDate(p.paid_at))}</td>` +
        `<td style="text-align:right">${escapeHtml(fmtMoney(p.amount))}</td>` +
        `<td>${escapeHtml(PAYMENT_METHODS[p.payment_method ?? ''] ?? p.payment_method ?? '')}</td>` +
        `<td>${escapeHtml(p.reference ?? '')}</td><td>${escapeHtml(p.paid_by ?? '')}</td></tr>`,
    )
    .join('');
  return `<div class="print-page">
  <p class="print-meta"><i>Bản in nội bộ — chưa phải phôi phiếu thu chính thức</i></p>
  <h2 style="margin:0 0 8px;font-size:18px">PHIẾU NỘP HỒ SƠ ${escapeHtml(s.investor_code ?? '')}</h2>
  <table class="print-table"><tbody>
    <tr><td><b>Nhà đầu tư</b></td><td>${escapeHtml(`${s.investor_code ?? ''} ${s.investor_name ?? ''}`.trim())}</td></tr>
    <tr><td><b>Ngày lập</b></td><td>${escapeHtml(fmtDateTime(s.created_at))}</td></tr>
    <tr><td><b>Trạng thái</b></td><td>${escapeHtml(s.approval_status ?? '')}</td></tr>
    <tr><td><b>Khóa học</b></td><td>${escapeHtml(String(d.course_code ?? '—'))}</td></tr>
    <tr><td><b>Số hồ sơ</b></td><td>${(d.enrollment_ids ?? []).length}</td></tr>
    <tr><td><b>Phải thu</b></td><td>${escapeHtml(fmtMoney(s.amount))}</td></tr>
    <tr><td><b>Đã thu</b></td><td>${escapeHtml(fmtMoney(s.paid_amount))}</td></tr>
    <tr><td><b>Còn nợ</b></td><td>${escapeHtml(fmtMoney(s.outstanding))}</td></tr>
  </tbody></table>
  ${feeRows ? `<h3 style="font-size:14px;margin:16px 0 4px">Khoản thu</h3><table class="print-table"><thead><tr><th>Mã phí</th><th>Tên</th><th>Đơn giá</th><th>SL</th><th>Thành tiền</th></tr></thead><tbody>${feeRows}</tbody></table>` : ''}
  <h3 style="font-size:14px;margin:16px 0 4px">Lịch sử thanh toán</h3>
  ${payRows ? `<table class="print-table"><thead><tr><th>Ngày</th><th>Số tiền</th><th>Phương thức</th><th>Tham chiếu</th><th>Người nộp</th></tr></thead><tbody>${payRows}</tbody></table>` : '<p class="print-meta">Chưa ghi nhận khoản thanh toán nào.</p>'}
</div>`;
}

export function SubmissionsPage() {
  const list = useServerList<{ status?: string; investor_id?: string; from?: string; to?: string }>({
    perPage: 10,
    sort: 'created_at',
    order: 'desc',
  });
  const perms = useAuthStore((s) => s.permissions);
  const query = useListSubmissions(list.params);
  const investors = useListInvestors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'investor:read') } },
  );
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<SubmissionView | null>(null);
  const [paying, setPaying] = useState<SubmissionView | null>(null);
  const [refunding, setRefunding] = useState<SubmissionExt | null>(null);
  const [cancelling, setCancelling] = useState<SubmissionView | null>(null);
  const pay = usePaySubmission();
  const refund = useRefundSubmission();
  const cancel = useCancelSubmission();
  const canWrite = hasPermission(useAuthStore((s) => s.permissions), 'finance:write');
  const canExport = hasPermission(useAuthStore((s) => s.permissions), 'data:export');

  const columns: ServerColumn<SubmissionView>[] = [
    {
      id: 'created',
      header: 'Ngày lập',
      sortKey: 'created_at',
      cell: (r) => fmtDateTime(r.created_at),
    },
    {
      id: 'investor',
      header: 'Nhà đầu tư',
      cell: (r) => `${r.investor_code ?? ''} ${r.investor_name ?? ''}`.trim() || '—',
    },
    {
      id: 'course',
      header: 'Khóa / số hồ sơ',
      cell: (r) => {
        const d = detailsOf(r);
        return `${d.course_code ?? '—'} · ${(d.enrollment_ids ?? []).length} hồ sơ`;
      },
    },
    { id: 'amount', header: 'Phải thu', sortKey: 'amount', cell: (r) => fmtMoney(r.amount) },
    { id: 'paid', header: 'Đã thu', cell: (r) => fmtMoney(r.paid_amount) },
    {
      id: 'debt',
      header: 'Còn nợ / Thu dư',
      cell: (r) => {
        const over = (r as SubmissionExt).overpaid_amount ?? 0;
        return (
          <div>
            <span className={(r.outstanding ?? 0) > 0 ? 'font-medium text-amber-700' : ''}>
              {fmtMoney(r.outstanding)}
            </span>
            {over > 0 && (
              <div className="text-xs font-medium text-sky-700">Thu dư: {fmtMoney(over)}</div>
            )}
          </div>
        );
      },
    },
    { id: 'status', header: 'Trạng thái', cell: (r) => submissionBadge(r.approval_status) },
    {
      id: 'actions',
      header: 'Thao tác',
      cell: (r) => {
        const over = (r as SubmissionExt).overpaid_amount ?? 0;
        return (
          <div className="flex flex-wrap gap-1">
            <Button variant="outline" size="sm" onClick={() => setDetail(r)}>
              <Eye size={14} /> Chi tiết
            </Button>
            {canWrite && r.approval_status !== 'CANCELLED' && (r.outstanding ?? 0) > 0 && (
              <Button variant="outline" size="sm" onClick={() => setPaying(r)}>
                Ghi thu
              </Button>
            )}
            {canWrite && r.approval_status !== 'CANCELLED' && over > 0 && (
              <Button variant="outline" size="sm" onClick={() => setRefunding(r as SubmissionExt)}>
                Hoàn dư
              </Button>
            )}
            {canWrite && r.approval_status !== 'CANCELLED' && (
              <Button variant="outline" size="sm" onClick={() => setCancelling(r)}>
                Huỷ
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className={panel}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Phiếu nộp hồ sơ nhà đầu tư</h2>
          <p className="text-xs text-muted-foreground">
            Phân biệt phải thu / thực thu / công nợ — một phiếu có thể thanh toán nhiều lần.
          </p>
        </div>
        <div className="flex gap-2">
          {canExport && (
            <Button
              variant="outline"
             
              onClick={async () => {
                try {
                  const csv = await exportSubmissions({
                    status: list.filters.status,
                    from: list.filters.from,
                    to: list.filters.to,
                  });
                  downloadCsv(csv, 'phieu-nop-ho-so.csv');
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
            >
              <Download size={14} /> CSV
            </Button>
          )}
          <Can permission="finance:write">
            <Button onClick={() => setCreating(true)}>
              <Plus size={14} /> Lập phiếu
            </Button>
          </Can>
        </div>
      </div>
      <ServerTable
        data={query.data?.data ?? []}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(r) => r.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm theo mã NĐT, khóa..."
        toolbar={
          <>
            <Select
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(SUBMISSION_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.investor_id ?? ''}
              onChange={(e) => list.setFilter('investor_id', e.target.value || undefined)}
            >
              <option value="">Mọi nhà đầu tư</option>
              {(investors.data?.data ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              className="w-36"
              value={list.filters.from ?? ''}
              onChange={(e) => list.setFilter('from', e.target.value || undefined)}
            />
            <Input
              type="date"
              className="w-36"
              value={list.filters.to ?? ''}
              onChange={(e) => list.setFilter('to', e.target.value || undefined)}
            />
          </>
        }
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      {creating && <SubmissionCreateDialog onClose={() => setCreating(false)} />}
      {detail && (
        <SubmissionDetailDialog
          submission={detail}
          onClose={() => setDetail(null)}
          onPay={(s) => {
            setDetail(null);
            setPaying(s);
          }}
          onRefund={(s) => {
            setDetail(null);
            setRefunding(s);
          }}
        />
      )}
      {paying && (
        <PaymentFormDialog
          open={!!paying}
          onClose={() => setPaying(null)}
          title={`Ghi nhận thanh toán — còn nợ ${fmtMoney(paying?.outstanding)}`}
          hint="Ghi nhiều lần tới hết số phải thu; tích chọn 'Cho phép thu vượt' nếu NĐT chuyển dư."
          showAllowOverpay
          defaultAmount={paying.outstanding && paying.outstanding > 0 ? paying.outstanding : undefined}
          onSubmit={async (v) => {
            if (!paying?.id) return;
            await pay.mutateAsync({
              id: paying.id,
              data: v,
            });
            toast.success('Đã ghi nhận thanh toán');
            void queryClient.invalidateQueries({ queryKey: getListSubmissionsQueryKey() });
          }}
        />
      )}
      {refunding && (
        <PaymentFormDialog
          open={!!refunding}
          onClose={() => setRefunding(null)}
          title={`Hoàn tiền thu dư — tối đa ${fmtMoney(refunding.overpaid_amount)}`}
          hint="Ghi nhận phiếu chi hoàn lại khoản thu dư trên phiếu nộp hồ sơ."
          defaultAmount={refunding.overpaid_amount}
          onSubmit={async (v) => {
            if (!refunding.id) return;
            await refund.mutateAsync({
              id: refunding.id,
              data: v,
            });
            toast.success('Đã hoàn tiền thu dư');
            void queryClient.invalidateQueries({ queryKey: getListSubmissionsQueryKey() });
          }}
        />
      )}
      <ConfirmDialog
        confirmLabel="Hủy phiếu"
        tone="destructive"
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title="Huỷ phiếu nộp hồ sơ?"
        description={`Phiếu ${cancelling?.investor_code ?? ''} — ${fmtMoney(cancelling?.amount)} sẽ bị huỷ; lịch sử thanh toán giữ nguyên.`}
        pending={cancel.isPending}
        onConfirm={async () => {
          if (!cancelling?.id) return;
          try {
            await cancel.mutateAsync({ id: cancelling.id });
            toast.success('Đã huỷ phiếu');
            void queryClient.invalidateQueries({ queryKey: getListSubmissionsQueryKey() });
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
          setCancelling(null);
        }}
      />
    </div>
  );
}

// ============================ Hóa đơn phương tiện ============================

export function InvoiceCreateDialog({
  onClose,
  vehicleId,
}: {
  onClose: () => void;
  /** ORM-025 — prefill xe khi mở từ tab Bảo dưỡng trên trang Giấy tờ xe. */
  vehicleId?: string;
}) {
  const [form, setForm] = useState({
    vehicle_id: vehicleId ?? '',
    kind: 'FUEL' as CreateInvoiceRequestKind,
    invoice_no: '',
    supplier: '',
    invoice_date: '',
    amount: '',
    payment_method: 'CASH',
    paid_by: '',
    payer: 'CENTER',
    liters: '',
    tax_amount: '',
    description: '',
  });
  const perms = useAuthStore((s) => s.permissions);
  const vehicles = useListVehicles(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'vehicle:read') } },
  );
  const investors = useListInvestors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'investor:read') } },
  );
  const create = useCreateInvoice();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const investorName = (vid?: string) =>
    (investors.data?.data ?? []).find(
      (i) => i.id === (vehicles.data?.data ?? []).find((v) => v.id === vid)?.investor_id,
    )?.full_name;

  const submit = async () => {
    const amount = Math.round(Number(form.amount));
    if (!form.vehicle_id || !form.invoice_no.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Nhập xe, số hóa đơn và số tiền hợp lệ');
      return;
    }
    try {
      await create.mutateAsync({
        data: {
          vehicle_id: form.vehicle_id,
          kind: form.kind,
          invoice_no: form.invoice_no.trim(),
          supplier: form.supplier || undefined,
          invoice_date: form.invoice_date || undefined,
          amount,
          payment_method: form.payment_method as 'CASH',
          paid_by: form.paid_by || undefined,
          payer: form.payer as 'CENTER',
          liters:
            form.kind === 'FUEL' && form.liters !== '' ? Number(form.liters) : undefined,
          tax_amount: form.tax_amount !== '' ? Math.round(Number(form.tax_amount)) : undefined,
          description: form.description || undefined,
        },
      });
      toast.success('Đã ghi nhận hóa đơn');
      void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      pending={create.isPending}
      title="Ghi nhận hóa đơn phương tiện"
      description="Không cho phép trùng số hóa đơn của cùng nhà cung cấp; khoản vượt hạn mức sẽ chuyển sang trạng thái chờ duyệt. Sau khi duyệt, kế toán ghi nhận thực chi riêng."
      className="max-w-3xl"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Xe" required>
          <Select
            value={form.vehicle_id}
            onChange={(e) => set('vehicle_id', e.target.value)}
            disabled={!!vehicleId}
          >
            <option value="">— Chọn xe —</option>
            {(vehicles.data?.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_number}
                {v.investor_id ? ` · ${investorName(v.id) ?? ''}` : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Loại chi phí" required>
          <Select
            value={form.kind}
            onChange={(e) => set('kind', e.target.value as CreateInvoiceRequestKind)}
          >
            {Object.entries(INVOICE_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Người chi" required>
          <Select value={form.payer} onChange={(e) => set('payer', e.target.value)}>
            {Object.entries(PAYERS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Số hóa đơn" required>
          <Input
            value={form.invoice_no}
            maxLength={50}
            onChange={(e) => set('invoice_no', e.target.value)}
          />
        </Field>
        <Field label="Ngày hóa đơn">
          <Input
            type="date"
            value={form.invoice_date}
            onChange={(e) => set('invoice_date', e.target.value)}
          />
        </Field>
        <Field label="Nhà cung cấp">
          <Input
            value={form.supplier}
            maxLength={150}
            onChange={(e) => set('supplier', e.target.value)}
          />
        </Field>
        <Field label="Số tiền (VNĐ)" required>
          <Input
            type="number"
            min={1}
            step={1}
            value={form.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        </Field>
        <Field label="Thuế theo chứng từ">
          <Input
            type="number"
            min={0}
            step={1}
            value={form.tax_amount}
            onChange={(e) => set('tax_amount', e.target.value)}
          />
        </Field>
        {form.kind === 'FUEL' && (
          <Field label="Số lít nhiên liệu">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.liters}
              onChange={(e) => set('liters', e.target.value)}
            />
          </Field>
        )}
        <Field label="Phương thức thanh toán" required>
          <Select
            value={form.payment_method}
            onChange={(e) => set('payment_method', e.target.value)}
          >
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Người chi trực tiếp">
          <Input
            value={form.paid_by}
            maxLength={150}
            onChange={(e) => set('paid_by', e.target.value)}
          />
        </Field>
        <Field label="Nội dung" className="col-span-2 sm:col-span-3">
          <Input
            value={form.description}
            maxLength={500}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={create.isPending}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} loading={create.isPending}>
          {create.isPending ? 'Đang lưu...' : 'Ghi nhận'}
        </Button>
      </div>
    </FormDialog>
  );
}

function InvoiceDetailDialog({
  invoice: selected,
  onClose,
}: {
  invoice: InvoiceView | null;
  onClose: () => void;
}) {
  const detail = useGetInvoice(selected?.id ?? '', { query: { enabled: !!selected?.id } });
  const invoice = detail.data?.data;
  const d = invoice ? detailsOf(invoice) : {};
  const payments = (d.payments ?? []) as { amount?: number; paid_at?: string; payment_method?: string; reference?: string; paid_by?: string; note?: string }[];
  // A03 §8 — vết duyệt hai tầng (actor/tier/action/at).
  const approvals = (d.approvals ?? []) as { actor_id?: string; role?: string; tier?: string; action?: string; at?: string }[];
  const fileKey = d.file_key ? String(d.file_key) : '';
  const fileUrl = useInvoiceFileUrl(invoice?.id ?? '', { query: { enabled: !!invoice?.id && !!fileKey } });
  const upload = useUploadInvoiceFile();
  const fileRef = useRef<HTMLInputElement>(null);
  const canWrite = hasPermission(useAuthStore((s) => s.permissions), 'finance:write');
  return (
    <FormDialog
      open={!!selected}
      onOpenChange={(o) => !o && onClose()}
      pending={upload.isPending}
      title={`Hóa đơn ${d.invoice_no ?? ''} — ${invoice?.plate_number ?? ''}`}
      className="max-w-3xl"
    >
      {detail.isPending && <p role="status" className="text-sm">Đang tải hóa đơn...</p>}
      {detail.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(detail.error)}</p>}
      {invoice && !detail.isError && (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-x-4">
            <DetailRow label="Loại">{INVOICE_KINDS[String(d.kind ?? '')] ?? '—'}</DetailRow>
            <DetailRow label="Trạng thái duyệt">
              <span className="flex flex-wrap items-center gap-1">
                {approvalBadge(invoice.approval_status)}
                {tierBadge(invoice)}
              </span>
            </DetailRow>
            <DetailRow label="Nhà cung cấp">{String(d.supplier ?? '—')}</DetailRow>
            <DetailRow label="Ngày hóa đơn">{fmtDate(String(d.invoice_date ?? ''))}</DetailRow>
            <DetailRow label="Người chi">{PAYERS[String(d.payer ?? '')] ?? '—'}</DetailRow>
            <DetailRow label="Phương thức">
              {PAYMENT_METHODS[invoice.payment_method ?? ''] ?? '—'}
            </DetailRow>
            {d.liters != null && <DetailRow label="Số lít">{String(d.liters)}</DetailRow>}
            {d.tax_amount != null && (
              <DetailRow label="Thuế">{fmtMoney(d.tax_amount as number)}</DetailRow>
            )}
            <DetailRow label="Số tiền">{fmtMoney(invoice.amount)}</DetailRow>
            <DetailRow label="Đã thực chi">{fmtMoney(invoice.paid_amount)}</DetailRow>
            <DetailRow label="Còn phải chi">
              <span className={(invoice.outstanding ?? 0) > 0 ? 'font-semibold text-amber-700' : ''}>
                {fmtMoney(invoice.outstanding)}
              </span>
            </DetailRow>
            {d.reject_reason != null && (
              <DetailRow label="Lý do từ chối">{String(d.reject_reason)}</DetailRow>
            )}
            <DetailRow label="Chứng từ">
              {fileKey ? (
                fileUrl.data?.data?.url ? (
                  <a
                    className="text-primary underline"
                    href={fileUrl.data.data.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Xem file đính kèm
                  </a>
                ) : (
                  'Đã đính kèm'
                )
              ) : (
                <span className="ops-badge">Thiếu ảnh/file hóa đơn</span>
              )}
            </DetailRow>
          </div>
          {canWrite && (
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f || !invoice.id) return;
                  const vErr = validateUploadFile(f.name, f.size);
                  if (vErr) {
                    toast.error(vErr);
                    return;
                  }
                  const prepared = await prepareDocumentFile(f);
                  if (!prepared || prepared.size > MAX_DOC_SIZE) {
                    toast.error('Không đọc được tệp hoặc dung lượng vượt quá 100 MB.');
                    return;
                  }
                  try {
                    await upload.mutateAsync({ id: invoice.id, data: { file: prepared } });
                    toast.success('Đã tải chứng từ');
                    void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
                    void detail.refetch();
                    void fileUrl.refetch();
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              />
              <Button variant="outline" onClick={() => fileRef.current?.click()}>
                <Paperclip size={14} /> {fileKey ? 'Thay chứng từ' : 'Tải chứng từ'}
              </Button>
            </div>
          )}
          {!!approvals.length && (
            <div>
              <p className="mb-1 font-medium">Vết phê duyệt (hai tầng)</p>
              <div className="ops-mini-table">
                <table>
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-1">Thời điểm</th>
                    <th className="p-1">Tầng</th>
                    <th className="p-1">Vai trò</th>
                    <th className="p-1">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {approvals.map((a, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-1">{fmtDate(a.at)}</td>
                      <td className="p-1">{a.tier === 'OWNER' ? 'Chủ sở hữu' : 'Giám đốc'}</td>
                      <td className="p-1">{a.role ?? '—'}</td>
                      <td className="p-1">
                        {a.action === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            </div>
          )}
          <div>
            <p className="mb-1 font-medium">Lịch sử thực chi</p>
            {payments.length ? (
              <div className="ops-mini-table">
                <table>
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-1">Ngày</th>
                    <th className="p-1 text-right">Số tiền</th>
                    <th className="p-1">Phương thức</th>
                    <th className="p-1">Tham chiếu</th>
                    <th className="p-1">Người chi</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-1">{fmtDate(p.paid_at)}</td>
                      <td className="p-1 text-right">{fmtMoney(p.amount)}</td>
                      <td className="p-1">{PAYMENT_METHODS[p.payment_method ?? ''] ?? '—'}</td>
                      <td className="p-1">{p.reference ?? '—'}</td>
                      <td className="p-1">{p.paid_by ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Chưa ghi thực chi — duyệt không đồng nghĩa đã trả tiền.
              </p>
            )}
          </div>
        </div>
      )}
    </FormDialog>
  );
}

export function InvoicesPage() {
  const list = useServerList<{ kind?: string; status?: string; vehicle_id?: string; from?: string; to?: string }>({
    perPage: 10,
    sort: 'created_at',
    order: 'desc',
  });
  const perms = useAuthStore((s) => s.permissions);
  const query = useListInvoices(list.params);
  const vehicles = useListVehicles(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'vehicle:read') } },
  );
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<InvoiceView | null>(null);
  const [paying, setPaying] = useState<InvoiceView | null>(null);
  const [rejecting, setRejecting] = useState<InvoiceView | null>(null);
  const [approving, setApproving] = useState<InvoiceView | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const approve = useApproveInvoice();
  const reject = useRejectInvoice();
  const pay = usePayInvoice();
  const canWrite = hasPermission(perms, 'finance:write');
  const canApprove = hasPermission(perms, 'finance:approve');
  // A03 §8 — tầng OWNER chỉ owner:approve_large duyệt được
  // (finance:approve của GĐ không đủ); tầng DIRECTOR chấp nhận
  // cả hai quyền. BE enforce — FE chỉ ẩn nút không thẩm quyền.
  const canApproveLarge = hasPermission(perms, 'owner:approve_large');
  const canApproveTier = (r: InvoiceView) => {
    if (r.approval_status !== 'PENDING') return false;
    if (r.tier_configured === false || r.required_tier === 'BLOCKED')
      return false;
    if (r.required_tier === 'OWNER') return canApproveLarge;
    return canApprove || canApproveLarge;
  };
  const canExport = hasPermission(perms, 'data:export');

  const columns: ServerColumn<InvoiceView>[] = [
    {
      id: 'date',
      header: 'Ngày HĐ',
      sortKey: 'created_at',
      cell: (r) => fmtDate(String(detailsOf(r).invoice_date ?? r.created_at ?? '')),
    },
    {
      id: 'no',
      header: 'Số HĐ / NCC',
      cell: (r) => {
        const d = detailsOf(r);
        return (
          <span>
            <b>{String(d.invoice_no ?? '—')}</b>
            <span className="block text-xs text-muted-foreground">
              {String(d.supplier ?? '')}
            </span>
          </span>
        );
      },
    },
    { id: 'vehicle', header: 'Xe', cell: (r) => r.plate_number ?? '—' },
    {
      id: 'kind',
      header: 'Loại',
      cell: (r) => INVOICE_KINDS[String(detailsOf(r).kind ?? '')] ?? '—',
    },
    {
      id: 'amount',
      header: 'Số tiền',
      sortKey: 'amount',
      cell: (r) => <span className="whitespace-nowrap font-medium">{fmtMoney(r.amount)}</span>,
    },
    {
      id: 'paid',
      header: 'Đã chi',
      cell: (r) => <span className="whitespace-nowrap">{fmtMoney(r.paid_amount)}</span>,
    },
    {
      id: 'left',
      header: 'Còn phải chi',
      cell: (r) => (
        <span
          className={`whitespace-nowrap ${(r.outstanding ?? 0) > 0 ? 'font-medium text-amber-700' : ''}`}
        >
          {fmtMoney(r.outstanding)}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Duyệt',
      cell: (r) => (
        <span className="flex flex-wrap items-center gap-1">
          {approvalBadge(r.approval_status)}
          {tierBadge(r)}
        </span>
      ),
    },
    {
      id: 'act',
      header: 'Thao tác',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setDetail(r)}>
            <Eye size={14} /> Chi tiết
          </Button>
          {canApproveTier(r) && (
            <>
              <Button
                variant="success"
                size="sm"
                disabled={approve.isPending || reject.isPending}
                onClick={() => setApproving(r)}
              >
                {r.required_tier === 'OWNER' ? 'Duyệt (CSH)' : 'Duyệt'}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={approve.isPending || reject.isPending}
                onClick={() => {
                  setRejectReason('');
                  setRejecting(r);
                }}
              >
                Từ chối
              </Button>
            </>
          )}
          {canWrite && r.approval_status === 'APPROVED' && (r.outstanding ?? 0) > 0 && (
            <Button variant="outline" onClick={() => setPaying(r)}>
              Thực chi
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className={panel}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Hóa đơn phương tiện</h2>
          <p className="text-xs text-muted-foreground">
            5 nhóm: xăng dầu · sửa chữa · bảo dưỡng · phụ tùng · rửa xe &amp; khác. Duyệt ≠ thực
            chi.
          </p>
        </div>
        <div className="flex gap-2">
          {canExport && (
            <Button
              variant="outline"
             
              onClick={async () => {
                try {
                  const csv = await exportInvoices({
                    kind: list.filters.kind,
                    status: list.filters.status,
                    vehicle_id: list.filters.vehicle_id,
                  });
                  downloadCsv(csv, 'hoa-don-phuong-tien.csv');
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
            >
              <Download size={14} /> CSV
            </Button>
          )}
          <Can permission="finance:write">
            <Button onClick={() => setCreating(true)}>
              <Plus size={14} /> Ghi hóa đơn
            </Button>
          </Can>
        </div>
      </div>
      <ServerTable
        data={query.data?.data ?? []}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(r) => r.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm số HĐ, nhà cung cấp..."
        toolbar={
          <>
            <Select
              value={list.filters.kind ?? ''}
              onChange={(e) => list.setFilter('kind', e.target.value || undefined)}
            >
              <option value="">Mọi loại</option>
              {Object.entries(INVOICE_KINDS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(INVOICE_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.vehicle_id ?? ''}
              onChange={(e) => list.setFilter('vehicle_id', e.target.value || undefined)}
            >
              <option value="">Mọi xe</option>
              {(vehicles.data?.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate_number}
                </option>
              ))}
            </Select>
          </>
        }
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      {creating && <InvoiceCreateDialog onClose={() => setCreating(false)} />}
      {detail && <InvoiceDetailDialog invoice={detail} onClose={() => setDetail(null)} />}
      <PaymentFormDialog
        open={!!paying}
        onClose={() => setPaying(null)}
        title={`Ghi thực chi — còn phải chi ${fmtMoney(paying?.outstanding)}`}
        hint="Chỉ hóa đơn ĐÃ DUYỆT mới được chi; chi nhiều lần tới hết số tiền hóa đơn."
        onSubmit={async (v) => {
          if (!paying?.id) return;
          await pay.mutateAsync({
            id: paying.id,
            data: v,
          });
          toast.success('Đã ghi thực chi');
          void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
        }}
      />
      <ConfirmDialog
        open={!!approving}
        onOpenChange={(o) => {
          if (!o) setApproving(null);
        }}
        title="Duyệt hóa đơn?"
        confirmLabel="Duyệt hóa đơn"
        tone="success"
        pending={approve.isPending}
        description={`Hóa đơn ${String(approving ? (detailsOf(approving).invoice_no ?? '—') : '—')} · Xe ${approving?.plate_number ?? '—'} · Số tiền ${fmtMoney(approving?.amount)}. Duyệt không đồng nghĩa đã thực chi.`}
        onConfirm={async () => {
          if (
            !approving?.id ||
            approve.isPending ||
            !canApproveTier(approving) ||
            approving.approval_status !== 'PENDING'
          )
            return;
          try {
            await approve.mutateAsync({ id: approving.id });
            toast.success('Đã duyệt hóa đơn');
            void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
            setApproving(null);
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
      <FormDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        pending={reject.isPending}
        title="Từ chối hóa đơn"
      >
        <Field label="Lý do từ chối">
          <Input
            value={rejectReason}
            maxLength={300}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </Field>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" disabled={reject.isPending} onClick={() => setRejecting(null)}>
            Đóng
          </Button>
          <Button
            variant="destructive"
            loading={reject.isPending}
            onClick={async () => {
              if (!rejecting?.id) return;
              try {
                await reject.mutateAsync({
                  id: rejecting.id,
                  data: { reason: rejectReason || undefined },
                });
                toast.success('Đã từ chối hóa đơn');
                void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
                setRejecting(null);
                setRejectReason('');
              } catch (err) {
                toast.error(getErrorMessage(err));
              }
            }}
          >
            Từ chối
          </Button>
        </div>
      </FormDialog>
    </div>
  );
}

// ============================ Tập sân ============================

export function YardCreateDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({
    course_id: '',
    instructor_id: '',
    vehicle_id: '',
    exam_session_id: '',
    date: '',
    shift: 'SANG',
    hours: '1',
    enrollment_ids: new Set<string>(),
    note: '',
  });
  const perms = useAuthStore((s) => s.permissions);
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'course:read') } },
  );
  const instructors = useListInstructors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'instructor:read') } },
  );
  const vehicles = useListVehicles(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'vehicle:read') } },
  );
  // ORM-108 — [D] §16.1: tập sân gắn kỳ sát hạch (tuỳ chọn). Khi
  // chọn kỳ, chỉ hiện HV là thí sinh kỳ đó và HV của GV đã chọn.
  const sessions = useListExamSessions(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'exam:read') } },
  );
  const officialSessions = (sessions.data?.data ?? []).filter(
    (s) => s.session_type === 'OFFICIAL_EXAM',
  );
  const sessionCands = useListExamCandidates(form.exam_session_id, {
    query: { enabled: !!form.exam_session_id },
  });
  const candEnrollIds = useMemo(
    () =>
      new Set(
        (sessionCands.data?.data ?? [])
          .map((c) => c.enrollment_id)
          .filter(Boolean) as string[],
      ),
    [sessionCands.data],
  );
  const enrollments = useEnrollmentLookup(
    form.course_id ? { course_id: form.course_id } : {},
    !!form.course_id,
  );
  const students = useStudentLookup({}, !!form.course_id);
  const enrollmentRows = (enrollments.data?.data ?? []).filter((e) => !form.exam_session_id || (!!e.id && candEnrollIds.has(e.id) && e.instructor_id === form.instructor_id));
  const create = useCreateYardBooking();
  const studentLabel = (e: { student_id?: string }) =>
    (students.data?.data ?? []).find((s) => s.id === e.student_id)?.full_name ?? '—';
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    const hours = Number(form.hours);
    if (!form.course_id || !form.instructor_id || !form.date || !form.enrollment_ids.size) {
      toast.error('Chọn khóa, giáo viên, ngày và ít nhất 1 học viên');
      return;
    }
    if (!Number.isFinite(hours) || hours < 0.5 || hours > 24) {
      toast.error('Số giờ phải trong 0.5–24');
      return;
    }
    try {
      await create.mutateAsync({
        data: {
          course_id: form.course_id,
          instructor_id: form.instructor_id,
          vehicle_id: form.vehicle_id || undefined,
          date: form.date,
          shift: form.shift as 'SANG',
          hours,
          enrollment_ids: [...form.enrollment_ids],
          exam_session_id: form.exam_session_id || undefined,
          note: form.note || undefined,
        },
      });
      toast.success('Đã đăng ký giờ tập sân');
      void queryClient.invalidateQueries({ queryKey: getListYardBookingsQueryKey() });
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/practice-yard/summary'] });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      pending={create.isPending}
      title="Đăng ký giờ tập sân"
      description="Đơn giá lấy từ biểu phí cấu hình — thiếu cấu hình hệ thống sẽ báo lỗi, không tự đặt giá. Đăng ký ≠ đã thanh toán."
      className="max-w-3xl"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Khóa học" required>
          <Select
            value={form.course_id}
            onChange={(e) =>
              setForm((f) => ({ ...f, course_id: e.target.value, enrollment_ids: new Set() }))
            }
          >
            <option value="">— Chọn khóa —</option>
            {(courses.data?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.license_class}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Giáo viên" required>
          <Select
            value={form.instructor_id}
            onChange={(e) => set('instructor_id', e.target.value)}
          >
            <option value="">— Chọn GV —</option>
            {(instructors.data?.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.code} — {i.full_name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Xe (tuỳ chọn)">
          <Select value={form.vehicle_id} onChange={(e) => set('vehicle_id', e.target.value)}>
            <option value="">—</option>
            {(vehicles.data?.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_number}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ngày tập" required>
          <Input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
        <Field label="Ca" required>
          <Select value={form.shift} onChange={(e) => set('shift', e.target.value)}>
            {Object.entries(SHIFTS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Số giờ" required>
          <Input
            type="number"
            min={0.5}
            max={24}
            step={0.5}
            value={form.hours}
            onChange={(e) => set('hours', e.target.value)}
          />
        </Field>
        <Field label="Kỳ sát hạch (tuỳ chọn)">
          <Select
            value={form.exam_session_id}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                exam_session_id: e.target.value,
                enrollment_ids: new Set(),
              }))
            }
          >
            <option value="">— Không gắn kỳ —</option>
            {officialSessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name ?? ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {form.exam_session_id && (
        <p className="mt-2 text-xs text-muted-foreground">
          Gắn kỳ sát hạch: chỉ thí sinh của kỳ là HV của GV đã chọn được đăng ký
          (HDSD §16.1).
        </p>
      )}
      {form.course_id && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">Học viên tham gia</p>
          {(enrollments.isError || students.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(enrollments.error ?? students.error)}
            </p>
          )}
          {(enrollments.isPending || students.isPending) && (
            <p className="text-sm text-muted-foreground">Đang tải danh sách...</p>
          )}
          <div className="max-h-44 overflow-y-auto rounded-md border p-2">
            {enrollmentRows.map((e) => (
              <label key={e.id} className="flex items-center gap-2 px-1 py-1 text-sm">
                <input
                  type="checkbox"
                  checked={form.enrollment_ids.has(e.id ?? '')}
                  onChange={() =>
                    setForm((f) => {
                      const next = new Set(f.enrollment_ids);
                      if (next.has(e.id ?? '')) next.delete(e.id ?? '');
                      else next.add(e.id ?? '');
                      return { ...f, enrollment_ids: next };
                    })
                  }
                />
                {studentLabel(e)}
                <span className="text-xs text-muted-foreground">{workflowStepLabel(e.workflow_step)}</span>
              </label>
            ))}
            {enrollments.isSuccess && !enrollmentRows.length && (
              <p className="p-2 text-sm text-muted-foreground">
                {form.exam_session_id
                  ? 'Không có thí sinh của kỳ là HV của GV này.'
                  : 'Khóa chưa có học viên ghi danh.'}
              </p>
            )}
          </div>
        </div>
      )}
      <Field label="Ghi chú" className="mt-3">
        <Input value={form.note} maxLength={300} onChange={(e) => set('note', e.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={create.isPending}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} loading={create.isPending}>
          {create.isPending ? 'Đang đăng ký...' : 'Đăng ký'}
        </Button>
      </div>
    </FormDialog>
  );
}

export function YardDetailDialog({ booking, onClose }: { booking: YardBookingView | null; onClose: () => void }) {
  const q = useGetYardBooking(booking?.schedule_id ?? '', { query: { enabled: !!booking?.schedule_id } });
  const view = q.data?.data ?? booking;
  const collect = useCollectYardFee();
  const remit = useRemitYardFee();
  const [payingPart, setPayingPart] = useState<{ p: YardParticipantView; mode: 'collect' | 'remit' } | null>(null);
  // A03 §12–13: staff dùng finance:write; GV dùng quyền chuyên biệt
  // yard:collect / yard:remit trong scope chính mình (BE vẫn chặn
  // thao tác ngoài scope — FE chỉ hiện nút theo quyền).
  const perms = useAuthStore((s) => s.permissions);
  const canCollect =
    hasPermission(perms, 'finance:write') || hasPermission(perms, 'yard:collect');
  const canRemit =
    hasPermission(perms, 'finance:write') || hasPermission(perms, 'yard:remit');
  const isTeacher = useAuthStore((s) => s.user?.role === 'TEACHER');
  const canWrite = canCollect || canRemit;
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: getListYardBookingsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/practice-yard/summary'] });
    if (booking?.schedule_id)
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/finance/practice-yard/${booking.schedule_id}`],
      });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/transactions'] });
  };
  const parts = view?.participants ?? [];
  const totals = {
    expected: parts.reduce((a, p) => a + (p.expected ?? 0), 0),
    collected: parts.reduce((a, p) => a + (p.collected ?? 0), 0),
    remitted: parts.reduce((a, p) => a + (p.remitted ?? 0), 0),
    pending: parts.reduce((a, p) => a + (p.remitted_pending ?? 0), 0),
    stuDebt: parts.reduce((a, p) => a + (p.student_debt ?? 0), 0),
    insDebt: parts.reduce((a, p) => a + (p.instructor_debt ?? 0), 0),
  };
  return (
    <FormDialog
      open={!!booking}
      onOpenChange={(o) => !o && onClose()}
      title={`Tập sân ${view?.course_code ?? ''} — ${fmtDate(view?.start_at)}`}
      description={`${SHIFTS[view?.shift ?? ''] ?? view?.shift ?? ''} · ${view?.hours ?? 0}h · GV ${view?.instructor_name ?? ''} · đơn giá ${fmtMoney(view?.unit_price)}/giờ`}
      className="max-w-4xl"
    >
      <p className="mb-3 text-xs text-muted-foreground">
        3 chặng: HV phải trả → GV thu hộ (GV giữ) → GV nộp trung tâm. GV khai báo
        nộp = chờ kế toán xác nhận (chưa thực thu); chỉ khoản đã xác nhận mới tính
        thực thu.
      </p>
      <div className="ops-data-table">
        <div className="ops-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Học viên</th>
                <th className="text-right">Phải trả</th>
                <th className="text-right">GV đã thu</th>
                <th className="text-right">Đã nộp TT</th>
                <th className="text-right">Chờ XN</th>
                <th className="text-right">Nợ HV</th>
                <th className="text-right">GV còn giữ</th>
                {canWrite && <th className="text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {(view?.participants ?? []).map((p) => (
                <tr key={p.participant_id}>
                  <td>
                    {p.student_code} — {p.full_name}
                  </td>
                  <td className="text-right tabular-nums">{fmtMoney(p.expected)}</td>
                  <td className="text-right tabular-nums">{fmtMoney(p.collected)}</td>
                  <td className="text-right tabular-nums">{fmtMoney(p.remitted)}</td>
                  <td className="text-right tabular-nums">
                    <span className={(p.remitted_pending ?? 0) > 0 ? 'font-medium text-blue-700' : ''}>
                      {fmtMoney(p.remitted_pending)}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">
                    <span className={(p.student_debt ?? 0) > 0 ? 'font-medium text-amber-700' : ''}>
                      {fmtMoney(p.student_debt)}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">
                    <span className={(p.instructor_debt ?? 0) > 0 ? 'font-medium text-blue-700' : ''}>
                      {fmtMoney(p.instructor_debt)}
                    </span>
                  </td>
                  {canWrite && (
                    <td className="text-right">
                  <div className="flex justify-end gap-1">
                    {(p.student_debt ?? 0) > 0 && canCollect && (
                      <Button
                        variant="outline"
                       
                        onClick={() => setPayingPart({ p, mode: 'collect' })}
                      >
                        Thu hộ
                      </Button>
                    )}
                    {(p.instructor_debt ?? 0) > 0 && canRemit && (
                      <Button
                        variant="outline"
                       
                        onClick={() => setPayingPart({ p, mode: 'remit' })}
                      >
                        {isTeacher ? 'Khai báo nộp' : 'Ghi nhận nộp'}
                      </Button>
                    )}
                  </div>
                </td>
              )}
                </tr>
              ))}
              {!(view?.participants ?? []).length && (
                <tr>
                  <td colSpan={8} className="p-3 text-center text-muted-foreground">
                    Chưa có học viên.
                  </td>
                </tr>
              )}
            </tbody>
            {(view?.participants ?? []).length > 0 && (
              <tfoot>
                <tr className="border-t font-semibold">
                  <td>Tổng ({(view?.participants ?? []).length} HV)</td>
                  <td className="text-right tabular-nums">{fmtMoney(totals.expected)}</td>
                  <td className="text-right tabular-nums">{fmtMoney(totals.collected)}</td>
                  <td className="text-right tabular-nums">{fmtMoney(totals.remitted)}</td>
                  <td className="text-right tabular-nums">
                    <span className={totals.pending > 0 ? 'text-blue-700' : ''}>
                      {fmtMoney(totals.pending)}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">
                    <span className={totals.stuDebt > 0 ? 'text-amber-700' : ''}>
                      {fmtMoney(totals.stuDebt)}
                    </span>
                  </td>
                  <td className="text-right tabular-nums">
                    <span className={totals.insDebt > 0 ? 'text-blue-700' : ''}>
                      {fmtMoney(totals.insDebt)}
                    </span>
                  </td>
                  {canWrite && <td />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
      <PaymentFormDialog
        open={!!payingPart}
        onClose={() => setPayingPart(null)}
        title={
          payingPart?.mode === 'collect'
            ? `GV thu hộ — ${payingPart?.p.student_code} (nợ ${fmtMoney(payingPart?.p.student_debt)})`
            : `${isTeacher ? 'Khai báo nộp' : 'Ghi nhận nộp'} trung tâm — ${payingPart?.p.student_code} (GV giữ ${fmtMoney(payingPart?.p.instructor_debt)})`
        }
        hint={
          payingPart?.mode === 'collect'
            ? 'Tiền GV thu từ học viên — chưa phải thực thu của trung tâm.'
            : isTeacher
              ? 'Khai báo khoản tiền đã nộp về trung tâm — chờ Kế toán xác nhận thực thu.'
              : 'Ghi nhận trực tiếp — tính vào thực thu của trung tâm ngay.'
        }
        onSubmit={async (v) => {
          if (!payingPart?.p.participant_id) return;
          const mut = payingPart.mode === 'collect' ? collect : remit;
          await mut.mutateAsync({
            id: payingPart.p.participant_id,
            data: v,
          });
          toast.success(
            payingPart.mode === 'collect'
              ? 'Đã ghi thu hộ'
              : isTeacher
                ? 'Đã khai báo nộp — chờ kế toán xác nhận'
                : 'Đã ghi nộp trung tâm',
          );
          invalidate();
        }}
      />
    </FormDialog>
  );
}

export function YardBookingsPage() {
  const list = useServerList<{ course_id?: string; instructor_id?: string; from?: string; to?: string }>({
    perPage: 10,
  });
  const query = useListYardBookings(list.params);
  const summary = useYardFeeSummary();
  const perms = useAuthStore((s2) => s2.permissions);
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'course:read') } },
  );
  const instructors = useListInstructors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'instructor:read') } },
  );
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<YardBookingView | null>(null);
  const s = summary.data?.data;

  const columns: ServerColumn<YardBookingView>[] = [
    {
      id: 'date',
      header: 'Ngày / ca',
      cell: (r) => (
        <span>
          {fmtDate(r.start_at)}
          <span className="block text-xs text-muted-foreground">
            {SHIFTS[r.shift ?? ''] ?? r.shift} · {r.hours}h
          </span>
        </span>
      ),
    },
    { id: 'course', header: 'Khóa', cell: (r) => r.course_code ?? '—' },
    { id: 'instructor', header: 'Giáo viên', cell: (r) => r.instructor_name ?? '—' },
    { id: 'count', header: 'HV', cell: (r) => (r.participants ?? []).length },
    {
      id: 'expected',
      header: 'Phải thu',
      cell: (r) => fmtMoney((r.participants ?? []).reduce((n, p) => n + (p.expected ?? 0), 0)),
    },
    {
      id: 'remitted',
      header: 'Đã nộp TT',
      cell: (r) => fmtMoney((r.participants ?? []).reduce((n, p) => n + (p.remitted ?? 0), 0)),
    },
    {
      id: 'act',
      header: 'Thao tác',
      cell: (r) => (
        <Button variant="outline" size="sm" onClick={() => setDetail(r)}>
          <Eye size={14} /> Chi tiết
        </Button>
      ),
    },
  ];

  return (
    <div className={panel}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Giờ tập sân sát hạch</h2>
          <p className="text-xs text-muted-foreground">
            Tiền tập sân 3 chặng — chỉ khoản GV nộp trung tâm tính thực thu.
          </p>
        </div>
        <Can permission="finance:write">
          <Button onClick={() => setCreating(true)}>
            <Plus size={14} /> Đăng ký giờ tập
          </Button>
        </Can>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          ['Phải thu', s?.expected],
          ['GV đã thu hộ', s?.collected],
          ['Đã nộp TT (thực thu)', s?.remitted],
          ['Chờ XN nộp', (s?.remitted_declared ?? 0) - (s?.remitted ?? 0)],
          ['HV còn nợ', s?.student_debt],
          ['GV còn giữ', s?.instructor_debt],
        ].map(([label, v]) => (
          <div key={label as string} className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-semibold">{fmtMoney(v as number | undefined)}</p>
          </div>
        ))}
      </div>
      <ServerTable
        data={query.data?.data ?? []}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(r) => r.schedule_id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        toolbar={
          <>
            <Select
              value={list.filters.course_id ?? ''}
              onChange={(e) => list.setFilter('course_id', e.target.value || undefined)}
            >
              <option value="">Mọi khóa</option>
              {(courses.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.instructor_id ?? ''}
              onChange={(e) => list.setFilter('instructor_id', e.target.value || undefined)}
            >
              <option value="">Mọi giáo viên</option>
              {(instructors.data?.data ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.code} — {i.full_name}
                </option>
              ))}
            </Select>
          </>
        }
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      {creating && <YardCreateDialog onClose={() => setCreating(false)} />}
      {detail && <YardDetailDialog booking={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}