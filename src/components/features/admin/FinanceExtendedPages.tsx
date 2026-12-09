import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Printer, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { useServerList } from '@/hooks/use-server-list';
import { hasPermission } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { queryClient } from '@/lib/query-client';
import { getErrorMessage } from '@/utils/error';
import { printPages, printTableHtml } from '@/lib/print';
import { StatusBadge } from './common';
import { fmtDateTime, fmtMoney, PAYMENT_METHODS } from './format';
import { PaymentFormDialog } from './BillingPages';
import {
  useApproveVoucher,
  useCreateVoucher,
  useGeneratePayroll,
  useGetBudgetReport,
  useGetPayrollRoster,
  useListPayrollMonths,
  useListVouchers,
  usePayPayrollMonth,
  usePayVoucher,
  usePeriodFinanceReport,
  useRejectVoucher,
  useSaveBudget,
  useSavePayrollRoster,
} from '@/api/endpoints/finance/finance';
import type { StaffEmployee, VoucherView, CreateVoucherRequestPaymentMethod, ListVouchersDirection } from '@/api/models';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

export const VOUCHER_CATEGORIES: Record<string, { label: string; dir: 'IN' | 'OUT' }> = {
  UTILITIES: { label: 'Điện, nước, mặt bằng', dir: 'OUT' },
  FACILITY_MAINT: { label: 'Bảo trì sân bãi, Cabin, thiết bị', dir: 'OUT' },
  SOFTWARE_DAT: { label: 'Phần mềm, thiết bị DAT', dir: 'OUT' },
  OFFICE_ADMIN: { label: 'Văn phòng, hành chính', dir: 'OUT' },
  OTHER_EXPENSE: { label: 'Chi vận hành khác', dir: 'OUT' },
  SENSOR_YARD: { label: 'Tập xe sân cảm biến', dir: 'IN' },
  OTHER_INCOME: { label: 'Thu hoạt động khác', dir: 'IN' },
};

const VOUCHER_STATUS: Record<string, { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
  PENDING: { label: 'Chờ duyệt', tone: 'warn' },
  APPROVED: { label: 'Đã duyệt', tone: 'good' },
  PAID: { label: 'Đã thu/chi', tone: 'good' },
  REJECTED: { label: 'Từ chối', tone: 'bad' },
  CANCELLED: { label: 'Đã huỷ', tone: 'muted' },
};

// ==================== 1. Thu – Chi vận hành chung (/admin/vouchers) ====================

export function VouchersPage() {
  const perms = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(perms, 'finance:write');
  const canApproveDir = hasPermission(perms, 'finance:approve');
  const canApproveOwner = hasPermission(perms, 'owner:approve_large');

  const list = useServerList<{
    direction?: ListVouchersDirection;
    category?: string;
    status?: string;
    from?: string;
    to?: string;
  }>({ perPage: 10, sort: 'created_at', order: 'desc' });

  const q = useListVouchers(list.params);
  const create = useCreateVoucher();
  const approve = useApproveVoucher();
  const reject = useRejectVoucher();
  const pay = usePayVoucher();

  const [openNew, setOpenNew] = useState(false);
  const [paying, setPaying] = useState<VoucherView | null>(null);
  const [rejecting, setRejecting] = useState<VoucherView | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [dir, setDir] = useState<'OUT' | 'IN'>('OUT');
  const [cat, setCat] = useState('UTILITIES');
  const [vNo, setVNo] = useState('');
  const [vDate, setVDate] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<CreateVoucherRequestPaymentMethod>('TRANSFER');
  const [paidBy, setPaidBy] = useState('');
  const [desc, setDesc] = useState('');
  const [payNow, setPayNow] = useState(false);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/vouchers'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/budgets'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/period-report'] });
  };

  const canActApprove = (r: VoucherView) => {
    if (r.direction !== 'OUT' || r.approval_status !== 'PENDING') return false;
    if (r.required_tier === 'OWNER') return canApproveOwner;
    return canApproveDir || canApproveOwner;
  };

  const columns: ServerColumn<VoucherView>[] = [
    {
      id: 'date',
      header: 'Thời gian',
      sortKey: 'created_at',
      cell: (r) => <span className="whitespace-nowrap">{r.voucher_date || fmtDateTime(r.created_at)}</span>,
    },
    {
      id: 'dir',
      header: 'Loại phiếu',
      cell: (r) =>
        r.direction === 'IN' ? (
          <StatusBadge label="Phiếu thu" tone="good" />
        ) : (
          <StatusBadge label="Phiếu chi" tone="warn" />
        ),
    },
    {
      id: 'cat',
      header: 'Danh mục',
      cell: (r) => VOUCHER_CATEGORIES[r.category]?.label ?? r.category,
    },
    {
      id: 'desc',
      header: 'Số CT / Nội dung',
      cell: (r) => (
        <div>
          {r.voucher_no && <p className="text-xs font-semibold">{r.voucher_no}</p>}
          <p className="text-sm">{r.description || '—'}</p>
          {r.counterparty && <p className="text-xs text-muted-foreground">{r.counterparty}</p>}
        </div>
      ),
    },
    {
      id: 'amt',
      header: 'Số tiền',
      sortKey: 'amount',
      cell: (r) => <span className="whitespace-nowrap font-semibold">{fmtMoney(r.amount)}</span>,
    },
    {
      id: 'paid',
      header: 'Thực thu/chi',
      cell: (r) => <span className="whitespace-nowrap">{fmtMoney(r.paid_amount)}</span>,
    },
    {
      id: 'status',
      header: 'Trạng thái',
      cell: (r) => {
        const isFullyDisbursed =
          r.direction === 'OUT' &&
          r.approval_status === 'APPROVED' &&
          r.amount > 0 &&
          r.paid_amount >= r.amount;
        const isPartialDisbursed =
          r.direction === 'OUT' &&
          r.approval_status === 'APPROVED' &&
          r.paid_amount > 0 &&
          r.paid_amount < r.amount;
        const st = isFullyDisbursed
          ? { label: 'Đã thực chi', tone: 'good' as const }
          : isPartialDisbursed
            ? { label: 'Chi một phần', tone: 'warn' as const }
            : VOUCHER_STATUS[r.approval_status ?? ''] ?? {
                label: r.approval_status ?? '—',
                tone: 'muted' as const,
              };
        return (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge label={st.label} tone={st.tone} />
            {r.approval_status === 'PENDING' && r.required_tier && (
              <StatusBadge
                label={r.required_tier === 'OWNER' ? 'Cần CSH duyệt' : 'Chờ GĐ duyệt'}
                tone={r.required_tier === 'OWNER' ? 'bad' : 'warn'}
              />
            )}
          </div>
        );
      },
    },
    {
      id: 'act',
      header: 'Thao tác',
      cell: (r) => (
        <div className="flex flex-wrap gap-1.5">
          {canActApprove(r) && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={approve.isPending}
                onClick={() =>
                  approve.mutate({ id: r.id }, {
                    onSuccess: () => {
                      toast.success('Đã phê duyệt phiếu chi');
                      invalidate();
                    },
                    onError: (e) => toast.error(getErrorMessage(e)),
                  })
                }
              >
                <Check size={14} /> Duyệt
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setRejecting(r);
                  setRejectReason('');
                }}
              >
                <X size={14} /> Từ chối
              </Button>
            </>
          )}
          {canWrite &&
            r.direction === 'OUT' &&
            r.approval_status === 'APPROVED' &&
            r.outstanding > 0 && (
              <Button variant="outline" size="sm" onClick={() => setPaying(r)}>
                Thực chi
              </Button>
            )}
        </div>
      ),
    },
  ];

  const onCreate = async () => {
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error('Nhập số tiền hợp lệ (> 0)');
      return;
    }
    if (!desc.trim()) {
      toast.error('Nhập nội dung chứng từ');
      return;
    }
    try {
      await create.mutateAsync({ data: {
        direction: dir,
        category: cat,
        voucher_no: vNo.trim() || undefined,
        voucher_date: vDate || undefined,
        counterparty: counterparty.trim() || undefined,
        amount: n,
        payment_method: method,
        paid_by: paidBy.trim() || undefined,
        description: desc.trim(),
        pay_immediately: payNow,
      } });
      toast.success(dir === 'IN' ? 'Đã ghi nhận phiếu thu' : 'Đã tạo phiếu chi vận hành');
      setOpenNew(false);
      setAmount('');
      setDesc('');
      setVNo('');
      setCounterparty('');
      invalidate();
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Thu – chi vận hành</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý các khoản chi phí vận hành trung tâm (điện nước, mặt bằng, bảo trì sân/Cabin,
            phần mềm) và khoản thu hoạt động khác theo quy trình phê duyệt hạn mức.
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              setDir('OUT');
              setCat('UTILITIES');
              setOpenNew(true);
            }}
          >
            <Plus size={16} /> Lập phiếu thu / chi
          </Button>
        )}
      </header>

      <ServerTable
        data={q.data?.data}
        meta={q.data?.meta}
        columns={columns}
        rowKey={(r) => r.id}
        isPending={q.isPending}
        isError={q.isError}
        error={q.error}
        onRetry={() => void q.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm số chứng từ, nội dung, đối tác..."
        toolbar={
          <>
            <Select
              value={list.filters.direction ?? ''}
              onChange={(e) => list.setFilter('direction', (e.target.value || undefined) as ListVouchersDirection | undefined)}
            >
              <option value="">Thu + Chi</option>
              <option value="OUT">Phiếu chi vận hành</option>
              <option value="IN">Phiếu thu khác</option>
            </Select>
            <Select
              value={list.filters.category ?? ''}
              onChange={(e) => list.setFilter('category', e.target.value || undefined)}
            >
              <option value="">Mọi danh mục</option>
              {Object.entries(VOUCHER_CATEGORIES).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
            >
              <option value="">Mọi trạng thái</option>
              <option value="PENDING">Chờ duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="PAID">Đã thu</option>
              <option value="REJECTED">Từ chối</option>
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

      <FormDialog
        open={openNew}
        onOpenChange={setOpenNew}
        title="Lập phiếu thu / chi vận hành"
        description="Khoản chi vượt hạn mức tự duyệt sẽ chuyển sang trạng thái Chờ duyệt theo phân cấp Giám đốc / Chủ sở hữu."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Loại phiếu" required>
            <Select
              value={dir}
              onChange={(e) => {
                const next = e.target.value as 'IN' | 'OUT';
                setDir(next);
                setCat(next === 'IN' ? 'SENSOR_YARD' : 'UTILITIES');
              }}
            >
              <option value="OUT">Phiếu chi vận hành</option>
              <option value="IN">Phiếu thu hoạt động khác</option>
            </Select>
          </Field>
          <Field label="Danh mục" required>
            <Select value={cat} onChange={(e) => setCat(e.target.value)}>
              {Object.entries(VOUCHER_CATEGORIES)
                .filter(([, m]) => m.dir === dir)
                .map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Số chứng từ / hóa đơn">
            <Input value={vNo} onChange={(e) => setVNo(e.target.value)} placeholder="VD: PC-2026-01" />
          </Field>
          <Field label="Ngày chứng từ">
            <Input type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} />
          </Field>
          <Field label="Số tiền (VNĐ)" required>
            <Input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="VD: 5000000"
            />
          </Field>
          <Field label="Phương thức">
            <Select value={method} onChange={(e) => setMethod(e.target.value as CreateVoucherRequestPaymentMethod)}>
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Đơn vị nhận / nộp">
            <Input
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder="VD: Điện lực / Nhà cung cấp"
            />
          </Field>
          <Field label="Người thực hiện">
            <Input value={paidBy} onChange={(e) => setPaidBy(e.target.value)} />
          </Field>
          <Field label="Nội dung chi tiết" required className="sm:col-span-2">
            <Input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Mô tả rõ nội dung thu/chi..."
            />
          </Field>
          {dir === 'OUT' && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={payNow}
                onChange={(e) => setPayNow(e.target.checked)}
              />
              Ghi nhận đã thực chi ngay nếu nằm trong hạn mức tự duyệt
            </label>
          )}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpenNew(false)}>
            Huỷ
          </Button>
          <Button onClick={() => void onCreate()} disabled={create.isPending}>
            {create.isPending ? 'Đang lưu...' : 'Lưu chứng từ'}
          </Button>
        </div>
      </FormDialog>

      <PaymentFormDialog
        open={!!paying}
        onClose={() => setPaying(null)}
        title={`Ghi nhận thực chi — ${paying?.voucher_no || paying?.description || ''}`}
        hint={paying ? `Còn phải chi: ${fmtMoney(paying.outstanding)}` : undefined}
        onSubmit={async (v) => {
          if (!paying) return;
          await pay.mutateAsync({ id: paying.id, data: v });
          toast.success('Đã ghi nhận thực chi');
          invalidate();
        }}
      />

      <FormDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title="Từ chối phê duyệt phiếu chi"
      >
        <Field label="Lý do từ chối">
          <Input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Nhập lý do không duyệt..."
          />
        </Field>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRejecting(null)}>
            Đóng
          </Button>
          <Button
            onClick={() => {
              if (!rejecting) return;
              reject.mutate(
                { id: rejecting.id, data: { reason: rejectReason } },
                {
                  onSuccess: () => {
                    toast.success('Đã từ chối phiếu chi');
                    setRejecting(null);
                    invalidate();
                  },
                  onError: (e) => toast.error(getErrorMessage(e)),
                },
              );
            }}
          >
            Xác nhận từ chối
          </Button>
        </div>
      </FormDialog>
    </section>
  );
}

// ==================== 2. Lương & Bảo hiểm (/admin/payroll) ====================

export function PayrollPage() {
  const perms = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(perms, 'finance:write');
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const rosterQ = useGetPayrollRoster();
  const monthsQ = useListPayrollMonths();
  const saveRoster = useSavePayrollRoster();
  const genMut = useGeneratePayroll();
  const payMut = usePayPayrollMonth();

  const [month, setMonth] = useState(defaultMonth);
  const [payrollTab, setPayrollTab] = useState<'months' | 'employees'>('months');
  const [empModal, setEmpModal] = useState<StaffEmployee | 'new' | null>(null);
  const [rateOpen, setRateOpen] = useState(false);
  const [empRate, setEmpRate] = useState('21.5');
  const [workerRate, setWorkerRate] = useState('10.5');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [pos, setPos] = useState('');
  const [dept, setDept] = useState('');
  const [sal, setSal] = useState('');
  const [insSal, setInsSal] = useState('');
  const [hasIns, setHasIns] = useState(true);
  const [active, setActive] = useState(true);

  const roster = rosterQ.data?.data;
  const employees = roster?.employees ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/payroll/staff'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/payroll/months'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/budgets'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/period-report'] });
  };

  const openEditEmp = (e: StaffEmployee | 'new') => {
    if (e === 'new') {
      setCode(`NV-${String(employees.length + 1).padStart(2, '0')}`);
      setName('');
      setPos('Chuyên viên');
      setDept('Văn phòng');
      setSal('10000000');
      setInsSal('6000000');
      setHasIns(true);
      setActive(true);
    } else {
      setCode(e.code);
      setName(e.full_name);
      setPos(e.position);
      setDept(e.department ?? '');
      setSal(String(e.monthly_salary));
      setInsSal(String(e.insurance_salary));
      setHasIns(e.has_insurance);
      setActive(e.is_active);
    }
    setEmpModal(e);
  };

  const saveEmployee = async () => {
    if (!roster || !code.trim() || !name.trim() || !pos.trim()) {
      toast.error('Nhập đủ mã, họ tên và chức vụ');
      return;
    }
    const nextItem: StaffEmployee = {
      id: empModal && empModal !== 'new' ? empModal.id : crypto.randomUUID(),
      code: code.trim().toUpperCase(),
      full_name: name.trim(),
      position: pos.trim(),
      department: dept.trim() || undefined,
      monthly_salary: Math.max(0, Math.round(Number(sal) || 0)),
      insurance_salary: Math.max(0, Math.round(Number(insSal) || 0)),
      has_insurance: hasIns,
      is_active: active,
    };
    const nextList =
      empModal === 'new'
        ? [...employees, nextItem]
        : employees.map((x) => (x.id === nextItem.id ? nextItem : x));
    try {
      await saveRoster.mutateAsync({ data: {
        employer_insurance_rate: roster.employer_insurance_rate,
        employee_insurance_rate: roster.employee_insurance_rate,
        employees: nextList,
      } });
      toast.success('Đã cập nhật danh sách nhân sự');
      setEmpModal(null);
      invalidate();
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  const removeEmployee = async (target: StaffEmployee) => {
    if (!roster) return;
    try {
      await saveRoster.mutateAsync({ data: {
        employer_insurance_rate: roster.employer_insurance_rate,
        employee_insurance_rate: roster.employee_insurance_rate,
        employees: employees.filter((x) => x.id !== target.id),
      } });
      toast.success(`Đã xoá ${target.full_name}`);
      invalidate();
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  if (rosterQ.isPending) return <Loading label="Đang tải dữ liệu lương & bảo hiểm..." />;

  return (
    <section className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Lương & bảo hiểm nhân viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý quỹ lương nhân sự cơ hữu trung tâm, tính mức trích đóng bảo hiểm theo tháng và
            ghi nhận trực tiếp vào sổ thu chi (giáo viên thuộc nhóm NĐT không tính tại đây).
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setEmpRate(((roster?.employer_insurance_rate ?? 0.215) * 100).toFixed(1));
                setWorkerRate(((roster?.employee_insurance_rate ?? 0.105) * 100).toFixed(1));
                setRateOpen(true);
              }}
            >
              Tỷ lệ bảo hiểm ({((roster?.employer_insurance_rate ?? 0.215) * 100).toFixed(1)}%)
            </Button>
            <Button onClick={() => openEditEmp('new')}>
              <Plus size={16} /> Thêm nhân viên
            </Button>
          </div>
        )}
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Nhân viên đang làm việc</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{roster?.active_count ?? 0}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {roster?.insured_count ?? 0} tham gia bảo hiểm
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Quỹ lương tháng dự kiến</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmtMoney(roster?.total_monthly_salary)}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Bảo hiểm TT đóng / tháng</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmtMoney(roster?.total_employer_insurance)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tỷ lệ TT đóng: {((roster?.employer_insurance_rate ?? 0.215) * 100).toFixed(1)}%
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Tổng chi nhân sự / tháng</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">
            {fmtMoney((roster?.total_monthly_salary ?? 0) + (roster?.total_employer_insurance ?? 0))}
          </p>
        </div>
      </div>

      <Tabs
        label="Quản lý lương & nhân sự"
        value={payrollTab}
        onChange={setPayrollTab}
        items={[
          {
            value: 'months',
            label: `Kỳ lương & bảo hiểm tháng (${(monthsQ.data?.data ?? []).length})`,
          },
          { value: 'employees', label: `Danh sách nhân viên (${employees.length})` },
        ]}
      />

      {payrollTab === 'months' && (
        <div className={panel}>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Kỳ lương & bảo hiểm theo tháng</h2>
              <p className="text-xs text-muted-foreground">
                Tổng hợp cùng tháng sẽ cập nhật khoản nháp hiện có (không tạo trùng); sau khi Thực
                chi kỳ lương sẽ được khóa sổ.
              </p>
            </div>
            {canWrite && (
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Tháng tính lương">
                  <Input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="w-44"
                  />
                </Field>
                <Button
                  disabled={genMut.isPending || !month}
                  onClick={() =>
                    genMut.mutate(
                      { data: { month } },
                      {
                        onSuccess: () => {
                          toast.success(`Đã tổng hợp lương & bảo hiểm tháng ${month}`);
                          invalidate();
                        },
                        onError: (e) => toast.error(getErrorMessage(e)),
                      },
                    )
                  }
                >
                  {genMut.isPending ? 'Đang tính...' : 'Tổng hợp & ghi sổ tháng'}
                </Button>
              </div>
            )}
          </div>

          {(monthsQ.data?.data ?? []).length === 0 ? (
            <EmptyState title="Chưa có kỳ lương nào được tổng hợp" />
          ) : (
            <div className="ops-data-table">
              <div className="ops-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Kỳ tháng</th>
                      <th>Số NV</th>
                      <th>Quỹ lương</th>
                      <th>Bảo hiểm TT đóng</th>
                      <th>Tổng chi</th>
                      <th>Trạng thái</th>
                      <th className="text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(monthsQ.data?.data ?? []).map((m) => (
                      <tr key={m.month}>
                        <td className="font-semibold">{m.month}</td>
                        <td>{m.employee_count}</td>
                        <td className="whitespace-nowrap">{fmtMoney(m.salary_amount)}</td>
                        <td className="whitespace-nowrap">{fmtMoney(m.insurance_amount)}</td>
                        <td className="whitespace-nowrap font-semibold">{fmtMoney(m.total_amount)}</td>
                        <td>
                          <StatusBadge
                            label={m.locked ? 'Đã thực chi (Khóa sổ)' : 'Đã tổng hợp — chờ chi'}
                            tone={m.locked ? 'good' : 'warn'}
                          />
                        </td>
                        <td className="text-right">
                          {canWrite && !m.locked && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={payMut.isPending}
                              onClick={() =>
                                payMut.mutate(
                                  { month: m.month, data: { payment_method: 'TRANSFER' } },
                                  {
                                    onSuccess: () => {
                                      toast.success(`Đã thực chi và khóa kỳ lương ${m.month}`);
                                      invalidate();
                                    },
                                    onError: (e) => toast.error(getErrorMessage(e)),
                                  },
                                )
                              }
                            >
                              Thực chi & Khóa kỳ
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {payrollTab === 'employees' && (
        <div className={panel}>
          <h2 className="mb-3 text-base font-semibold">Danh sách nhân viên trung tâm</h2>
          {!roster?.can_view_individuals ? (
            <p className="text-sm text-muted-foreground">
              Tài khoản hiện tại chỉ xem số liệu quỹ lương tổng hợp (cần quyền mở rộng{' '}
              <code>Xem lương từng nhân viên</code> để xem chi tiết từng người).
            </p>
          ) : employees.length === 0 ? (
            <EmptyState title="Chưa có nhân viên nào — bấm “Thêm nhân viên” để bắt đầu" />
          ) : (
            <div className="ops-data-table">
              <div className="ops-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Mã NV</th>
                      <th>Họ tên</th>
                      <th>Chức vụ / Bộ phận</th>
                      <th>Lương tháng</th>
                      <th>Lương đóng BH</th>
                      <th>Bảo hiểm</th>
                      <th>Trạng thái</th>
                      {canWrite && <th className="text-right">Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map((e) => (
                      <tr key={e.id}>
                        <td className="font-semibold">{e.code}</td>
                        <td>{e.full_name}</td>
                        <td>
                          {e.position}
                          {e.department ? ` · ${e.department}` : ''}
                        </td>
                        <td className="whitespace-nowrap font-medium">{fmtMoney(e.monthly_salary)}</td>
                        <td className="whitespace-nowrap">{fmtMoney(e.insurance_salary)}</td>
                        <td>
                          <StatusBadge
                            label={e.has_insurance ? 'Có tham gia' : 'Không'}
                            tone={e.has_insurance ? 'good' : 'muted'}
                          />
                        </td>
                        <td>
                          <StatusBadge
                            label={e.is_active ? 'Đang làm' : 'Đã nghỉ'}
                            tone={e.is_active ? 'good' : 'muted'}
                          />
                        </td>
                        {canWrite && (
                          <td className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="ops-row-action"
                                onClick={() => openEditEmp(e)}
                                title="Sửa"
                              >
                                <Pencil size={15} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="ops-row-action"
                                onClick={() => void removeEmployee(e)}
                                title="Xoá"
                              >
                                <Trash2 size={15} className="text-destructive" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <FormDialog
        open={empModal !== null}
        onOpenChange={(o) => !o && setEmpModal(null)}
        title={empModal === 'new' ? 'Thêm nhân viên trung tâm' : 'Cập nhật nhân viên'}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mã nhân viên" required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <Field label="Họ và tên" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Chức vụ" required>
            <Input value={pos} onChange={(e) => setPos(e.target.value)} />
          </Field>
          <Field label="Bộ phận">
            <Input value={dept} onChange={(e) => setDept(e.target.value)} />
          </Field>
          <Field label="Lương tháng (VNĐ)" required>
            <Input type="number" min={0} value={sal} onChange={(e) => setSal(e.target.value)} />
          </Field>
          <Field label="Mức lương đóng BH (VNĐ)">
            <Input
              type="number"
              min={0}
              value={insSal}
              onChange={(e) => setInsSal(e.target.value)}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={hasIns}
              onChange={(e) => setHasIns(e.target.checked)}
            />
            Tham gia BHXH / BHYT / BHTN
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            Đang làm việc
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setEmpModal(null)}>
            Huỷ
          </Button>
          <Button onClick={() => void saveEmployee()} disabled={saveRoster.isPending}>
            Lưu nhân viên
          </Button>
        </div>
      </FormDialog>

      <FormDialog
        open={rateOpen}
        onOpenChange={setRateOpen}
        title="Cấu hình tỷ lệ bảo hiểm"
        description="Tỷ lệ trích đóng tính trên mức lương đóng bảo hiểm của nhân viên có tham gia BH."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Trung tâm đóng (%)">
            <Input
              type="number"
              step="0.1"
              value={empRate}
              onChange={(e) => setEmpRate(e.target.value)}
            />
          </Field>
          <Field label="Người lao động đóng (%)">
            <Input
              type="number"
              step="0.1"
              value={workerRate}
              onChange={(e) => setWorkerRate(e.target.value)}
            />
          </Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRateOpen(false)}>
            Huỷ
          </Button>
          <Button
            onClick={async () => {
              if (!roster) return;
              try {
                await saveRoster.mutateAsync({ data: {
                  employer_insurance_rate: (Number(empRate) || 21.5) / 100,
                  employee_insurance_rate: (Number(workerRate) || 10.5) / 100,
                  employees,
                } });
                toast.success('Đã lưu tỷ lệ bảo hiểm');
                setRateOpen(false);
                invalidate();
              } catch (e) {
                toast.error(getErrorMessage(e));
              }
            }}
          >
            Lưu tỷ lệ
          </Button>
        </div>
      </FormDialog>
    </section>
  );
}

// ==================== 3. Ngân sách & Dự toán năm (/admin/budgets) ====================

const BUDGET_STATUS_TONE: Record<string, 'good' | 'warn' | 'bad' | 'muted'> = {
  IN_BUDGET: 'good',
  TARGET_MET: 'good',
  FASTER_THAN_PLAN: 'warn',
  SLOWER_THAN_PLAN: 'warn',
  OVER_BUDGET: 'bad',
};

export function BudgetsPage() {
  const perms = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(perms, 'finance:write');
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [editing, setEditing] = useState(false);
  const [budgetDir, setBudgetDir] = useState<'IN' | 'OUT'>('IN');
  const [draft, setDraft] = useState<Record<string, string>>({});

  const q = useGetBudgetReport({ year });
  const saveMut = useSaveBudget();
  const rep = q.data?.data;

  const startEdit = () => {
    const map: Record<string, string> = {};
    for (const l of rep?.lines ?? []) {
      map[l.category] = String(l.planned_amount);
    }
    setDraft(map);
    setEditing(true);
  };

  const onSave = async () => {
    if (!rep) return;
    try {
      await saveMut.mutateAsync({
        year,
        data: { lines: rep.lines.map((l) => ({
          category: l.category,
          label: l.label,
          direction: l.direction,
          planned_amount: Math.max(0, Math.round(Number(draft[l.category]) || 0)),
          note: l.note,
        })) },
      });
      toast.success(`Đã lưu dự toán ngân sách năm ${year}`);
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/budgets'] });
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/alerts'] });
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  if (q.isPending) return <Loading label="Đang tải ngân sách năm..." />;

  return (
    <section className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Ngân sách & dự toán năm</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Đối chiếu dự toán năm với số thực hiện của từng danh mục doanh thu và chi phí hoạt động
            (tách biệt khỏi các khoản thu hộ / nộp hộ).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Năm ngân sách"
            value={String(year)}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setEditing(false);
            }}
            className="w-32"
          >
            {[thisYear - 1, thisYear, thisYear + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </Select>
          {canWrite && !editing && (
            <Button onClick={startEdit}>
              <Pencil size={15} /> Lập / sửa dự toán
            </Button>
          )}
          {canWrite && editing && (
            <>
              <Button variant="outline" onClick={() => setEditing(false)}>
                Huỷ
              </Button>
              <Button onClick={() => void onSave()} disabled={saveMut.isPending}>
                Lưu dự toán {year}
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Dự toán doanh thu {year}</p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums sm:text-lg lg:text-xl">
            {fmtMoney(rep?.total_planned_revenue)}
          </p>
          <p className="mt-0.5 text-xs text-emerald-700">
            Thực hiện: {fmtMoney(rep?.total_actual_revenue)}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Dự toán chi phí {year}</p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums sm:text-lg lg:text-xl">
            {fmtMoney(rep?.total_planned_expense)}
          </p>
          <p className="mt-0.5 text-xs text-amber-700">
            Thực chi: {fmtMoney(rep?.total_actual_expense)}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Chênh lệch kế hoạch</p>
          <p className="mt-1 truncate text-base font-semibold tabular-nums sm:text-lg lg:text-xl">
            {fmtMoney((rep?.total_planned_revenue ?? 0) - (rep?.total_planned_expense ?? 0))}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Tiến độ thời gian năm</p>
          <p className="mt-1 text-base font-semibold tabular-nums sm:text-lg lg:text-xl">
            {(rep?.elapsed_pct ?? 0).toFixed(1)}%
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Mốc tham chiếu tốc độ thu/chi</p>
        </div>
      </div>

      <Tabs
        label="Danh mục dự toán ngân sách"
        value={budgetDir}
        onChange={setBudgetDir}
        items={[
          { value: 'IN', label: 'Dự toán Doanh thu hoạt động' },
          { value: 'OUT', label: 'Dự toán Chi phí vận hành' },
        ]}
      />

      {([budgetDir] as const).map((dir) => {
        const rows = (rep?.lines ?? []).filter((l) => l.direction === dir);
        return (
          <div key={dir} className={panel}>
            <h2 className="mb-3 text-base font-semibold">
              {dir === 'IN' ? 'Dự toán Doanh thu hoạt động' : 'Dự toán Chi phí vận hành'}
            </h2>
            <div className="ops-data-table">
              <div className="ops-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Danh mục</th>
                      <th className="text-right">Dự toán năm</th>
                      <th className="text-right">Thực hiện</th>
                      <th className="text-right">Còn lại</th>
                      <th className="text-right">Hoàn thành</th>
                      <th>Tình trạng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((l) => (
                      <tr key={l.category}>
                        <td className="font-medium">{l.label}</td>
                        <td className="whitespace-nowrap text-right">
                          {editing ? (
                            <Input
                              type="number"
                              min={0}
                              value={draft[l.category] ?? '0'}
                              onChange={(e) =>
                                setDraft((d) => ({ ...d, [l.category]: e.target.value }))
                              }
                              className="ml-auto w-40 text-right"
                            />
                          ) : (
                            fmtMoney(l.planned_amount)
                          )}
                        </td>
                        <td className="whitespace-nowrap text-right font-medium">
                          {fmtMoney(l.actual_amount)}
                        </td>
                        <td className="whitespace-nowrap text-right">{fmtMoney(l.remaining)}</td>
                        <td className="whitespace-nowrap text-right">
                          {l.planned_amount > 0 ? `${l.completion_pct.toFixed(1)}%` : '—'}
                        </td>
                        <td>
                          <StatusBadge
                            label={l.status_label}
                            tone={BUDGET_STATUS_TONE[l.status] ?? 'muted'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}

// ==================== 4. Báo cáo tài chính kỳ & So sánh năm (/admin/finance-reports) ====================

export function FinanceReportsPage() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [compareYear, setCompareYear] = useState(thisYear - 1);
  const [granularity, setGranularity] = useState<'month' | 'quarter'>('month');

  const q = usePeriodFinanceReport({ year, compare_year: compareYear, granularity });
  const rep = q.data?.data;

  const pctDiff = useMemo(() => {
    if (!rep || rep.compare_revenue <= 0) return null;
    return (((rep.operating_revenue - rep.compare_revenue) / rep.compare_revenue) * 100).toFixed(1);
  }, [rep]);

  if (q.isPending) return <Loading label="Đang tổng hợp báo cáo tài chính..." />;

  const headers = [
    'Kỳ',
    `Doanh thu ${year}`,
    `Chi phí ${year}`,
    `Chênh lệch ${year}`,
    'Thu hộ',
    'Nộp hộ',
    `Doanh thu ${compareYear}`,
    `Chi phí ${compareYear}`,
  ];

  const exportRows = (rep?.periods ?? []).map((p) => [
    p.label,
    fmtMoney(p.revenue),
    fmtMoney(p.expense),
    fmtMoney(p.net_operating),
    fmtMoney(p.pass_through_in),
    fmtMoney(p.pass_through_out),
    fmtMoney(p.compare_revenue),
    fmtMoney(p.compare_expense),
  ]);

  return (
    <section className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Báo cáo tài chính</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tổng hợp doanh thu, chi phí, chênh lệch hoạt động, tồn quỹ thực tế và khoản thu hộ/nộp
            hộ theo tháng, quý, năm kèm so sánh cùng kỳ.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Kỳ phân tích"
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as 'month' | 'quarter')}
            className="w-36"
          >
            <option value="month">Theo tháng</option>
            <option value="quarter">Theo quý</option>
          </Select>
          <Select
            aria-label="Năm báo cáo"
            value={String(year)}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-32"
          >
            {[thisYear - 1, thisYear, thisYear + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Năm so sánh"
            value={String(compareYear)}
            onChange={(e) => setCompareYear(Number(e.target.value))}
            className="w-40"
          >
            {[thisYear - 2, thisYear - 1, thisYear].map((y) => (
              <option key={y} value={y}>
                So với {y}
              </option>
            ))}
          </Select>
          <CopyTableButton
            label="Sao chép Excel"
            headers={headers}
            rows={() => Promise.resolve(exportRows)}
          />
          <Button
            variant="outline"
            onClick={() =>
              void printPages(
                printTableHtml({
                  title: `BÁO CÁO TÀI CHÍNH NĂM ${year} (SO SÁNH NĂM ${compareYear})`,
                  subtitle: `Doanh thu HĐ: ${fmtMoney(rep?.operating_revenue)} · Chi phí HĐ: ${fmtMoney(rep?.operating_expense)} · Chênh lệch: ${fmtMoney(rep?.operating_net)} · Tồn quỹ: ${fmtMoney(rep?.cash_balance)}`,
                  headers,
                  rows: exportRows,
                }),
              )
            }
          >
            <Printer size={15} /> In báo cáo
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Doanh thu hoạt động ({year})</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">
            {fmtMoney(rep?.operating_revenue)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Năm {compareYear}: {fmtMoney(rep?.compare_revenue)}
            {pctDiff ? ` (${Number(pctDiff) >= 0 ? '+' : ''}${pctDiff}%)` : ''}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Chi phí hoạt động ({year})</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-800">
            {fmtMoney(rep?.operating_expense)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Năm {compareYear}: {fmtMoney(rep?.compare_expense)}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Chênh lệch hoạt động</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmtMoney(rep?.operating_net)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Không bao gồm khoản thu hộ/nộp hộ</p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Tồn quỹ dòng tiền thực tế</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-blue-900">
            {fmtMoney(rep?.cash_balance)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Công nợ phải thu: {fmtMoney(rep?.receivable_debt)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Tổng thu hộ trong năm ({year})</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {fmtMoney(rep?.pass_through_in)}
          </p>
          <p className="text-xs text-muted-foreground">Lệ phí thi, phí tập sân, thuế giữ hộ</p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Đã nộp lại cơ quan ({year})</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {fmtMoney(rep?.pass_through_out)}
          </p>
        </div>
        <div className={panel}>
          <p className="text-xs text-muted-foreground">Khoản thu hộ đang giữ / chờ nộp</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-amber-700">
            {fmtMoney(rep?.pass_through_held)}
          </p>
          <p className="text-xs text-muted-foreground">
            Chờ duyệt chi: {fmtMoney(rep?.pending_approval_sum)}
          </p>
        </div>
      </div>

      <div className={panel}>
        <h2 className="mb-3 text-base font-semibold">
          Bảng phân tích theo {granularity === 'quarter' ? 'quý' : 'tháng'} ({year} vs {compareYear})
        </h2>
        <div className="ops-data-table">
          <div className="ops-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Kỳ</th>
                  <th className="text-right">Doanh thu {year}</th>
                  <th className="text-right">Chi phí {year}</th>
                  <th className="text-right">Chênh lệch {year}</th>
                  <th className="text-right">Thu hộ</th>
                  <th className="text-right">Nộp hộ</th>
                  <th className="text-right">Doanh thu {compareYear}</th>
                  <th className="text-right">Chi phí {compareYear}</th>
                </tr>
              </thead>
              <tbody>
                {(rep?.periods ?? []).map((p) => (
                  <tr key={p.label}>
                    <td className="font-semibold">{p.label}</td>
                    <td className="whitespace-nowrap text-right">{fmtMoney(p.revenue)}</td>
                    <td className="whitespace-nowrap text-right">{fmtMoney(p.expense)}</td>
                    <td className="whitespace-nowrap text-right font-semibold">
                      {fmtMoney(p.net_operating)}
                    </td>
                    <td className="whitespace-nowrap text-right text-muted-foreground">
                      {fmtMoney(p.pass_through_in)}
                    </td>
                    <td className="whitespace-nowrap text-right text-muted-foreground">
                      {fmtMoney(p.pass_through_out)}
                    </td>
                    <td className="whitespace-nowrap text-right text-muted-foreground">
                      {fmtMoney(p.compare_revenue)}
                    </td>
                    <td className="whitespace-nowrap text-right text-muted-foreground">
                      {fmtMoney(p.compare_expense)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}