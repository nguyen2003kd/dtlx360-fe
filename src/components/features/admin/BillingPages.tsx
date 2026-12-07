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
  useGetSubmission,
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
import { useListEnrollments } from '@/api/endpoints/enrollments/enrollments';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListVehicles } from '@/api/endpoints/vehicles/vehicles';
import { useListStudents } from '@/api/endpoints/students/students';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import type {
  CreateInvoiceRequestKind,
  InvoiceView,
  SubmissionView,
  SubmissionDetails,
  SubmissionFeeItemInput,
  SubmissionPreview,
  VehicleInvoiceDetails,
  YardBookingView,
  YardParticipantView,
} from '@/api/models';
import { DetailRow, StatusBadge } from './common';
import { fmtDate, fmtDateTime, fmtMoney, PAYMENT_METHODS } from './format';
import { downloadCsv } from './download';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

const SUBMISSION_STATUS: Record<
  string,
  { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }
> = {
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
function submissionBadge(s?: string) {
  const meta = (s && SUBMISSION_STATUS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
}
const detailsOf = (v: { details?: Record<string, unknown> }) =>
  (v.details ?? {}) as SubmissionDetails & VehicleInvoiceDetails;

/** Form ghi nhận tiền — dùng chung cho phiếu nộp, thực chi hóa đơn,
 * thu hộ/nộp TT tập sân. reference = idempotency key. */
export function PaymentFormDialog({
  open,
  onClose,
  title,
  hint,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  onSubmit: (v: {
    amount: number;
    payment_method?: string;
    paid_by?: string;
    reference?: string;
    paid_at?: string;
    note?: string;
  }) => Promise<void>;
}) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [paidBy, setPaidBy] = useState('');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState('');
  const [note, setNote] = useState('');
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
      });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  };
  return (
    <FormDialog open={open} onOpenChange={(o) => !o && onClose()} title={title} description={hint}>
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
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Người nộp/chi">
          <Input value={paidBy} maxLength={150} onChange={(e) => setPaidBy(e.target.value)} />
        </Field>
        <Field label="Ngày thanh toán">
          <Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
        </Field>
        <Field label="Mã tham chiếu" hint="Chống ghi trùng — trùng trên cùng chứng từ → 409">
          <Input value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Ghi chú">
          <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} disabled={pending}>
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

function SubmissionCreateDialog({ onClose }: { onClose: () => void }) {
  const user = useAuthStore((s) => s.session?.user);
  const fixedInvestor = user?.role === 'INVESTOR' ? (user?.linkedEntityId ?? '') : '';
  const [form, setForm] = useState<SubmissionForm>({
    investor_id: fixedInvestor,
    course_id: '',
    enrollment_ids: new Set(),
    fee_items: [],
    note: '',
  });
  const [preview, setPreview] = useState<SubmissionPreview | null>(null);
  const investors = useListInvestors({ per_page: 100, is_active: true });
  const courses = useListCourses({ per_page: 100 });
  const fees = useFeeCatalog();
  const eligible = useListEligibleEnrollments(
    { investor_id: form.investor_id, course_id: form.course_id },
    { query: { enabled: !!form.investor_id && !!form.course_id } },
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
  const blocked = new Map(
    (preview?.blocked_enrollments ?? []).map((b) => [b.enrollment_id ?? '', b.reason ?? '']),
  );
  const validIds = (preview?.enrollment_ids ?? []).filter((id) => !blocked.has(id));

  const onPreview = async () => {
    try {
      const r = await previewMut.mutateAsync({ data: payload() });
      setPreview(r.data ?? null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  const onCreate = async () => {
    try {
      await create.mutateAsync({ data: payload() });
      toast.success('Đã tạo phiếu nộp hồ sơ');
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/submissions'] });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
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
    setPreview(null);
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Lập phiếu nộp hồ sơ"
      description="Chọn hồ sơ của nhà đầu tư trong khóa và các khoản thu theo biểu phí. Tổng tiền do hệ thống tính — preview trước khi xác nhận."
      className="max-w-4xl"
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nhà đầu tư" required>
          {fixedInvestor ? (
            <Input value={fixedInvestor} disabled />
          ) : (
            <Select
              value={form.investor_id}
              onChange={(e) => {
                setForm((f) => ({ ...f, investor_id: e.target.value, enrollment_ids: new Set() }));
                setPreview(null);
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
              setPreview(null);
            }}
          >
            <option value="">— Chọn khóa —</option>
            {(courses.data?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} · {c.license_class}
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
                <span className="text-xs text-muted-foreground">bước {e.workflow_step}</span>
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
              setPreview(null);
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
          <div key={i} className="mb-2 grid grid-cols-12 items-end gap-2">
            <Field label="Khoản phí" required className="col-span-5">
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
            <Field label="Số lượng" hint="0 = theo đầu hồ sơ" className="col-span-3">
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
            <Field label="Ghi chú" className="col-span-3">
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

              className="col-span-1"
              onClick={() => {
                setForm((f) => ({ ...f, fee_items: f.fee_items.filter((_, j) => j !== i) }));
                setPreview(null);
              }}
            >
              Xoá
            </Button>
          </div>
        ))}
        {!fees.length && form.fee_items.length > 0 && (
          <p className="text-xs text-amber-700">
            Biểu phí fees.schedule chưa cấu hình — khoản thu sẽ bị chặn (CONFIGURATION_REQUIRED).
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

      {preview && (
        <div className="mt-4 rounded-md border bg-slate-50 p-3 text-sm">
          <p className="font-medium">
            Tổng phải thu: {fmtMoney(preview.total_expected)} · {validIds.length} hồ sơ hợp lệ
            {preview.fee_configured === false && (
              <span className="text-amber-700"> · biểu phí chưa cấu hình</span>
            )}
          </p>
          {(preview.fee_items ?? []).length > 0 && (
            <table className="mt-2 w-full text-xs">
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

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button
          variant="outline"
          onClick={() => void onPreview()}
          disabled={pending || !form.investor_id || !form.course_id || !form.enrollment_ids.size}
        >
          {previewMut.isPending ? 'Đang tính...' : 'Xem trước tổng tiền'}
        </Button>
        <Button
          onClick={() => void onCreate()}
          disabled={
            pending ||
            !form.investor_id ||
            !form.course_id ||
            !form.enrollment_ids.size ||
            form.fee_items.some((f) => !f.fee_code) ||
            (preview !== null && !validIds.length)
          }
        >
          {create.isPending ? 'Đang tạo...' : 'Tạo phiếu'}
        </Button>
      </div>
    </FormDialog>
  );
}

function SubmissionDetailDialog({
  submission,
  onClose,
  onPay,
}: {
  submission: SubmissionView | null;
  onClose: () => void;
  onPay: (s: SubmissionView) => void;
}) {
  const id = submission?.id;
  const q = useGetSubmission(id ?? '', { query: { enabled: !!id } });
  const view = q.data?.data;
  const d = view?.details ? detailsOf(view as { details?: Record<string, unknown> }) : {};
  const canWrite = hasPermission(
    useAuthStore((s) => s.permissions),
    'finance:write',
  );
  const outstanding = view?.outstanding ?? 0;
  return (
    <FormDialog
      open={!!submission}
      onOpenChange={(o) => !o && onClose()}
      title={`Phiếu nộp ${view?.investor_code ?? ''} — ${view?.investor_name ?? ''}`}
      className="max-w-3xl"
    >
      {q.isPending && <p className="p-2 text-sm">Đang tải...</p>}
      {view && (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-x-4">
            <DetailRow label="Ngày lập">{fmtDateTime(view.created_at)}</DetailRow>
            <DetailRow label="Trạng thái">{submissionBadge(view.approval_status)}</DetailRow>
            <DetailRow label="Khóa học">{String(d.course_code ?? '—')}</DetailRow>
            <DetailRow label="Số hồ sơ">{(d.enrollment_ids ?? []).length}</DetailRow>
            <DetailRow label="Tổng phải thu">{fmtMoney(view.amount)}</DetailRow>
            <DetailRow label="Đã thu">{fmtMoney(view.paid_amount)}</DetailRow>
            <DetailRow label="Còn nợ">
              <span className={outstanding > 0 ? 'font-semibold text-amber-700' : ''}>
                {fmtMoney(outstanding)}
              </span>
            </DetailRow>
            {d.fee_per_student != null && !d.fee_items?.length && (
              <DetailRow label="Đơn giá/hồ sơ">{fmtMoney(d.fee_per_student)}</DetailRow>
            )}
          </div>
          {(d.fee_items ?? []).length > 0 && (
            <div>
              <p className="mb-1 font-medium">Khoản thu (snapshot biểu phí)</p>
              <table className="w-full text-xs">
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
          )}
          <div>
            <p className="mb-1 font-medium">Lịch sử thanh toán</p>
            {(d.payments ?? []).length ? (
              <table className="w-full text-xs">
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
            ) : (
              <p className="text-xs text-muted-foreground">Chưa ghi nhận khoản thanh toán nào.</p>
            )}
          </div>
          {canWrite && view.approval_status !== 'CANCELLED' && outstanding > 0 && (
            <div className="flex justify-end">
              <Button onClick={() => view && onPay(view as SubmissionView)}>
                Ghi nhận thanh toán
              </Button>
            </div>
          )}
        </div>
      )}
    </FormDialog>
  );
}

export function SubmissionsPage() {
  const list = useServerList<{ status?: string; investor_id?: string; from?: string; to?: string }>(
    {
      perPage: 10,
      sort: 'created_at',
      order: 'desc',
    },
  );
  const query = useListSubmissions(list.params);
  const investors = useListInvestors({ per_page: 100 });
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<SubmissionView | null>(null);
  const [paying, setPaying] = useState<SubmissionView | null>(null);
  const [cancelling, setCancelling] = useState<SubmissionView | null>(null);
  const pay = usePaySubmission();
  const cancel = useCancelSubmission();
  const canWrite = hasPermission(
    useAuthStore((s) => s.permissions),
    'finance:write',
  );
  const canExport = hasPermission(
    useAuthStore((s) => s.permissions),
    'data:export',
  );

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
      header: 'Còn nợ',
      cell: (r) => (
        <span className={(r.outstanding ?? 0) > 0 ? 'font-medium text-amber-700' : ''}>
          {fmtMoney(r.outstanding)}
        </span>
      ),
    },
    { id: 'status', header: 'Trạng thái', cell: (r) => submissionBadge(r.approval_status) },
    {
      id: 'act',
      header: '',
      cell: (r) => (
        <div className="flex gap-1">
          <Button variant="outline" onClick={() => setDetail(r)}>
            <Eye size={14} /> Chi tiết
          </Button>
          {canWrite && r.approval_status !== 'CANCELLED' && (r.outstanding ?? 0) > 0 && (
            <Button variant="outline" onClick={() => setPaying(r)}>
              Ghi thu
            </Button>
          )}
          {canWrite && r.approval_status !== 'CANCELLED' && (
            <Button variant="outline" onClick={() => setCancelling(r)}>
              Huỷ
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
        />
      )}
      <PaymentFormDialog
        open={!!paying}
        onClose={() => setPaying(null)}
        title={`Ghi nhận thanh toán — còn nợ ${fmtMoney(paying?.outstanding)}`}
        hint="Ghi nhiều lần tới hết số phải thu; vượt số nợ → 409."
        onSubmit={async (v) => {
          if (!paying?.id) return;
          await pay.mutateAsync({
            id: paying.id,
            data: { ...v, payment_method: v.payment_method as 'CASH' },
          });
          toast.success('Đã ghi nhận thanh toán');
          void queryClient.invalidateQueries({ queryKey: getListSubmissionsQueryKey() });
        }}
      />
      <ConfirmDialog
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

function InvoiceCreateDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({
    vehicle_id: '',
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
  const vehicles = useListVehicles({ per_page: 100 });
  const investors = useListInvestors({ per_page: 100 });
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
          liters: form.kind === 'FUEL' && form.liters !== '' ? Number(form.liters) : undefined,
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
      title="Ghi nhận hóa đơn phương tiện"
      description="Trùng (nhà cung cấp, số HĐ) → 409; vượt hạn mức → chờ duyệt. Đã duyệt KHÔNG đồng nghĩa đã trả — thực chi ghi riêng."
      className="max-w-3xl"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Xe" required>
          <Select value={form.vehicle_id} onChange={(e) => set('vehicle_id', e.target.value)}>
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
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} disabled={create.isPending}>
          {create.isPending ? 'Đang lưu...' : 'Ghi nhận'}
        </Button>
      </div>
    </FormDialog>
  );
}

function InvoiceDetailDialog({
  invoice,
  onClose,
}: {
  invoice: InvoiceView | null;
  onClose: () => void;
}) {
  const d = invoice ? detailsOf(invoice) : {};
  const payments = (d.payments ?? []) as {
    amount?: number;
    paid_at?: string;
    payment_method?: string;
    reference?: string;
    paid_by?: string;
    note?: string;
  }[];
  const fileKey = d.file_key ? String(d.file_key) : '';
  const fileUrl = useInvoiceFileUrl(invoice?.id ?? '', {
    query: { enabled: !!invoice?.id && !!fileKey },
  });
  const upload = useUploadInvoiceFile();
  const fileRef = useRef<HTMLInputElement>(null);
  const canWrite = hasPermission(
    useAuthStore((s) => s.permissions),
    'finance:write',
  );
  return (
    <FormDialog
      open={!!invoice}
      onOpenChange={(o) => !o && onClose()}
      title={`Hóa đơn ${d.invoice_no ?? ''} — ${invoice?.plate_number ?? ''}`}
      className="max-w-3xl"
    >
      {invoice && (
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-x-4">
            <DetailRow label="Loại">{INVOICE_KINDS[String(d.kind ?? '')] ?? '—'}</DetailRow>
            <DetailRow label="Trạng thái duyệt">{approvalBadge(invoice.approval_status)}</DetailRow>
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
              <span
                className={(invoice.outstanding ?? 0) > 0 ? 'font-semibold text-amber-700' : ''}
              >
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
                <span className="text-amber-700">Thiếu ảnh/file hóa đơn</span>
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
                  try {
                    await upload.mutateAsync({ id: invoice.id, data: { file: f } });
                    toast.success('Đã tải chứng từ');
                    void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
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
          <div>
            <p className="mb-1 font-medium">Lịch sử thực chi</p>
            {payments.length ? (
              <table className="w-full text-xs">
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
  const list = useServerList<{
    kind?: string;
    status?: string;
    vehicle_id?: string;
    from?: string;
    to?: string;
  }>({
    perPage: 10,
    sort: 'created_at',
    order: 'desc',
  });
  const query = useListInvoices(list.params);
  const vehicles = useListVehicles({ per_page: 100 });
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<InvoiceView | null>(null);
  const [paying, setPaying] = useState<InvoiceView | null>(null);
  const [rejecting, setRejecting] = useState<InvoiceView | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const approve = useApproveInvoice();
  const reject = useRejectInvoice();
  const pay = usePayInvoice();
  const perms = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(perms, 'finance:write');
  const canApprove = hasPermission(perms, 'finance:approve');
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
            <span className="block text-xs text-muted-foreground">{String(d.supplier ?? '')}</span>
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
    { id: 'amount', header: 'Số tiền', sortKey: 'amount', cell: (r) => fmtMoney(r.amount) },
    { id: 'paid', header: 'Đã chi', cell: (r) => fmtMoney(r.paid_amount) },
    {
      id: 'left',
      header: 'Còn phải chi',
      cell: (r) => (
        <span className={(r.outstanding ?? 0) > 0 ? 'font-medium text-amber-700' : ''}>
          {fmtMoney(r.outstanding)}
        </span>
      ),
    },
    { id: 'status', header: 'Duyệt', cell: (r) => approvalBadge(r.approval_status) },
    {
      id: 'act',
      header: '',
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          <Button variant="outline" onClick={() => setDetail(r)}>
            <Eye size={14} /> Chi tiết
          </Button>
          {canApprove && r.approval_status === 'PENDING' && (
            <>
              <Button
                variant="outline"

                disabled={approve.isPending}
                onClick={async () => {
                  if (!r.id) return;
                  try {
                    await approve.mutateAsync({ id: r.id });
                    toast.success('Đã duyệt hóa đơn');
                    void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              >
                Duyệt
              </Button>
              <Button variant="outline" onClick={() => setRejecting(r)}>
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
            data: { ...v, payment_method: v.payment_method as 'CASH' },
          });
          toast.success('Đã ghi thực chi');
          void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
        }}
      />
      <FormDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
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
          <Button variant="outline" onClick={() => setRejecting(null)}>
            Đóng
          </Button>
          <Button
            disabled={reject.isPending}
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

function YardCreateDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({
    course_id: '',
    instructor_id: '',
    vehicle_id: '',
    date: '',
    shift: 'SANG',
    hours: '1',
    enrollment_ids: new Set<string>(),
    note: '',
  });
  const courses = useListCourses({ per_page: 100 });
  const instructors = useListInstructors({ per_page: 100 });
  const vehicles = useListVehicles({ per_page: 100 });
  const enrollments = useListEnrollments(
    { per_page: 200, ...(form.course_id ? { course_id: form.course_id } : {}) },
    { query: { enabled: !!form.course_id } },
  );
  const students = useListStudents({ per_page: 500 });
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
          <Select value={form.instructor_id} onChange={(e) => set('instructor_id', e.target.value)}>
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
      </div>
      {form.course_id && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium">Học viên tham gia</p>
          <div className="max-h-44 overflow-y-auto rounded-md border p-2">
            {(enrollments.data?.data ?? []).map((e) => (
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
                <span className="text-xs text-muted-foreground">bước {e.workflow_step}</span>
              </label>
            ))}
            {enrollments.isSuccess && !(enrollments.data?.data ?? []).length && (
              <p className="p-2 text-sm text-muted-foreground">Khóa chưa có học viên ghi danh.</p>
            )}
          </div>
        </div>
      )}
      <Field label="Ghi chú" className="mt-3">
        <Input value={form.note} maxLength={300} onChange={(e) => set('note', e.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} disabled={create.isPending}>
          {create.isPending ? 'Đang đăng ký...' : 'Đăng ký'}
        </Button>
      </div>
    </FormDialog>
  );
}

function YardDetailDialog({
  booking,
  onClose,
}: {
  booking: YardBookingView | null;
  onClose: () => void;
}) {
  const q = useGetYardBooking(booking?.schedule_id ?? '', {
    query: { enabled: !!booking?.schedule_id },
  });
  const view = q.data?.data ?? booking;
  const collect = useCollectYardFee();
  const remit = useRemitYardFee();
  const [payingPart, setPayingPart] = useState<{
    p: YardParticipantView;
    mode: 'collect' | 'remit';
  } | null>(null);
  const canWrite = hasPermission(
    useAuthStore((s) => s.permissions),
    'finance:write',
  );
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: getListYardBookingsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/practice-yard/summary'] });
    if (booking?.schedule_id)
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/finance/practice-yard/${booking.schedule_id}`],
      });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/transactions'] });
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
        3 chặng: HV phải trả → GV thu hộ (GV giữ) → GV nộp trung tâm (thực thu).
      </p>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left">
            <th className="p-2">Học viên</th>
            <th className="p-2 text-right">Phải trả</th>
            <th className="p-2 text-right">GV đã thu</th>
            <th className="p-2 text-right">Đã nộp TT</th>
            <th className="p-2 text-right">Nợ HV</th>
            <th className="p-2 text-right">GV còn giữ</th>
            {canWrite && <th className="p-2" />}
          </tr>
        </thead>
        <tbody>
          {(view?.participants ?? []).map((p) => (
            <tr key={p.participant_id} className="border-b last:border-none">
              <td className="p-2">
                {p.student_code} — {p.full_name}
              </td>
              <td className="p-2 text-right">{fmtMoney(p.expected)}</td>
              <td className="p-2 text-right">{fmtMoney(p.collected)}</td>
              <td className="p-2 text-right">{fmtMoney(p.remitted)}</td>
              <td className="p-2 text-right">
                <span className={(p.student_debt ?? 0) > 0 ? 'font-medium text-amber-700' : ''}>
                  {fmtMoney(p.student_debt)}
                </span>
              </td>
              <td className="p-2 text-right">
                <span className={(p.instructor_debt ?? 0) > 0 ? 'font-medium text-blue-700' : ''}>
                  {fmtMoney(p.instructor_debt)}
                </span>
              </td>
              {canWrite && (
                <td className="p-2">
                  <div className="flex gap-1">
                    {(p.student_debt ?? 0) > 0 && (
                      <Button
                        variant="outline"

                        onClick={() => setPayingPart({ p, mode: 'collect' })}
                      >
                        Thu hộ
                      </Button>
                    )}
                    {(p.instructor_debt ?? 0) > 0 && (
                      <Button
                        variant="outline"

                        onClick={() => setPayingPart({ p, mode: 'remit' })}
                      >
                        Nộp TT
                      </Button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
          {!(view?.participants ?? []).length && (
            <tr>
              <td colSpan={7} className="p-3 text-center text-muted-foreground">
                Chưa có học viên.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <PaymentFormDialog
        open={!!payingPart}
        onClose={() => setPayingPart(null)}
        title={
          payingPart?.mode === 'collect'
            ? `GV thu hộ — ${payingPart?.p.student_code} (nợ ${fmtMoney(payingPart?.p.student_debt)})`
            : `Nộp trung tâm — ${payingPart?.p.student_code} (GV giữ ${fmtMoney(payingPart?.p.instructor_debt)})`
        }
        hint={
          payingPart?.mode === 'collect'
            ? 'Tiền GV thu từ học viên — chưa phải thực thu của trung tâm.'
            : 'Ghi PRACTICE_FEE — chỉ khoản nộp TT mới tính thực thu.'
        }
        onSubmit={async (v) => {
          if (!payingPart?.p.participant_id) return;
          const mut = payingPart.mode === 'collect' ? collect : remit;
          await mut.mutateAsync({
            id: payingPart.p.participant_id,
            data: { ...v, payment_method: v.payment_method as 'CASH' },
          });
          toast.success(payingPart.mode === 'collect' ? 'Đã ghi thu hộ' : 'Đã ghi nộp trung tâm');
          invalidate();
        }}
      />
    </FormDialog>
  );
}

export function YardBookingsPage() {
  const list = useServerList<{
    course_id?: string;
    instructor_id?: string;
    from?: string;
    to?: string;
  }>({
    perPage: 10,
  });
  const query = useListYardBookings(list.params);
  const summary = useYardFeeSummary();
  const courses = useListCourses({ per_page: 100 });
  const instructors = useListInstructors({ per_page: 100 });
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
      header: '',
      cell: (r) => (
        <Button variant="outline" onClick={() => setDetail(r)}>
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
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ['Phải thu', s?.expected],
          ['GV đã thu hộ', s?.collected],
          ['Đã nộp TT (thực thu)', s?.remitted],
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
