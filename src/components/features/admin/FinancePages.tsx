import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CalendarDays, Download, Info, Wallet, Workflow } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { Field, Input, Select } from '@/components/shared/Field';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { FormDialog } from '@/components/shared/FormDialog';
import { Loading } from '@/components/shared/Feedback';
import { useServerList } from '@/hooks/use-server-list';
import { canAccessUserPage, hasPermission } from '@/auth/permissions';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  exportDebt,
  exportPayments,
  exportReconcile,
  exportTransactions,
  useConfirmYardRemittance,
  useListFinancialAlerts,
  useListTransactions,
  useGetTransaction,
  useReconcileFinance,
  useRejectYardRemittance,
} from '@/api/endpoints/finance/finance';
import { useDashboardExam, useDashboardFinance, useDashboardMe, useDashboardOverview, useDashboardTraining } from '@/api/endpoints/dashboard/dashboard';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import type {
  ExportTransactionsDirection,
  FinancialAlert,
  FinancialTransaction,
  ReconcileLeg,
} from '@/api/models';
import { DetailRow, StatusBadge } from './common';
import { MetricCard as StatCard } from './MetricCard';
import { PipelineOverview } from './PipelineOverview';
import { WORKFLOW_STEP_LABELS } from '@/lib/workflow-steps';
import { fmtDate, fmtDateTime, fmtInlineMoney, fmtMoney, PAYMENT_METHODS } from './format';
import { downloadCsv } from './download';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

const EXPENSE_KINDS: Record<string, string> = {
  FUEL: 'Xăng dầu',
  REPAIR: 'Sửa chữa',
  MAINTENANCE: 'Bảo dưỡng',
  PARTS: 'Phụ tùng',
  OTHER: 'Rửa xe & khác',
};
const TX_APPROVAL_STATUS: Record<string, { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
  APPROVED: { label: 'Đã duyệt', tone: 'good' },
  PAID: { label: 'Đã thanh toán', tone: 'good' },
  PENDING: { label: 'Chờ duyệt', tone: 'warn' },
  REJECTED: { label: 'Từ chối', tone: 'bad' },
  CANCELLED: { label: 'Đã huỷ', tone: 'muted' },
};
const TX_REF_TYPES: Record<string, string> = {
  vehicle: 'Phương tiện',
  investor: 'Nhà đầu tư',
  exam_candidate: 'Thí sinh sát hạch',
  schedule_participant: 'Học viên tập sân',
  submission: 'Phiếu nộp hồ sơ',
  invoice: 'Hóa đơn phương tiện',
};

const TX_TYPES: Record<string, string> = {
  SUBMISSION: 'Phiếu nộp hồ sơ',
  EXAM_FEE: 'Lệ phí sát hạch',
  GRADUATION_FEE: 'Lệ phí xét TN',
  EXAM_FEE_REMIT: 'Nộp lệ phí cơ quan',
  VEHICLE_INVOICE: 'Hóa đơn xe',
  PRACTICE_FEE: 'Phí tập sân',
  EXPENSE: 'Chi vận hành',
  OTHER_INCOME: 'Thu hoạt động khác',
  SALARY: 'Lương & BHXH',
};
const ALERT_TYPES: Record<string, { label: string; action: string }> = {
  cash_over_threshold: {
    label: 'Hóa đơn tiền mặt vượt ngưỡng',
    action: 'Kiểm tra chứng từ và hạn mức tiền mặt cấu hình.',
  },
  pending_approval: {
    label: 'Hóa đơn chờ duyệt',
    action: 'Duyệt theo tầng (GĐ/CSH) tại Hóa đơn.',
  },
  exam_fee_debt: { label: 'Công nợ lệ phí sát hạch', action: 'Thu lệ phí tại Thí sinh, lệ phí.' },
  submission_outstanding: {
    label: 'Phiếu nộp chưa thu đủ',
    action: 'Ghi nhận thanh toán tại Phiếu nộp.',
  },
  invoice_missing_no: { label: 'Thiếu số hóa đơn', action: 'Bổ sung số HĐ tại Hóa đơn.' },
  invoice_missing_file: { label: 'Thiếu ảnh/file hóa đơn', action: 'Tải chứng từ tại Hóa đơn.' },
  approved_unpaid: {
    label: 'Đã duyệt chưa thực chi',
    action: 'Ghi thực chi tại Hóa đơn (duyệt ≠ đã trả).',
  },
  yard_unremitted: {
    label: 'GV giữ tiền tập sân chưa nộp',
    action: 'Theo dõi khoản thu hộ tại Giờ tập sân.',
  },
  yard_remit_pending: {
    label: 'Khoản nộp chờ xác nhận',
    action: 'Kế toán xác nhận hoặc từ chối tại Sổ cái giao dịch.',
  },
  budget_exceeded: {
    label: 'Chi vượt dự toán ngân sách',
    action: 'Kiểm tra thực tế so với kế hoạch tại Ngân sách & dự toán.',
  },
};
const LEG_LABELS: Record<string, string> = {
  submission: 'Phiếu nộp hồ sơ',
  exam_fee: 'Lệ phí sát hạch',
  graduation_fee: 'Lệ phí xét tốt nghiệp',
  practice_yard: 'Phí tập sân',
  vehicle_invoice: 'Hóa đơn phương tiện',
  exam_fee_remit: 'Nộp lệ phí cơ quan',
  other_out: 'Chi khác',
};

function DashFilterBar({
  filter,
  setFilter,
}: {
  filter: { from?: string; to?: string; course_id?: string; instructor_id?: string };
  setFilter: (k: string, v?: string) => void;
}) {
  const perms = useAuthStore((s) => s.permissions);
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'course:read') } },
  );
  const instructors = useListInstructors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'instructor:read') } },
  );
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Từ ngày">
        <Input
          type="date"
          value={filter.from ?? ''}
          onChange={(e) => setFilter('from', e.target.value || undefined)}
        />
      </Field>
      <Field label="Đến ngày">
        <Input
          type="date"
          value={filter.to ?? ''}
          onChange={(e) => setFilter('to', e.target.value || undefined)}
        />
      </Field>
      <Field label="Khóa học">
        <Select
          value={filter.course_id ?? ''}
          onChange={(e) => setFilter('course_id', e.target.value || undefined)}
        >
          <option value="">Mọi khóa</option>
          {(courses.data?.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.code}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Giáo viên">
        <Select
          value={filter.instructor_id ?? ''}
          onChange={(e) => setFilter('instructor_id', e.target.value || undefined)}
        >
          <option value="">Mọi giáo viên</option>
          {(instructors.data?.data ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {i.code} — {i.full_name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

// ============================ Tổng quan tài chính ============================

export function FinanceOverviewPage({ path }: { path: (p: string) => string }) {
  const [filter, setFilterState] = useState<{
    from?: string;
    to?: string;
    course_id?: string;
    instructor_id?: string;
  }>({});
  const setFilter = (k: string, v?: string) => setFilterState((f) => ({ ...f, [k]: v }));
  const perms = useAuthStore((s2) => s2.permissions);
  const canDash = hasPermission(perms, 'dashboard:read');
  const query = useDashboardFinance(filter);
  const overview = useDashboardOverview(filter, { query: { enabled: canDash } });
  const training = useDashboardTraining(filter, { query: { enabled: canDash } });
  const exam = useDashboardExam(filter, { query: { enabled: canDash } });
  const s = query.data?.data;
  const t = training.data?.data;
  const e = exam.data?.data?.stats;
  const r = overview.data?.data?.resources;
  const canExport = hasPermission(perms, 'data:export');
  const [finTab, setFinTab] = useState<'obligations' | 'yard' | 'operations'>('obligations');

  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <div role="alert" className={panel}>
        <p className="text-sm">Không tải được số liệu tài chính — không hiển thị số liệu thay thế.</p>
        <Button className="mt-3" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );

  return (
    <div className="space-y-5">
      <header className="ops-command-hero">
        <div>
          <span className="ops-command-hero-eyebrow">
            <i /> BÀN ĐIỀU HÀNH TÀI CHÍNH
          </span>
          <h1>Tổng quan tài chính</h1>
          <p>Thực thu, thực chi, công nợ đa tầng và tình hình điều hành ngân quỹ theo kỳ.</p>
        </div>
        <div className="ops-command-hero-actions">
          <span className="ops-date">
            <CalendarDays size={15} />
            {new Date().toLocaleDateString('vi-VN')}
          </span>
        </div>
      </header>
      <div className="ops-dashboard-section">
        <h2>Bộ lọc báo cáo</h2>
        <DashFilterBar filter={filter} setFilter={setFilter} />
      </div>

      <div className="ops-dashboard-section">
        <h2>Dòng tiền thực tế</h2>
        <div className="ops-finance-focus">
          <StatCard
            className="ops-metric-featured"
            label="Tổng thực thu"
            value={fmtMoney(s?.total_in)}
            hint="Khoản tiền đã thực nhận"
          />
          <StatCard
            label="Tổng thực chi"
            value={fmtMoney(s?.total_out)}
            hint="Khoản tiền đã thực chi"
          />
        </div>
      </div>

      <Tabs
        label="Chi tiết phân tích tài chính"
        value={finTab}
        onChange={setFinTab}
        items={[
          { value: 'obligations', label: 'Công nợ & Nghĩa vụ thanh toán' },
          { value: 'yard', label: 'Thu hộ & Tập sân' },
          { value: 'operations', label: 'Chỉ số điều hành' },
        ]}
      />

      {finTab === 'obligations' && (
        <div className="ops-dashboard-section">
          <h2>Công nợ và nghĩa vụ thanh toán</h2>
          <div className="ops-metric-grid">
            <StatCard label="Phải chi (đã ghi HĐ)" value={fmtMoney(s?.invoice_expected)} />
            <StatCard
              label="Đã duyệt chưa chi"
              value={fmtMoney(s?.approved_unpaid)}
              warn={(s?.approved_unpaid ?? 0) > 0}
              hint="Đã duyệt nhưng chưa chi — ghi thực chi tại Hóa đơn"
            />
            <StatCard
              label="Chờ duyệt"
              value={fmtMoney(s?.invoice_pending)}
              hint={`GĐ ${fmtMoney(s?.invoice_pending_director)} · CSH ${fmtMoney(s?.invoice_pending_owner)}`}
            />
            <StatCard
              label="Lệ phí đã thu"
              value={fmtMoney(s?.exam_fee_collected)}
              hint={`trong đó lệ phí XTN ${fmtMoney(s?.graduation_fee_collected)}`}
            />
            <StatCard
              label="Đã nộp cơ quan"
              value={fmtMoney(s?.exam_fee_remitted)}
              hint="thu hộ ≠ doanh thu"
            />
            <StatCard
              label="Công nợ lệ phí"
              value={fmtMoney(s?.exam_fee_debt)}
              warn={(s?.exam_fee_debt ?? 0) > 0}
            />
            <StatCard
              label="Phiếu nộp còn nợ"
              value={fmtMoney((s?.submission_expected ?? 0) - (s?.submission_paid ?? 0))}
              hint={`${s?.submission_count ?? 0} phiếu`}
            />
          </div>
          {(s?.expense_by_kind ?? []).length > 0 && (
            <div className="ops-mini-table mt-4"><table>
              <thead>
                <tr className="border-b text-left">
                  <th className="p-2">Nhóm chi phí</th>
                  <th className="p-2 text-right">Số HĐ</th>
                  <th className="p-2 text-right">Thực chi</th>
                </tr>
              </thead>
              <tbody>
                {(s?.expense_by_kind ?? []).map((k) => (
                  <tr key={k.kind} className="border-b last:border-none">
                    <td className="p-2">{EXPENSE_KINDS[k.kind ?? ''] ?? k.kind}</td>
                    <td className="p-2 text-right tabular-nums">{k.count}</td>
                    <td className="p-2 text-right tabular-nums">{fmtMoney(k.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
          {canExport && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    downloadCsv(await exportPayments({ from: filter.from, to: filter.to }), 'thanh-toan.csv');
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              >
                <Download size={14} /> CSV thanh toán
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    downloadCsv(await exportDebt(), 'cong-no.csv');
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              >
                <Download size={14} /> CSV công nợ
              </Button>
            </div>
          )}
        </div>
      )}

      {finTab === 'yard' && (
        <div className="ops-dashboard-section">
          <h2>Thu hộ và nộp hộ – tập sân</h2>
          <div className="ops-metric-grid">
            <StatCard label="Tập sân — phải thu" value={fmtMoney(s?.yard_expected)} />
            <StatCard label="GV đã thu hộ" value={fmtMoney(s?.yard_collected)} hint="chưa phải thực thu" />
            <StatCard label="GV đã nộp TT" value={fmtMoney(s?.yard_remitted)} hint="thực thu (đã xác nhận)" />
            <StatCard
              label="Chờ xác nhận nộp"
              value={fmtMoney(s?.yard_remit_pending)}
              hint="GV khai báo — chưa thực thu"
              warn={(s?.yard_remit_pending ?? 0) > 0}
            />
            <StatCard
              label="Tập sân — công nợ"
              value={fmtMoney((s?.yard_expected ?? 0) - (s?.yard_remitted ?? 0))}
            />
          </div>
        </div>
      )}

      {finTab === 'operations' && (
        <div className="ops-dashboard-section">
          <h2>Điều hành</h2>
          <div className="ops-metric-grid">
            <StatCard
              label="Khóa học đang mở"
              value={t?.courses_active ?? '—'}
              hint={`tổng ${t?.courses_total ?? 0}`}
            />
            <StatCard
              label="Học viên"
              value={t?.students_total ?? '—'}
              hint={`${t?.enrollments_total ?? 0} lượt ghi danh`}
            />
            <StatCard
              label="Nhà đầu tư"
              value={r?.investors_total ?? '—'}
              hint={`${r?.investors_active ?? 0} đang hợp tác`}
            />
            <StatCard
              label="Xe / Giáo viên"
              value={`${r?.vehicles_total ?? '—'} / ${r?.instructors_total ?? '—'}`}
            />
            <StatCard label="Kỳ sát hạch" value={e?.official_sessions ?? '—'} />
            <StatCard label="Lượt thi" value={e?.attempts ?? '—'} hint={`${e?.unique_students ?? 0} thí sinh`} />
            <StatCard label="Đạt / Trượt" value={`${e?.pass ?? 0} / ${e?.fail ?? 0}`} hint="theo lượt thi" />
            <StatCard label="Thi lại" value={e?.retake ?? '—'} />
          </div>
          {t?.by_workflow_step && (
            <p className="mt-3 text-xs text-muted-foreground">
              Ghi danh theo bước quy trình:{' '}
              {Object.entries(t.by_workflow_step as Record<string, number>)
                .sort(([a], [b]) => Number(a) - Number(b))
                .map(([k, v]) => `B${k}: ${v}`)
                .join(' · ')}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3 text-sm">
        <Link className="text-primary underline" to={path('submissions')}>
          Phiếu nộp hồ sơ
        </Link>
        <Link className="text-primary underline" to={path('expenses')}>
          Hóa đơn phương tiện
        </Link>
        <Link className="text-primary underline" to={path('transactions')}>
          Sổ cái giao dịch
        </Link>
        <Link className="text-primary underline" to={path('reconcile')}>
          Đối soát tài chính
        </Link>
        <Link className="text-primary underline" to={path('finance-alerts')}>
          Cảnh báo tài chính
        </Link>
        <Link className="text-primary underline" to={path('yard-bookings')}>
          Giờ tập sân
        </Link>
      </div>
    </div>
  );
}

// ============================ Sổ cái giao dịch ============================

export function TransactionsPage() {
  const list = useServerList<{
    tx_type?: string;
    direction?: string;
    payment_method?: string;
    status?: string;
    from?: string;
    to?: string;
  }>({ perPage: 15, sort: 'created_at', order: 'desc' });
  const query = useListTransactions(list.params);
  const canExport = hasPermission(useAuthStore((s) => s.permissions), 'data:export');
  // A03 §13 — kế toán xác nhận khoản GV khai báo nộp tập sân
  // (PRACTICE_FEE approval_status=PENDING → thực thu). GV khai
  // báo KHÔNG phải bằng chứng thực nhận.
  const perms = useAuthStore((s) => s.permissions);
  const actorRole = useAuthStore((s) => s.user?.role);
  const canConfirm = hasPermission(perms, 'finance:write') &&
    !!actorRole && !['INVESTOR', 'TEACHER', 'STUDENT', 'OWNER'].includes(actorRole);
  const confirmRemit = useConfirmYardRemittance();
  const rejectRemit = useRejectYardRemittance();
  const [rejecting, setRejecting] = useState<FinancialTransaction | null>(null);
  const [viewingId, setViewingId] = useState('');
  const txDetail = useGetTransaction(viewingId, { query: { enabled: !!viewingId } });
  const tx = txDetail.data?.data;
  const [rejectReason, setRejectReason] = useState('');
  const invalidate = () => {
    void query.refetch();
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/practice-yard/summary'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/alerts'] });
  };
  const onConfirm = async (r: FinancialTransaction) => {
    if (!r.id) return;
    try {
      await confirmRemit.mutateAsync({ id: r.id });
      toast.success('Đã xác nhận trung tâm thực nhận khoản nộp');
      invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  const onReject = async () => {
    if (!rejecting?.id) return;
    try {
      await rejectRemit.mutateAsync({
        id: rejecting.id,
        data: { reason: rejectReason || undefined },
      });
      toast.success('Đã từ chối khoản khai báo nộp');
      setRejecting(null);
      setRejectReason('');
      invalidate();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  const isPendingRemit = (r: FinancialTransaction) =>
    r.tx_type === 'PRACTICE_FEE' && r.approval_status === 'PENDING';

  const columns: ServerColumn<FinancialTransaction>[] = [
    {
      id: 'created',
      header: 'Thời điểm',
      sortKey: 'created_at',
      cell: (r) => fmtDateTime(r.created_at),
    },
    {
      id: 'type',
      header: 'Loại',
      cell: (r) => TX_TYPES[r.tx_type ?? ''] ?? r.tx_type ?? '—',
    },
    {
      id: 'dir',
      header: 'Chiều',
      cell: (r) =>
        r.direction === 'IN' ? (
          <StatusBadge label="Thu" tone="good" />
        ) : (
          <StatusBadge label="Chi" tone="warn" />
        ),
    },
    {
      id: 'amount',
      header: 'Số tiền',
      sortKey: 'amount',
      cell: (r) => <span className="whitespace-nowrap font-medium">{fmtMoney(r.amount)}</span>,
    },
    {
      id: 'method',
      header: 'Phương thức',
      cell: (r) => PAYMENT_METHODS[r.payment_method ?? ''] ?? r.payment_method ?? '—',
    },
    { id: 'by', header: 'Người nộp/chi', cell: (r) => r.paid_by ?? '—' },
    {
      id: 'approval',
      header: 'Trạng thái',
      cell: (r) => {
        if (!r.approval_status) return '—';
        const st = TX_APPROVAL_STATUS[r.approval_status] ?? {
          label: r.approval_status,
          tone: 'muted' as const,
        };
        return <StatusBadge label={st.label} tone={st.tone} />;
      },
    },
    {
      id: 'ref',
      header: 'Nguồn tham chiếu',
      cell: (r) => {
        const key = `${r.ref_type ?? ''}`.toLowerCase();
        return <span className="whitespace-nowrap">{TX_REF_TYPES[key] ?? (key || '—')}</span>;
      },
    },
    { id: 'actions', header: 'Thao tác', cell: (r) => <Button variant="outline" size="sm" disabled={!r.id} onClick={() => setViewingId(r.id ?? '')}>Xem chi tiết</Button> },
    ...(canConfirm
      ? [
          {
            id: 'act',
            header: 'Xác nhận nộp',
            cell: (r: FinancialTransaction) =>
              isPendingRemit(r) ? (
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={confirmRemit.isPending}
                    onClick={() => void onConfirm(r)}
                  >
                    Xác nhận thực nhận
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRejecting(r);
                      setRejectReason('');
                    }}
                  >
                    Từ chối
                  </Button>
                </div>
              ) : null,
          } satisfies ServerColumn<FinancialTransaction>,
        ]
      : []),
  ];

  return (
    <div className={panel}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Sổ cái giao dịch</h2>
          <p className="text-xs text-muted-foreground">
            Tổng hợp toàn bộ khoản thu, chi chính thức phát sinh từ các phân hệ.
          </p>
        </div>
        {canExport && (
          <Button
            variant="outline"
           
            onClick={async () => {
              try {
                const csv = await exportTransactions({
                  tx_type: list.filters.tx_type,
                  direction: list.filters.direction as ExportTransactionsDirection,
                  from: list.filters.from,
                  to: list.filters.to,
                });
                downloadCsv(csv, 'so-cai-giao-dich.csv');
              } catch (err) {
                toast.error(getErrorMessage(err));
              }
            }}
          >
            <Download size={14} /> CSV
          </Button>
        )}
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
        toolbar={
          <>
            <Select
              value={list.filters.tx_type ?? ''}
              onChange={(e) => list.setFilter('tx_type', e.target.value || undefined)}
            >
              <option value="">Mọi loại</option>
              {Object.entries(TX_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.direction ?? ''}
              onChange={(e) => list.setFilter('direction', e.target.value || undefined)}
            >
              <option value="">Thu + chi</option>
              <option value="IN">Khoản thu</option>
              <option value="OUT">Khoản chi</option>
            </Select>
            <Select
              value={list.filters.payment_method ?? ''}
              onChange={(e) => list.setFilter('payment_method', e.target.value || undefined)}
            >
              <option value="">Mọi phương thức</option>
              {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
            >
              <option value="">Mọi trạng thái duyệt</option>
              <option value="PENDING">Chờ xác nhận/duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="REJECTED">Đã từ chối</option>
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
      <FormDialog open={!!viewingId} onOpenChange={(o) => !o && setViewingId('')} title="Chi tiết giao dịch">
        {txDetail.isPending ? <Loading label="Đang tải giao dịch..." /> : txDetail.isError || !tx ? (
          <p role="alert" className="text-sm text-destructive">{getErrorMessage(txDetail.error ?? new Error('Không có dữ liệu giao dịch.'))}</p>
        ) : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DetailRow label="Loại">{TX_TYPES[tx.tx_type ?? ''] ?? tx.tx_type}</DetailRow>
          <DetailRow label="Chiều">{tx.direction === 'IN' ? 'Thu' : 'Chi'}</DetailRow>
          <DetailRow label="Số tiền">{fmtMoney(tx.amount)}</DetailRow>
          <DetailRow label="Phương thức">{PAYMENT_METHODS[tx.payment_method ?? ''] ?? tx.payment_method ?? '—'}</DetailRow>
          <DetailRow label="Người nộp/chi">{tx.paid_by ?? '—'}</DetailRow>
          <DetailRow label="Trạng thái duyệt">{tx.approval_status ?? '—'}</DetailRow>
          <DetailRow label="Nguồn phát sinh">{tx.ref_type ?? '—'}</DetailRow>
          <DetailRow label="Thời điểm">{fmtDateTime(tx.created_at)}</DetailRow>
        </div>}
      </FormDialog>
      <FormDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title="Từ chối khoản khai báo nộp"
        description="Khoản GV khai báo đã nộp sẽ bị từ chối — không tính khai báo lẫn thực thu; GV phải khai báo lại."
      >
        <Field label="Lý do từ chối">
          <Input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="VD: chưa nhận đủ tiền"
          />
        </Field>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRejecting(null)}>
            Đóng
          </Button>
          <Button onClick={() => void onReject()} disabled={rejectRemit.isPending}>
            {rejectRemit.isPending ? 'Đang ghi...' : 'Từ chối khoản nộp'}
          </Button>
        </div>
      </FormDialog>
    </div>
  );
}

// ============================ Đối soát tài chính ============================

export function ReconcilePage() {
  const [recTab, setRecTab] = useState<'legs' | 'exam_fees'>('legs');
  const query = useReconcileFinance();
  const r = query.data?.data;
  const canExport = hasPermission(useAuthStore((s) => s.permissions), 'data:export');
  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <div role="alert" className={panel}>
        <p className="text-sm">Không tải được dữ liệu đối soát.</p>
        <Button className="mt-3" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  const legs = (r?.legs ?? []) as ReconcileLeg[];
  return (
    <div className="space-y-4">
      <div className={panel}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Đối soát tài chính</h2>
            <p className="text-xs text-muted-foreground">
              Báo cáo đối chiếu số liệu thu chi giữa các phân hệ; mọi điều chỉnh đều được ghi nhận nhật ký.
            </p>
          </div>
          {canExport && (
            <Button
              variant="outline"
             
              onClick={async () => {
                try {
                  downloadCsv(await exportReconcile(), 'doi-soat-le-phi.csv');
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
            >
              <Download size={14} /> CSV lệ phí
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard label="Tổng phải thu" value={fmtMoney(r?.total_expected)} />
          <StatCard label="Tổng thực thu" value={fmtMoney(r?.total_collected)} />
          <StatCard label="Công nợ" value={fmtMoney(r?.total_debt)} warn={(r?.total_debt ?? 0) > 0} />
          <StatCard label="Tổng phải chi" value={fmtMoney(r?.total_payable)} />
          <StatCard label="Đã duyệt" value={fmtMoney(r?.total_approved)} />
          <StatCard label="Thực chi" value={fmtMoney(r?.total_disbursed)} />
        </div>
      </div>
      {r?.exam_fees && (
        <Tabs
          label="Chi tiết đối soát"
          value={recTab}
          onChange={setRecTab}
          items={[
            { value: 'legs', label: 'Đối soát theo chân dữ liệu' },
            {
              value: 'exam_fees',
              label: `Đối soát lệ phí sát hạch${r.exam_fees.mismatched ? ` (${r.exam_fees.mismatched} lệch)` : ''}`,
            },
          ]}
        />
      )}
      {(!r?.exam_fees || recTab === 'legs') && (
        <div className={panel}>
          <h3 className="mb-3 font-semibold">Đối soát theo chân dữ liệu</h3>
          <div className="ops-mini-table"><table>
            <thead>
              <tr className="border-b text-left">
                <th className="p-2">Chân</th>
                <th className="p-2 text-right">Phải thu/chi</th>
                <th className="p-2 text-right">Đã ghi nhận</th>
                <th className="p-2 text-right">Chân 3 (GV giữ)</th>
                <th className="p-2 text-right">Chênh lệch</th>
              </tr>
            </thead>
            <tbody>
              {legs.map((l) => (
                <tr key={l.key} className="border-b last:border-none">
                  <td className="p-2">{LEG_LABELS[l.key ?? ''] ?? l.key}</td>
                  <td className="p-2 text-right">{fmtMoney(l.expected)}</td>
                  <td className="p-2 text-right">{fmtMoney(l.recorded)}</td>
                  <td className="p-2 text-right">
                    {l.key === 'practice_yard' ? fmtMoney(l.third_leg) : '—'}
                  </td>
                  <td className="p-2 text-right">
                    <span className={(l.outstanding ?? 0) !== 0 ? 'font-medium text-amber-700' : ''}>
                      {fmtMoney(l.outstanding)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
      {r?.exam_fees && recTab === 'exam_fees' && (
        <div className={panel}>
          <h3 className="mb-3 font-semibold">Đối soát lệ phí sát hạch (thí sinh ↔ sổ cái)</h3>
          <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Thí sinh" value={r.exam_fees.candidates ?? 0} />
            <StatCard label="Phải thu" value={fmtMoney(r.exam_fees.total_fee)} />
            <StatCard label="Lệ phí đã ghi nhận" value={fmtMoney(r.exam_fees.total_paid)} />
            <StatCard
              label="Bất nhất"
              value={r.exam_fees.mismatched ?? 0}
              warn={(r.exam_fees.mismatched ?? 0) > 0}
              hint={`Sổ cái lệ phí: ${fmtMoney(r.exam_fees.total_tx_sum)}`}
            />
          </div>
          {(r.exam_fees.rows ?? []).filter((x) => (x.mismatch ?? 0) !== 0).length > 0 && (
            <div className="ops-mini-table">
              <table>
              <thead>
                <tr className="border-b text-left">
                  <th className="p-1">Thí sinh</th>
                  <th className="p-1">Kỳ</th>
                  <th className="p-1 text-right">Đã thu thí sinh</th>
                  <th className="p-1 text-right">Sổ cái</th>
                  <th className="p-1 text-right">Lệch</th>
                </tr>
              </thead>
              <tbody>
                {(r.exam_fees.rows ?? [])
                  .filter((x) => (x.mismatch ?? 0) !== 0)
                  .map((x) => (
                    <tr key={x.candidate_id} className="border-b last:border-none">
                      <td className="p-1">
                        {x.student_code} — {x.full_name}
                      </td>
                      <td className="p-1">{x.session_code}</td>
                      <td className="p-1 text-right">{fmtMoney(x.fee_paid)}</td>
                      <td className="p-1 text-right">{fmtMoney(x.tx_sum)}</td>
                      <td className="p-1 text-right font-medium text-amber-700">
                        {fmtMoney(x.mismatch)}
                      </td>
                    </tr>
                  ))}
              </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================ Cảnh báo tài chính ============================

export function FinanceAlertsPage({ path }: { path: (p: string) => string }) {
  const query = useListFinancialAlerts();
  const alerts = useMemo(
    () => (query.data?.data ?? []) as FinancialAlert[],
    [query.data],
  );
  const grouped = useMemo(() => {
    const m = new Map<string, FinancialAlert[]>();
    for (const a of alerts) {
      const k = a.type ?? 'unknown';
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return [...m.entries()];
  }, [alerts]);
  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <div role="alert" className={panel}>
        <p className="text-sm">Không tải được cảnh báo tài chính.</p>
        <Button className="mt-3" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  return (
    <div className={panel}>
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Cảnh báo tài chính ({alerts.length})</h2>
        <p className="text-xs text-muted-foreground">
          Tổng hợp tự động từ dữ liệu thu chi thực tế theo hạn mức cấu hình trong Cài đặt hệ thống.
        </p>
      </div>
      {!alerts.length && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Info size={15} /> Không có cảnh báo nào cần xử lý.
        </p>
      )}
      <div className="space-y-4">
        {grouped.map(([type, items]) => {
          const meta = ALERT_TYPES[type] ?? { label: type, action: '' };
          return (
            <div key={type} className="rounded-md border">
              <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2">
                <p className="text-sm font-medium">
                  {meta.label} <span className="text-muted-foreground">({items.length})</span>
                </p>
                <p className="text-xs text-muted-foreground">{meta.action}</p>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {items.map((a, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-2">
                        <StatusBadge
                          label={a.severity === 'warning' ? 'Cần xử lý' : 'Thông tin'}
                          tone={a.severity === 'warning' ? 'warn' : 'muted'}
                        />
                      </td>
                      <td className="p-2">{fmtInlineMoney(a.message ?? a.ref_code ?? a.entity_id)}</td>
                      <td className="whitespace-nowrap p-2 text-right tabular-nums">
                        {a.amount != null && fmtMoney(a.amount)}
                        {a.threshold != null && (
                          <span className="block text-xs text-muted-foreground">
                            ngưỡng {fmtMoney(a.threshold)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-2 text-right text-xs text-muted-foreground tabular-nums">
                        {fmtDate(a.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex gap-3 text-sm">
        <Link className="text-primary underline" to={path('expenses')}>
          Hóa đơn phương tiện
        </Link>
        <Link className="text-primary underline" to={path('submissions')}>
          Phiếu nộp hồ sơ
        </Link>
        <Link className="text-primary underline" to={path('reconcile')}>
          Đối soát
        </Link>
      </div>
    </div>
  );
}

// ============================ Tổng quan điều hành ============================

interface AnyDashboard {
  resources?: {
    investors_total?: number;
    investors_active?: number;
    vehicles_total?: number;
    vehicles_active?: number;
    vehicles_expiring?: number;
    instructors_total?: number;
    instructors_active?: number;
    instructor_certs_expiring?: number;
  };
  training?: {
    courses_total?: number;
    courses_active?: number;
    students_total?: number;
    enrollments_total?: number;
    by_workflow_step?: Record<string, number>;
    dossier_incomplete?: number;
    health_check_expired?: number;
  };
  // InvestorDashboard
  vehicles?: { vehicles_total?: number; vehicles_active?: number; vehicles_expiring?: number };
  students?: number;
  enrollments?: number;
  submissions?: number;
  submissions_expected?: number;
  submissions_paid?: number;
  submissions_outstanding?: number;
  // TeacherDashboard
  assigned_students?: number;
  upcoming_sessions_7d?: number;
  by_workflow_step?: Record<string, number>;
  // StudentDashboard
  step_min?: number;
  step_max?: number;
  candidates?: number;
  fee_amount?: number;
  fee_paid?: number;
  fee_debt?: number;
}

/** Trang Tổng quan — aggregate qua dashboard endpoints, không tải
 * dữ liệu thô về tính; lỗi API → panel lỗi, không số liệu giả. */
export function OverviewPage({ path }: { path: (p: string) => string }) {
  const user = useAuthStore((s) => s.user);
  const query = useDashboardMe();
  const d = (query.data?.data ?? {}) as AnyDashboard;
  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <div role="alert" className={panel}>
        <p className="text-sm">Không tải được dữ liệu tổng quan.</p>
        <Button className="mt-3" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  const res = d.resources;
  const t = d.training;
  return (
    <div className="space-y-5">
      <header className="ops-command-hero">
        <div>
          <span className="ops-command-hero-eyebrow">
            <i /> BÀN ĐIỀU HÀNH TRUNG TÂM
          </span>
          <h1>Tổng quan điều hành</h1>
          <p>Theo dõi thời gian thực nguồn lực, hồ sơ học viên và tình hình đào tạo của trung tâm.</p>
        </div>
        <div className="ops-command-hero-actions">
          <span className="ops-date">
            <CalendarDays size={15} />
            {new Date().toLocaleDateString('vi-VN')}
          </span>
        </div>
      </header>
      <div className="ops-dashboard-section">
        <h2>Nguồn lực và hoạt động</h2>
        <div className="ops-metric-grid">
          {res && (
            <>
              <StatCard
                className="ops-metric-featured"
                label="Nhà đầu tư"
                value={res.investors_total ?? '—'}
                hint={`${res.investors_active ?? 0} đang hợp tác`}
              />
              <StatCard
                label="Xe tập lái"
                value={res.vehicles_total ?? '—'}
                hint={`${res.vehicles_active ?? 0} hoạt động · ${res.vehicles_expiring ?? 0} sắp hết hạn`}
                warn={(res.vehicles_expiring ?? 0) > 0}
              />
              <StatCard
                label="Giáo viên"
                value={res.instructors_total ?? '—'}
                hint={`${res.instructors_active ?? 0} hoạt động · ${res.instructor_certs_expiring ?? 0} chứng chỉ sắp hết hạn`}
                warn={(res.instructor_certs_expiring ?? 0) > 0}
              />
            </>
          )}
          {t && (
            <>
              <StatCard
                label="Khóa học"
                value={t.courses_active ?? '—'}
                hint={`tổng ${t.courses_total ?? 0}`}
              />
              <StatCard
                label="Học viên"
                value={t.students_total ?? '—'}
                hint={`${t.enrollments_total ?? 0} lượt ghi danh`}
              />
              <StatCard
                label="Hồ sơ thiếu"
                value={t.dossier_incomplete ?? 0}
                warn={(t.dossier_incomplete ?? 0) > 0}
              />
              <StatCard
                label="Khám sức khoẻ hết hạn"
                value={t.health_check_expired ?? 0}
                warn={(t.health_check_expired ?? 0) > 0}
              />
            </>
          )}
          {d.vehicles && (
            <StatCard
              label="Xe của nhóm"
              value={d.vehicles.vehicles_total ?? '—'}
              hint={`${d.vehicles.vehicles_active ?? 0} hoạt động`}
            />
          )}
          {d.students != null && <StatCard label="Học viên nhóm" value={d.students} />}
          {d.enrollments != null && <StatCard label="Lượt ghi danh" value={d.enrollments} />}
          {d.submissions != null && (
            <StatCard
              label="Phiếu nộp"
              value={d.submissions}
              hint={`còn nợ ${fmtMoney(d.submissions_outstanding)}`}
            />
          )}
          {d.assigned_students != null && (
            <StatCard label="HV phụ trách" value={d.assigned_students} />
          )}
          {d.upcoming_sessions_7d != null && (
            <StatCard label="Buổi dạy 7 ngày tới" value={d.upcoming_sessions_7d} />
          )}
          {d.candidates != null && <StatCard label="Lượt thi" value={d.candidates} />}
          {d.fee_amount != null && (
            <StatCard
              label="Lệ phí"
              value={`${fmtMoney(d.fee_paid)} / ${fmtMoney(d.fee_amount)}`}
              hint={`còn nợ ${fmtMoney(d.fee_debt)}`}
              warn={(d.fee_debt ?? 0) > 0}
            />
          )}
        </div>
      </div>
      {(t?.by_workflow_step || d.by_workflow_step) && (
        <PipelineOverview
          title="Tiến độ ghi danh theo 9 bước quy trình"
          labels={WORKFLOW_STEP_LABELS}
          counts={t?.by_workflow_step ?? d.by_workflow_step}
        />
      )}
      <div className="ops-quick-pills">
        {canAccessUserPage(user, 'alerts') && <Link className="ops-quick-pill" to={path('alerts')}>
          <AlertTriangle size={16} />
          Cảnh báo hồ sơ
          <ArrowRight size={14} className="opacity-60" />
        </Link>}
        {canAccessUserPage(user, 'finance') && <Link className="ops-quick-pill" to={path('finance')}>
          <Wallet size={16} />
          Tổng quan tài chính
          <ArrowRight size={14} className="opacity-60" />
        </Link>}
        {canAccessUserPage(user, 'workflow') && <Link className="ops-quick-pill" to={path('workflow')}>
          <Workflow size={16} />
          Quy trình khoá học
          <ArrowRight size={14} className="opacity-60" />
        </Link>}
      </div>
    </div>
  );
}