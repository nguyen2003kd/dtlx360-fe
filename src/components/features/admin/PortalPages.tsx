import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Download, Printer, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { getErrorMessage } from '@/utils/error';
import { useAuthStore } from '@/stores/auth';
import { queryClient } from '@/lib/query-client';
import {
  useGetInvestorOverview,
  useListInvestorInstructors,
  useListInvestorVehicles,
} from '@/api/endpoints/investors/investors';
import { useListStudents } from '@/api/endpoints/students/students';
import {
  useDashboardMe,
  useDashboardFinance,
  useDashboardQuality,
} from '@/api/endpoints/dashboard/dashboard';
import { useListSchedules } from '@/api/endpoints/schedules/schedules';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { useListDocuments, downloadDocument } from '@/api/endpoints/documents/documents';
import {
  useListEnrollments,
  useSetSatisfaction,
  useGetEnrollmentProgress,
  useGetEnrollmentDossierStatus,
  useUploadEnrollmentDocument,
  downloadEnrollmentDocument,
} from '@/api/endpoints/enrollments/enrollments';
import {
  useExamHistory,
  useGetExamSession,
  useListExamSessions,
  useListExamCandidates,
} from '@/api/endpoints/examination/examination';
import { useListStudentAlerts } from '@/api/endpoints/alerts/alerts';
import { useListCourses } from '@/api/endpoints/courses/courses';
import {
  useCreateYardBooking,
  useListYardBookings,
  useListFinancialAlerts,
  useListInvoices,
  useApproveInvoice,
  useRejectInvoice,
} from '@/api/endpoints/finance/finance';
import { useListQuotaAllocations } from '@/api/endpoints/quota/quota';
import { certPreview } from '@/api/endpoints/report2/report2';
import { downloadStudentCardPng, printPages, studentCardPageHtml } from '@/lib/print';
import type { GplxIssuanceInfo } from '@/api/models';
import { MAX_DOC_SIZE, prepareDocumentFile, validateUploadFile } from './upload';
import { YardDetailDialog } from './BillingPages';
import { canAccessUserPage, hasPermission } from '@/auth/permissions';
import type {
  CertPrintView,
  CreateYardBookingRequestShift,
  Document,
  Enrollment,
  ExamCandidateView,
  FinancialAlert,
  InvestorDashboard,
  InvoiceView,
  OwnerDashboard,
  ProgressView,
  QualityReport,
  Schedule,
  StudentDashboard,
  TeacherDashboard,
  YardBookingView,
} from '@/api/models';
import { CATEGORY_LABELS, domainLabel, fmtDate, fmtDateTime, fmtInlineMoney, fmtMoney } from './format';
import { DomainsTable } from './ProgressDomains';
import { MetricCard } from './MetricCard';
import {
  PhonePortal,
  PortalBanner,
  PortalCard,
  PortalMetric,
  StageTimeline,
} from './PortalPresentation';
import { LegalStatusBadge, StatusBadge } from './common';
import { ScopedStudents, ScopedSubmissions } from './PortalScopedLists';
const SHIFT_LABELS: Record<string, string> = {
  SANG: 'Ca sáng',
  CHIEU: 'Ca chiều',
};
const PORTAL_VEHICLE_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  MAINTENANCE: 'Bảo dưỡng',
  INACTIVE: 'Ngừng hoạt động',
};
const PORTAL_INSTRUCTOR_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang dạy',
  INACTIVE: 'Tạm nghỉ',
};
const PORTAL_SESSION_STATUS_LABELS: Record<string, string> = {
  PLANNED: 'Dự kiến',
  OPEN: 'Đang mở đăng ký',
  LOCKED: 'Đã chốt danh sách',
  IN_PROGRESS: 'Đang diễn ra',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
};
const PORTAL_DOC_TYPE_LABELS: Record<string, string> = {
  portrait: 'Ảnh chân dung',
  cccd: 'Căn cước công dân',
  health_check: 'Giấy khám sức khỏe',
  application_form: 'Đơn đề nghị học lái xe',
  commitment: 'Bản cam kết',
  training_contract: 'Hợp đồng đào tạo',
  dat_photo: 'Hình nhận dạng DAT',
  gplx: 'GPLX đã có',
  other: 'Giấy tờ khác',
};
function fmtExamParts(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .split(',')
    .map((p) => {
      const k = p.trim().toUpperCase();
      return EXAM_PART_LABELS[k] ?? p.trim();
    })
    .join(', ');
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return <MetricCard label={label} value={value} hint={sub} />;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function SimpleTable({
  cols,
  rows,
  rowKey,
}: {
  cols: { h: string; c: (r: never) => React.ReactNode }[];
  rows: unknown[];
  rowKey: (r: never) => string;
}) {
  if (!rows.length) return <EmptyState title="Chưa có dữ liệu" />;
  return (
    <div className="ops-data-table">
      <div className="ops-table-scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i}>{c.h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r as never)}>
                {cols.map((c, i) => (
                  <td key={i}>{c.c(r as never)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ================= OWNER — Tổng quan chủ sở hữu ================= */

const fmtPct = (v?: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
const fmtPctRaw = (v?: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);

function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

/** HDSD §19.1 — chỉ số tổng hợp; không CCCD/hồ sơ cá nhân/giao dịch
 * chi tiết trừ khi giữ quyền mở rộng tương ứng. */
export function MyCenterPage() {
  const user = useAuthStore((s) => s.user);
  const perms = useAuthStore((s) => s.permissions);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const range = useMemo(
    () => ({ from: `${year}-01-01`, to: `${year}-12-31` }),
    [year],
  );
  const me = useDashboardMe(range);
  const dash = me.data?.data as OwnerDashboard | undefined;
  const fin = useDashboardFinance(range);
  const f = fin.data?.data;
  const quality = useDashboardQuality(range);
  const q = quality.data?.data as QualityReport | undefined;
  const alerts = useListFinancialAlerts();

  const canApproveLarge = hasPermission(perms, 'owner:approve_large');
  const canFinDetail = hasPermission(perms, 'owner:finance_detail');
  const canDebtView = hasPermission(perms, 'owner:debt_view');
  const canReportDl = hasPermission(perms, 'owner:report_download');
  const hasSalaryView = hasPermission(perms, 'owner:salary_view');

  // Tầng OWNER — chỉ khoản BE gắn required_tier=OWNER mới duyệt được;
  // hóa đơn tầng DIRECTOR vẫn ẩn (BE cũng reject nếu duyệt nhầm).
  const pendingOwner = useListInvoices(
    { status: 'PENDING', per_page: 50 },
    { query: { enabled: canApproveLarge } },
  );
  const ownerQueue = (pendingOwner.data?.data ?? []).filter(
    (i: InvoiceView) => i.required_tier === 'OWNER',
  );
  const approve = useApproveInvoice();
  const reject = useRejectInvoice();
  const [rejecting, setRejecting] = useState<InvoiceView | null>(null);
  const [reason, setReason] = useState('');
  const invalidateInvoices = () => {
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/invoices'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/finance/alerts'] });
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/dashboard/finance'] });
  };

  const sess = dash?.latest_session;
  const belowTarget = (q?.instructors ?? []).filter((i) => i.below_target === true);
  const alertsList = (alerts.data?.data ?? []) as FinancialAlert[];
  const [tab, setTab] = useState<'overview' | 'finance' | 'quality'>('overview');

  return (
    <div className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Tổng quan chủ sở hữu</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Dữ liệu tổng hợp theo quyền Chủ sở hữu — không hiển thị hồ sơ cá nhân.
          </p>
        </div>
        <Field label="Năm" className="w-32">
          <Select
            aria-label="Lọc theo năm"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </Field>
      </header>

      <Tabs
        label="Phân hệ chủ sở hữu"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'overview', label: `Tổng quan & Lưu lượng${alertsList.length ? ` (${alertsList.length} cảnh báo)` : ''}` },
          { value: 'finance', label: `Tài chính & Phê duyệt${canApproveLarge && ownerQueue.length ? ` (${ownerQueue.length})` : ''}` },
          { value: 'quality', label: 'Chất lượng đào tạo' },
        ]}
      />

      {tab === 'overview' && (
        <>
          <Section title="Hoạt động đào tạo & sát hạch">
            {me.isPending ? (
              <Loading />
            ) : me.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(me.error)}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Tile label="HV đang học (bước 1–5)" value={String(dash?.students_in_training ?? 0)} />
                <Tile
                  label="HV chờ sát hạch (bước 6–7)"
                  value={String(dash?.students_await_exam ?? 0)}
                />
                <Tile label="HV đang thi lại (bước 8)" value={String(dash?.students_retaking ?? 0)} />
                <Tile
                  label={`Tỷ lệ đạt kỳ gần nhất${sess?.session_code ? ` — ${sess.session_code}` : ''}`}
                  value={sess ? fmtPctRaw(sess.pass_rate) : '—'}
                  sub={
                    sess
                      ? `${fmtDate(sess.exam_date)} · ${sess.pass ?? 0}/${(sess.pass ?? 0) + (sess.fail ?? 0)} đạt`
                      : 'Chưa có kỳ SH có kết quả'
                  }
                />
              </div>
            )}
          </Section>

          <Section title="Lưu lượng">
            <div className="grid gap-3 sm:grid-cols-3">
              <Tile
                label="Lưu lượng được phép"
                value={dash?.quota_allowed == null ? '—' : String(dash.quota_allowed)}
                sub={dash?.quota_allowed == null ? 'Chưa thiết lập hạn mức lưu lượng tối đa' : undefined}
              />
              <Tile label="Đã phân bổ" value={String(dash?.quota_allocated ?? 0)} />
              <Tile label="Đã nộp (sử dụng)" value={String(dash?.quota_submitted ?? 0)} />
            </div>
          </Section>

          <Section title="Cảnh báo">
            {alerts.isPending ? (
              <Loading />
            ) : alerts.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(alerts.error)}
              </p>
            ) : alertsList.length === 0 ? (
              <EmptyState title="Không có cảnh báo" />
            ) : (
              <ul className="space-y-1.5">
                {alertsList.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2 text-sm">
                    <span>{fmtInlineMoney(a.message ?? a.type)}</span>
                    <StatusBadge
                      label={a.severity === 'warning' ? 'Cần xử lý' : 'Thông tin'}
                      tone={a.severity === 'warning' ? 'warn' : 'muted'}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}

      {tab === 'finance' && (
        <>
          <Section title="Tài chính tổng hợp">
            {fin.isPending ? (
              <Loading />
            ) : fin.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(fin.error)}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Tile label="Thực thu" value={fmtMoney(f?.total_in)} />
                <Tile label="Thực chi" value={fmtMoney(f?.total_out)} />
                <Tile label="Phải thu hồ sơ" value={fmtMoney(f?.submission_expected)} sub={`Đã thu ${fmtMoney(f?.submission_paid)}`} />
                <Tile
                  label="Hóa đơn chờ duyệt"
                  value={fmtMoney(f?.invoice_pending)}
                  sub={`GĐ ${fmtMoney(f?.invoice_pending_director)} · CSH ${fmtMoney(f?.invoice_pending_owner)}`}
                />
              </div>
            )}
            {(canFinDetail || canDebtView || canReportDl) && (
              <div className="flex flex-wrap gap-2 pt-1 text-sm">
                {canFinDetail && (
                  <Button asChild variant="outline">
                    <Link to="/transactions">Sổ thu chi</Link>
                  </Button>
                )}
                {canDebtView && (
                  <Button asChild variant="outline">
                    <Link to="/reconcile">Đối soát & công nợ</Link>
                  </Button>
                )}
                {canReportDl && (
                  <Button asChild variant="outline">
                    <Link to="/submissions">Xuất phiếu nộp / báo cáo</Link>
                  </Button>
                )}
              </div>
            )}
            {!canFinDetail && !canDebtView && !canReportDl && (
              <p className="text-xs text-muted-foreground">
                Chưa được cấp quyền mở rộng xem chi tiết tài chính — chỉ hiển thị số tổng hợp.
              </p>
            )}
          </Section>

          {canApproveLarge && (
            <Section title="Hóa đơn cần Chủ sở hữu duyệt">
              {pendingOwner.isPending ? (
                <Loading />
              ) : ownerQueue.length === 0 ? (
                <EmptyState title="Không có hóa đơn chờ duyệt" />
              ) : (
                <SimpleTable
                  rowKey={(r: InvoiceView) => r.id ?? ''}
                  rows={ownerQueue}
                  cols={
                    [
                      { h: 'Mã', c: (r: InvoiceView) => r.id?.slice(0, 8) },
                      { h: 'Đối tượng', c: (r: InvoiceView) => r.investor_name ?? r.paid_by ?? '—' },
                      { h: 'Số tiền', c: (r: InvoiceView) => fmtMoney(r.amount) },
                      {
                        h: 'Thao tác',
                        c: (r: InvoiceView) => (
                          <div className="flex gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={approve.isPending}
                              onClick={() =>
                                approve.mutate(
                                  { id: r.id! },
                                  {
                                    onSuccess: () => {
                                      toast.success('Đã duyệt hóa đơn');
                                      invalidateInvoices();
                                    },
                                    onError: (e) => toast.error(getErrorMessage(e)),
                                  },
                                )
                              }
                            >
                              Duyệt
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => setRejecting(r)}>
                              Từ chối
                            </Button>
                          </div>
                        ),
                      },
                    ] as never
                  }
                />
              )}
            </Section>
          )}

          {hasSalaryView && (
            <Section title="Lương & ngân sách">
              <div className="flex flex-wrap gap-2 text-sm">
                {canAccessUserPage(user, 'payroll') && (
                  <Button asChild variant="outline">
                    <Link to="/payroll">Bảng lương & bảo hiểm nhân viên</Link>
                  </Button>
                )}
                {canAccessUserPage(user, 'budgets') && (
                  <Button asChild variant="outline">
                    <Link to="/budgets">Ngân sách & dự toán năm</Link>
                  </Button>
                )}
                {canAccessUserPage(user, 'finance-reports') && (
                  <Button asChild variant="outline">
                    <Link to="/finance-reports">Báo cáo tài chính tổng hợp</Link>
                  </Button>
                )}
              </div>
            </Section>
          )}
        </>
      )}

      {tab === 'quality' && (
        <Section title="Chất lượng đào tạo">
          {quality.isPending ? (
            <Loading />
          ) : quality.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(quality.error)}
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Tile
                  label="Đạt lần đầu"
                  value={fmtPct(q?.attempts?.first_attempt_pass_rate)}
                  sub={`${q?.attempts?.first_attempt_pass ?? 0}/${q?.attempts?.first_attempt_denom ?? 0} lượt đầu`}
                />
                <Tile
                  label="Chỉ tiêu đạt"
                  value={
                    q?.targets?.first_attempt_pass_target == null
                      ? 'Chưa cấu hình'
                      : fmtPct(q.targets.first_attempt_pass_target)
                  }
                  sub="Ngưỡng chỉ tiêu chất lượng trung tâm"
                />
                <Tile
                  label="Hài lòng TB"
                  value={q?.satisfaction?.avg_score == null ? '—' : `${q.satisfaction.avg_score.toFixed(2)}/5`}
                  sub={`${q?.satisfaction?.responded ?? 0}/${q?.satisfaction?.surveyed ?? 0} phản hồi`}
                />
                <Tile
                  label="GV dưới chỉ tiêu"
                  value={q?.targets_configured ? String(belowTarget.length) : '—'}
                  sub={q?.targets_configured ? undefined : 'Chưa cấu hình chỉ tiêu — không xếp GV'}
                />
              </div>
              {q?.targets_configured && belowTarget.length > 0 && (
                <SimpleTable
                  rowKey={(r: { instructor_id?: string }) => r.instructor_id ?? ''}
                  rows={belowTarget}
                  cols={
                    [
                      { h: 'Giáo viên', c: (r: { instructor_name?: string }) => r.instructor_name },
                      {
                        h: 'Đạt lần đầu',
                        c: (r: { first_attempt_pass_rate?: number | null; first_attempt_pass?: number; first_attempt_denom?: number }) =>
                          `${fmtPct(r.first_attempt_pass_rate)} (${r.first_attempt_pass ?? 0}/${r.first_attempt_denom ?? 0})`,
                      },
                    ] as never
                  }
                />
              )}
            </>
          )}
        </Section>
      )}

      <FormDialog
        open={!!rejecting}
        onOpenChange={(o) => !o && setRejecting(null)}
        title="Từ chối hóa đơn"
        description={`Hóa đơn ${rejecting?.id?.slice(0, 8) ?? ''} — ${fmtMoney(rejecting?.amount)}`}
      >
        <Field label="Lý do từ chối" required>
          <Input
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Lý do…"
          />
        </Field>
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="outline" onClick={() => setRejecting(null)}>
            Huỷ
          </Button>
          <Button
            disabled={reject.isPending}
            onClick={() =>
              reject.mutate(
                { id: rejecting!.id!, data: { reason: reason || undefined } },
                {
                  onSuccess: () => {
                    toast.success('Đã từ chối hóa đơn');
                    setRejecting(null);
                    setReason('');
                    invalidateInvoices();
                  },
                  onError: (e) => toast.error(getErrorMessage(e)),
                },
              )
            }
          >
            Từ chối
          </Button>
        </div>
      </FormDialog>
    </div>
  );
}

/* ================= INVESTOR — Nhóm của tôi ================= */

/** Phần lẻ chuyển khóa sau của NĐT trong 1 khóa — tổng
 * quota_allocations.next_remainder (đã scope về nhóm mình). */
function QuotaRemainderCell({ courseId }: { courseId?: string }) {
  const allocs = useListQuotaAllocations(courseId ?? '', {
    query: { enabled: !!courseId },
  });
  if (!courseId) return <>—</>;
  if (allocs.isPending) return <span className="text-muted-foreground">…</span>;
  if (allocs.isError) return <>—</>;
  const sum = (allocs.data?.data ?? []).reduce((a, r) => a + (r.next_remainder ?? 0), 0);
  return <>{sum}</>;
}

interface VehicleAlert {
  plate?: string;
  kind: string;
  detail: string;
}

/** Cảnh báo xe của nhóm — hết hạn / sắp hết hạn (≤30 ngày) giấy phép tập lái,
 * đăng kiểm, bảo hiểm hoặc hợp đồng thuê. Tính từ danh sách xe đã scope. */
function vehicleAlerts(
  vehicles: {
    plate_number?: string;
    permit_expires_at?: string | null;
    inspection_expires_at?: string | null;
    insurance_expires_at?: string | null;
    rental_expires_at?: string | null;
  }[],
): VehicleAlert[] {
  const out: VehicleAlert[] = [];
  for (const v of vehicles) {
    for (const [kind, iso] of [
      ['Giấy phép tập lái', v.permit_expires_at],
      ['Đăng kiểm', v.inspection_expires_at],
      ['Bảo hiểm', v.insurance_expires_at],
      ['Hợp đồng thuê', v.rental_expires_at],
    ] as const) {
      const d = daysUntil(iso);
      if (d === null) continue;
      if (d < 0)
        out.push({ plate: v.plate_number, kind, detail: `đã hết hạn (${fmtDate(iso)})` });
      else if (d <= 30)
        out.push({ plate: v.plate_number, kind, detail: `còn ${d} ngày (${fmtDate(iso)})` });
    }
  }
  return out;
}

/** HV của nhóm ở kỳ sát hạch gần nhất (HDSD §19.2) — sessions/
 * candidates đã scope-filter theo investor_id ở BE. */
function MyGroupLatestExam() {
  const sessions = useListExamSessions({
    session_type: 'OFFICIAL_EXAM',
    per_page: 50,
    sort: 'exam_date',
    order: 'desc',
  });
  // Kỳ gần nhất = kỳ có ngày thi muộn nhất đã/đang diễn ra; nếu chỉ
  // có kỳ sắp tới thì lấy kỳ sớm nhất trong tương lai.
  const session = useMemo(() => {
    const list = sessions.data?.data ?? [];
    if (!list.length) return undefined;
    const today = new Date().toISOString().slice(0, 10);
    const past = list.filter((s) => (s.exam_date ?? '') <= today);
    return past[0] ?? list[list.length - 1];
  }, [sessions.data]);
  const candidates = useListExamCandidates(session?.id ?? '', {
    query: { enabled: !!session?.id },
  });

  if (sessions.isPending) return <Loading />;
  if (sessions.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {getErrorMessage(sessions.error)}
      </p>
    );
  if (!session) return <EmptyState title="Chưa có kỳ sát hạch" />;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        Kỳ gần nhất: <b>{session.code ?? session.name ?? ''}</b> —{' '}
        {fmtDate(session.exam_date)}
        {session.location ? ` · ${session.location}` : ''}
      </p>
      <SimpleTable
        rowKey={(c: ExamCandidateView) => c.id ?? ''}
        rows={(candidates.data?.data ?? []) as ExamCandidateView[]}
        cols={
          [
            { h: 'SBD', c: (c: ExamCandidateView) => c.sbd ?? '—' },
            { h: 'Học viên', c: (c: ExamCandidateView) => `${c.student_code ?? ''} ${c.full_name ?? ''}` },
            { h: 'Phần thi', c: (c: ExamCandidateView) => fmtExamParts(c.exam_parts) || '—' },
            {
              h: 'Kết quả',
              c: (c: ExamCandidateView) =>
                c.result_status
                  ? (EXAM_RESULT_LABELS[c.result_status] ?? c.result_status)
                  : 'Chờ kết quả',
            },
            {
              h: 'Lệ phí',
              c: (c: ExamCandidateView) =>
                `${fmtMoney(c.fee_paid)}/${fmtMoney(c.fee_amount)}`,
            },
          ] as never
        }
      />
    </div>
  );
}

export function MyGroupPage() {
  const user = useAuthStore((s) => s.user);
  const invId = user?.linked_entity_id ?? '';
  const overview = useGetInvestorOverview(invId, { query: { enabled: !!invId } });
  const vehicles = useListInvestorVehicles(invId, undefined, { query: { enabled: !!invId } });
  const instructors = useListInvestorInstructors(invId, undefined, { query: { enabled: !!invId } });
  const me = useDashboardMe();
  const dash = me.data?.data as InvestorDashboard | undefined;
  const o = overview.data?.data;
  const alerts = useMemo(() => vehicleAlerts(vehicles.data?.data ?? []), [vehicles.data]);
  const [tab, setTab] = useState<'overview' | 'submissions' | 'students' | 'resources'>('overview');

  if (!invId) {
    return <EmptyState title="Tài khoản chưa liên kết nhà đầu tư" />;
  }
  return (
    <div className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <h1>Nhóm của tôi</h1>
          <p>
            {o?.code ?? ''} {o?.full_name ?? ''} · chỉ thấy dữ liệu của nhóm mình
          </p>
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          label="Xe"
          value={String(o?.vehicles_total ?? dash?.vehicles?.vehicles_total ?? '—')}
          sub={`Còn hạn giấy phép ${o?.vehicles_permit_valid ?? '—'} · hết hạn ${o?.vehicles_permit_expired ?? '—'}`}
        />
        <Tile
          label="Giáo viên đang dạy"
          value={String(o?.instructors_active ?? '—')}
          sub={`Tổng giáo viên ${o?.instructors_total ?? '—'}`}
        />
        <Tile
          label="Điểm lưu lượng"
          value={String(o?.quota_points ?? '—')}
          sub={`Phần lẻ chuyển khóa ${o?.carryover_quota ?? '—'}`}
        />
        <Tile
          label="Công nợ phiếu nộp"
          value={fmtMoney(dash?.submissions_outstanding)}
        />
      </div>

      <Tabs
        label="Phân hệ nhóm nhà đầu tư"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'overview', label: 'Lưu lượng & Sát hạch' },
          { value: 'submissions', label: `Phiếu nộp hồ sơ${dash?.submissions != null ? ` (${dash.submissions})` : ''}` },
          { value: 'students', label: `Học viên của nhóm${dash?.students != null ? ` (${dash.students})` : ''}` },
          { value: 'resources', label: 'Xe & Giáo viên' },
        ]}
      />

      {tab === 'overview' && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Lưu lượng các khoá">
              <SimpleTable
                rowKey={(r: { course_id?: string }) => r.course_id ?? ''}
                rows={dash?.quota ?? []}
                cols={
                  [
                    { h: 'Khóa', c: (r: { course_code?: string }) => r.course_code },
                    {
                      h: 'Được nộp',
                      c: (r: { allocated_slots?: number }) => r.allocated_slots ?? 0,
                    },
                    { h: 'Đã nộp', c: (r: { submitted_slots?: number }) => r.submitted_slots ?? 0 },
                    {
                      h: 'Còn lại',
                      c: (r: { allocated_slots?: number; submitted_slots?: number }) =>
                        Math.max(0, (r.allocated_slots ?? 0) - (r.submitted_slots ?? 0)),
                    },
                    { h: 'Phần lẻ chuyển khóa sau', c: (r: { course_id?: string }) => <QuotaRemainderCell courseId={r.course_id} /> },
                  ] as never
                }
              />
            </Section>

            <PortalCard title="Cảnh báo">
              <div className="grid grid-cols-2 gap-3">
                <Tile label="Xe sắp hết hạn" value={String(o?.alerts_expiring_vehicles ?? '—')} />
                <Tile
                  label="Chứng chỉ GV sắp hết hạn"
                  value={String(o?.alerts_expiring_certs ?? '—')}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Theo dõi hạn giấy phép tập lái, đăng kiểm, bảo hiểm xe và chứng chỉ giáo viên thuộc nhóm.
              </p>
            </PortalCard>
          </div>
          {alerts.length > 0 && (
            <Section title="Cảnh báo xe">
              <ul className="space-y-2">
                {alerts.map((a, i) => (
                  <li key={i} role="alert" className="rounded border bg-card p-2.5 text-sm">
                    Xe {a.plate} — {a.kind} {a.detail}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Học viên thuộc nhóm ở kỳ sát hạch gần nhất">
            <MyGroupLatestExam />
          </Section>
        </>
      )}

      {tab === 'submissions' && (
        <Section title="Phiếu nộp hồ sơ">
          <p className="text-sm text-muted-foreground">
            Số phiếu {dash?.submissions ?? '—'} · Còn phải thu{' '}
            {fmtMoney(dash?.submissions_outstanding)}
          </p>
          <ScopedSubmissions key={invId} investorId={invId} quota={dash?.quota ?? []} />
        </Section>
      )}

      {tab === 'students' && (
        <Section title="Học viên của nhóm">
          <p className="text-sm text-muted-foreground">
            Học viên {dash?.students ?? '—'} · Ghi danh {dash?.enrollments ?? '—'}
          </p>
          <ScopedStudents key={invId} scope={{ role: 'INVESTOR', entityId: invId }} />
        </Section>
      )}

      {tab === 'resources' && (
        <div className="space-y-5">
          <Section title="Xe thuộc nhóm">
            <SimpleTable
              rowKey={(v: { id?: string }) => v.id ?? ''}
              rows={vehicles.data?.data ?? []}
              cols={
                [
                  { h: 'Biển số', c: (v: { plate_number?: string }) => v.plate_number },
                  { h: 'Hạng', c: (v: { license_class?: string }) => v.license_class },
                  {
                    h: 'Hạn giấy phép',
                    c: (v: { permit_expires_at?: string }) => fmtDate(v.permit_expires_at),
                  },
                  {
                    h: 'Hạn đăng kiểm',
                    c: (v: { inspection_expires_at?: string }) => fmtDate(v.inspection_expires_at),
                  },
                  {
                    h: 'Hạn hợp đồng',
                    c: (v: { rental_expires_at?: string }) => fmtDate(v.rental_expires_at),
                  },
                  {
                    h: 'Hạn bảo hiểm',
                    c: (v: { insurance_expires_at?: string }) => fmtDate(v.insurance_expires_at),
                  },
                  {
                    h: 'Trạng thái',
                    c: (v: { status?: string }) =>
                      v.status ? (PORTAL_VEHICLE_STATUS_LABELS[v.status] ?? v.status) : '—',
                  },
                ] as never
              }
            />
          </Section>

          <Section title="Giáo viên thuộc nhóm">
            <SimpleTable
              rowKey={(i: { id?: string }) => i.id ?? ''}
              rows={instructors.data?.data ?? []}
              cols={
                [
                  { h: 'Mã', c: (i: { code?: string }) => i.code },
                  { h: 'Họ tên', c: (i: { full_name?: string }) => i.full_name },
                  {
                    h: 'Hạn chứng chỉ',
                    c: (i: { cert_expires_at?: string }) => fmtDate(i.cert_expires_at),
                  },
                  {
                    h: 'Trạng thái',
                    c: (i: { status?: string }) =>
                      i.status ? (PORTAL_INSTRUCTOR_STATUS_LABELS[i.status] ?? i.status) : '—',
                  },
                ] as never
              }
            />
          </Section>
        </div>
      )}

      {!!overview.isError && (
        <div role="alert" className="rounded-md border p-4 text-sm text-destructive">
          {getErrorMessage(overview.error)}
        </div>
      )}
    </div>
  );
}

/* ================= TEACHER — Cổng giáo viên ================= */

const SCHEDULE_TYPE_LABEL: Record<string, string> = {
  THEORY: 'Lý thuyết',
  CABIN: 'Cabin',
  DAT: 'DAT',
  PRACTICE_YARD: 'Tập sân',
  OTHER: 'Khác',
};

function ScheduleRows({ items }: { items: Schedule[] }) {
  return (
    <SimpleTable
      rowKey={(s: Schedule) => s.id ?? ''}
      rows={items}
      cols={
        [
          {
            h: 'Thời gian',
            c: (s: Schedule) => `${fmtDateTime(s.start_at)}${s.end_at ? ` → ${fmtDateTime(s.end_at)}` : ''}`,
          },
          {
            h: 'Loại',
            c: (s: Schedule) => SCHEDULE_TYPE_LABEL[s.schedule_type ?? ''] ?? s.schedule_type,
          },
          { h: 'HV', c: (s: Schedule) => s.participants?.length ?? '—' },
        ] as never
      }
    />
  );
}

function DocRows({ docs }: { docs: Document[] }) {
  return (
    <SimpleTable
      rowKey={(d: Document) => d.id ?? ''}
      rows={docs}
      cols={
        [
          { h: 'Tài liệu', c: (d: Document) => d.title },
          { h: 'Loại', c: (d: Document) => CATEGORY_LABELS[d.category ?? ''] ?? d.category },
          { h: 'Khóa', c: (d: Document) => d.course_code ?? 'Dùng chung' },
          {
            h: 'Thao tác',
            c: (d: Document) => (
              <Button
                variant="ghost"
                size="icon"
                className="ops-row-action"
                title={`Tải ${d.title}`}
                aria-label={`Tải ${d.title}`}
                onClick={async () => {
                  try {
                    if (!d.id) throw new Error('Không xác định được tài liệu');
                    const res = await downloadDocument(d.id);
                    if (!res.data?.url) throw new Error('Không lấy được liên kết tải');
                    window.open(res.data.url, '_blank', 'noopener');
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              >
                <Download size={15} />
              </Button>
            ),
          },
        ] as never
      }
    />
  );
}

/** Đăng ký giờ tập sân trong phạm vi GV — instructor_id = chính mình,
 * khóa lấy từ lịch dạy (GV không có course:read), HV theo scope. */
function TeacherYardSection({
  studentName,
  courseLabelMap,
}: {
  studentName: Map<string, string>;
  courseLabelMap: Map<string, string>;
}) {
  const user = useAuthStore((s) => s.user);
  const schedules = useListSchedules({ per_page: 100 });
  const bookings = useListYardBookings({ per_page: 10 });
  const create = useCreateYardBooking();
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<YardBookingView | null>(null);
  const [courseId, setCourseId] = useState('');
  const [date, setDate] = useState('');
  const [shift, setShift] = useState<CreateYardBookingRequestShift>('SANG');
  const [hours, setHours] = useState('1');
  const [enrollIds, setEnrollIds] = useState<Set<string>>(new Set());
  const enrollments = useListEnrollments(
    { per_page: 100, ...(courseId ? { course_id: courseId } : {}) },
    { query: { enabled: !!courseId } },
  );
  const courseIds = useMemo(() => {
    const m = new Map<string, string>(courseLabelMap);
    for (const b of bookings.data?.data ?? [])
      if (b.course_id) m.set(b.course_id, b.course_code || m.get(b.course_id) || b.course_id.slice(0, 8));
    for (const s of schedules.data?.data ?? [])
      if (s.course_id && !m.has(s.course_id)) m.set(s.course_id, s.course_id.slice(0, 8));
    return [...m.entries()];
  }, [schedules.data, bookings.data, courseLabelMap]);
  const toggle = (id: string) =>
    setEnrollIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const submit = async () => {
    const h = Number(hours);
    if (!courseId || !date || !enrollIds.size || !user?.linked_entity_id) {
      toast.error('Chọn khóa, ngày và ít nhất 1 học viên');
      return;
    }
    if (!Number.isFinite(h) || h < 0.5 || h > 24 || enrollIds.size > 50) {
      toast.error('Số giờ phải từ 0,5 đến 24 và tối đa 50 học viên.');
      return;
    }
    if (create.isPending || enrollments.isError || enrollments.isPending) return;
    try {
      await create.mutateAsync({
        data: {
          course_id: courseId,
          instructor_id: user.linked_entity_id,
          date,
          shift,
          hours: h,
          enrollment_ids: [...enrollIds],
        },
      });
      toast.success('Đã đăng ký giờ tập sân');
      setOpen(false);
      setEnrollIds(new Set());
      bookings.refetch();
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };
  return (
    <Section title="Giờ tập sân">
      <div className="flex justify-end">
        <Can permission="yard:book">
          <Button onClick={() => setOpen(true)}>Đăng ký giờ tập sân</Button>
        </Can>
      </div>
      {bookings.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(bookings.error)}
        </p>
      ) : (
        <SimpleTable
          rowKey={(b: YardBookingView) => b.schedule_id ?? ''}
          rows={bookings.data?.data ?? []}
          cols={
            [
              { h: 'Ngày', c: (b: YardBookingView) => fmtDate(b.start_at) },
              {
                h: 'Khóa',
                c: (b: YardBookingView) =>
                  b.course_code ?? (b.course_id ? courseLabelMap.get(b.course_id) : undefined) ?? '—',
              },
              {
                h: 'Ca',
                c: (b: YardBookingView) => SHIFT_LABELS[b.shift ?? ''] ?? b.shift ?? '—',
              },
              { h: 'Giờ', c: (b: YardBookingView) => b.hours ?? '—' },
              {
                h: 'HV',
                c: (b: YardBookingView) => b.participants?.length ?? 0,
              },
              {
                h: 'Thu phí',
                c: (b: YardBookingView) => {
                  const exp = (b.participants ?? []).reduce((a, p) => a + (p.expected ?? 0), 0);
                  const col = (b.participants ?? []).reduce((a, p) => a + (p.collected ?? 0), 0);
                  return `${fmtMoney(col)} / ${fmtMoney(exp)}`;
                },
              },
              {
                h: 'Thao tác',
                c: (b: YardBookingView) => (
                  <Button variant="outline" size="sm" onClick={() => setDetail(b)}>
                    Thu hộ / Nộp
                  </Button>
                ),
              },
            ] as never
          }
        />
      )}
      <YardDetailDialog booking={detail} onClose={() => setDetail(null)} />
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        pending={create.isPending}
        title="Đăng ký giờ tập sân"
        description="Đăng ký cho chính mình — đơn giá từ biểu phí cấu hình; thiếu cấu hình hệ thống báo lỗi, không tự đặt giá."
      >
        <div className="grid gap-3 p-1 sm:grid-cols-2">
          <Field label="Khóa học" required>
            <Select
              aria-label="Khóa học"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setEnrollIds(new Set());
              }}
            >
              <option value="">— Chọn khóa —</option>
              {courseIds.map(([id, code]) => (
                <option key={id} value={id}>
                  {code}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày" required>
            <input
              type="date"
              aria-label="Ngày tập"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Ca" required>
            <Select
              aria-label="Ca"
              value={shift}
              onChange={(e) => setShift(e.target.value === 'CHIEU' ? 'CHIEU' : 'SANG')}
            >
              <option value="SANG">Sáng</option>
              <option value="CHIEU">Chiều</option>
            </Select>
          </Field>
          <Field label="Số giờ" required>
            <input
              type="number"
              aria-label="Số giờ"
              min={0.5}
              max={24}
              step={0.5}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium">Học viên tham gia</p>
            <div className="max-h-44 space-y-1 overflow-y-auto rounded border p-2">
              {(enrollments.data?.data ?? []).map((e) => (
                <label key={e.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={enrollIds.has(e.id!)}
                    onChange={() => toggle(e.id!)}
                  />
                  {studentName.get(e.student_id ?? '') ?? e.id?.slice(0, 8)} —{' '}
                  {workflowStepLabel(e.workflow_step)}
                </label>
              ))}
              {courseId && !enrollments.isPending && !enrollments.data?.data?.length && (
                <p className="text-xs text-muted-foreground">
                  Không có học viên trong phạm vi phụ trách.
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled={create.isPending} onClick={() => setOpen(false)}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            {create.isPending ? 'Đang gửi…' : 'Đăng ký'}
          </Button>
        </div>
      </FormDialog>
    </Section>
  );
}

/** Một HV phụ trách — mở rộng để xem tiến độ Cabin/DAT, tải giấy
 * tờ (camera), in thẻ đi đường trường. BE scope theo instructor_id;
 * GV không sửa tiến độ hay kết quả SH. */
function TeacherStudentRow({
  e,
  studentName,
  courseLabel,
}: {
  e: Enrollment;
  studentName: string;
  courseLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const progress = useGetEnrollmentProgress(e.id ?? '', { query: { enabled: open } });
  const examHist = useExamHistory(e.id ?? '', { query: { enabled: open && !!e.id } });
  const upload = useUploadEnrollmentDocument();
  const [docType, setDocType] = useState('dat_photo');
  const [cardBusy, setCardBusy] = useState(false);
  const canWrite = hasPermission(useAuthStore((s) => s.permissions), 'document:write');
  const pv = progress.data?.data as ProgressView | undefined;
  const p = pv?.progress;
  const attempts = examHist.data?.data ?? [];
  const nextExam = attempts.find((a) => !a.result_status);
  const totalFeeDebt = attempts.reduce(
    (acc, a) => acc + Math.max(0, (a.fee_amount ?? 0) - (a.fee_paid ?? 0)),
    0,
  );

  const loadCardData = async () => {
    if (!e.id) throw new Error('Thiếu mã hồ sơ');
    const res = await certPreview(e.id);
    let photo: string | undefined;
    try {
      photo = (await downloadEnrollmentDocument(e.id, 'portrait')).data?.url;
    } catch {
      photo = undefined;
    }
    return { view: res.data as CertPrintView, photo };
  };

  const printCard = async () => {
    if (!e.id || cardBusy) return;
    setCardBusy(true);
    try {
      const { view, photo } = await loadCardData();
      await printPages(studentCardPageHtml(view, photo));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCardBusy(false);
    }
  };

  const downloadCardPng = async () => {
    if (!e.id || cardBusy) return;
    setCardBusy(true);
    try {
      const { view, photo } = await loadCardData();
      await downloadStudentCardPng(view, photo);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCardBusy(false);
    }
  };

  const onPickFile = async (file: File | null) => {
    if (!file || !e.id) return;
    const vErr = validateUploadFile(file.name, file.size);
    if (vErr) {
      toast.error(vErr);
      return;
    }
    const prepared = await prepareDocumentFile(file);
    if (!prepared || prepared.size > MAX_DOC_SIZE) {
      toast.error('Không đọc được tệp hoặc dung lượng vượt quá 100 MB.');
      return;
    }
    upload.mutate(
      { id: e.id, data: { file: prepared, doc_type: docType } },
      {
        onSuccess: () => {
          toast.success('Đã tải giấy tờ lên');
          void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="rounded-md border">
      <button
        type="button"
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-sm"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1 truncate font-medium">{studentName}</span>
        <span className="text-xs text-muted-foreground">{courseLabel}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
          Bước {e.workflow_step ?? '—'}/9
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t px-3 py-3 text-sm">
          {progress.isPending ? (
            <Loading label="Đang tải tiến độ..." />
          ) : progress.isError ? (
            <p role="alert" className="text-destructive">
              {getErrorMessage(progress.error)}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-5">
              <div>
                <p className="text-xs text-muted-foreground">Lý thuyết</p>
                <p className="font-medium tabular-nums">{p?.theory?.hours ?? 0} giờ</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Cabin</p>
                <p className="font-medium tabular-nums">{p?.cabin?.hours ?? 0} giờ</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">DAT</p>
                <p className="font-medium tabular-nums">
                  {p?.dat?.km ?? 0} km · {p?.dat?.hours ?? 0} giờ
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">DAT ban đêm</p>
                <p className="font-medium tabular-nums">{p?.dat?.night_hours ?? 0} giờ</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">DAT số tự động</p>
                <p className="font-medium tabular-nums">{p?.dat?.auto_hours ?? 0} giờ</p>
              </div>
            </div>
          )}
          {(nextExam || totalFeeDebt > 0) && (
            <div className="flex flex-wrap gap-2 rounded-md bg-muted/40 p-2 text-xs">
              {nextExam && (
                <span>
                  Lượt thi sắp tới: <b>SBD {nextExam.sbd || 'chưa cấp'}</b>
                  {nextExam.exam_parts ? ` (${fmtExamParts(nextExam.exam_parts)})` : ''}
                </span>
              )}
              {totalFeeDebt > 0 && (
                <span className="font-medium text-amber-800">
                  Còn nợ lệ phí thi: {fmtMoney(totalFeeDebt)}
                </span>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <Can permission="exam:read">
              <Button variant="outline" disabled={cardBusy} onClick={printCard}>
                <Printer className="h-4 w-4" />
                {cardBusy ? 'Đang chuẩn bị…' : 'In thẻ HV'}
              </Button>
              <Button variant="outline" disabled={cardBusy} onClick={() => void downloadCardPng()}>
                <Download className="h-4 w-4" />
                Tải thẻ PNG
              </Button>
            </Can>
            {canWrite && (
              <>
                <Select
                  aria-label="Loại giấy tờ"
                  value={docType}
                  onChange={(ev) => setDocType(ev.target.value)}
                  className="w-48"
                >
                  <option value="dat_photo">Hình nhận dạng DAT</option>
                  <option value="portrait">Ảnh chân dung</option>
                  <option value="cccd">Căn cước công dân</option>
                  <option value="health_check">Giấy khám sức khỏe</option>
                  <option value="gplx">GPLX đã có</option>
                  <option value="other">Giấy tờ khác</option>
                </Select>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                  <Upload className="h-4 w-4" />
                  {upload.isPending ? 'Đang tải…' : 'Chụp/tải ảnh'}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    disabled={upload.isPending}
                    onChange={(ev) => {
                      void onPickFile(ev.target.files?.[0] ?? null);
                      ev.target.value = '';
                    }}
                  />
                </label>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function MyTeachingPage() {
  const user = useAuthStore((s) => s.user);
  const instructorId = user?.linked_entity_id ?? '';
  const me = useDashboardMe();
  const dash = me.data?.data as TeacherDashboard | undefined;
  const today = new Date().toISOString().slice(0, 10);
  const schedules = useListSchedules({ per_page: 20, sort: 'start_at', from: today });
  const docs = useListDocuments({ per_page: 10, sort: 'updated_at', order: 'desc' });
  const enrollments = useListEnrollments({ per_page: 50 });
  const students = useListStudents({ per_page: 200 });
  const studentName = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of students.data?.data ?? [])
      if (s.id) m.set(s.id, `${s.code ?? ''} ${s.full_name ?? ''}`.trim());
    return m;
  }, [students.data]);
  const yardBookingsForCourses = useListYardBookings({ per_page: 20 });
  const courseLabelMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of enrollments.data?.data ?? []) {
      if (e.course_id && e.course_code) m.set(e.course_id, e.course_code);
    }
    for (const d of docs.data?.data ?? []) {
      if (d.course_id && d.course_code) m.set(d.course_id, d.course_code);
    }
    for (const b of yardBookingsForCourses.data?.data ?? []) {
      if (b.course_id && b.course_code) m.set(b.course_id, b.course_code);
    }
    return m;
  }, [enrollments.data, docs.data, yardBookingsForCourses.data]);
  const v = dash?.vehicle;
  const exam = dash?.upcoming_exam;
  const permitDays = daysUntil(v?.permit_expires_at);
  const vehicleWarning =
    permitDays !== null && permitDays < 0
      ? 'Giấy phép tập lái đã hết hạn'
      : permitDays !== null && permitDays <= 30
        ? `Giấy phép tập lái còn ${permitDays} ngày`
        : null;

  const [batchPrinting, setBatchPrinting] = useState(false);
  const [tab, setTab] = useState<'progress' | 'schedule' | 'students' | 'yard' | 'docs'>('progress');
  const printAllCards = async () => {
    const list = enrollments.data?.data ?? [];
    if (!list.length || batchPrinting) return;
    setBatchPrinting(true);
    try {
      const htmlPages: string[] = [];
      for (const item of list) {
        if (!item.id) continue;
        try {
          const pv = await certPreview(item.id);
          let photo: string | undefined;
          try {
            photo = (await downloadEnrollmentDocument(item.id, 'portrait')).data?.url;
          } catch {
            photo = undefined;
          }
          if (pv.data) htmlPages.push(studentCardPageHtml(pv.data as CertPrintView, photo));
        } catch {
          // Bỏ qua hồ sơ lỗi lẻ
        }
      }
      if (!htmlPages.length) {
        toast.error('Không tải được dữ liệu thẻ học viên');
        return;
      }
      await printPages(htmlPages.join('\n'));
    } finally {
      setBatchPrinting(false);
    }
  };

  return (
    <PhonePortal>
      <PortalBanner title={user?.full_name ?? user?.username ?? 'Giáo viên'} subtitle="Cổng điều hành giảng dạy" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="HV được phân công" value={String(dash?.assigned_students ?? 0)} />
        <Tile label="Buổi dạy 7 ngày tới" value={String(dash?.upcoming_sessions_7d ?? 0)} />
        <Tile
          label="Xe được phân công"
          value={v?.plate_number ?? '—'}
          sub={
            v
              ? `Hạn GP tập lái ${fmtDate(v.permit_expires_at)}${vehicleWarning ? ` · ${vehicleWarning}` : ''}`
              : 'Chưa phân công xe'
          }
        />
        <Tile
          label="Kỳ sát hạch sắp tới"
          value={exam ? fmtDate(exam.exam_date) : '—'}
          sub={exam ? `${exam.code ?? exam.name ?? ''}${exam.location ? ` · ${exam.location}` : ''}` : 'Chưa có lịch'}
        />
      </div>

      {vehicleWarning && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-900">
          Xe {v?.plate_number}: {vehicleWarning} — báo quản lý trước khi dạy đường trường.
        </p>
      )}

      <Tabs
        label="Phân hệ giảng dạy"
        value={tab}
        onChange={setTab}
        items={[
          {
            value: 'progress',
            label: `Tiến độ & Thẻ HV${(enrollments.data?.data ?? []).length ? ` (${(enrollments.data?.data ?? []).length})` : ''}`,
          },
          {
            value: 'schedule',
            label: `Lịch dạy sắp tới${(schedules.data?.data ?? []).length ? ` (${(schedules.data?.data ?? []).length})` : ''}`,
          },
          { value: 'students', label: 'Danh sách học viên' },
          { value: 'yard', label: 'Giờ tập sân' },
          { value: 'docs', label: 'Tài liệu đào tạo' },
        ]}
      />

      {tab === 'progress' && (
        <Section title="Học viên phụ trách">
          {(enrollments.data?.data ?? []).length > 0 && (
            <div className="flex justify-end">
              <Can permission="exam:read">
                <Button
                  variant="outline"
                  disabled={batchPrinting}
                  onClick={() => void printAllCards()}
                >
                  <Printer className="h-4 w-4" />
                  {batchPrinting
                    ? 'Đang tạo bộ thẻ…'
                    : `In thẻ hàng loạt (${(enrollments.data?.data ?? []).length} HV)`}
                </Button>
              </Can>
            </div>
          )}
          {enrollments.isPending ? (
            <Loading />
          ) : enrollments.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(enrollments.error)}
            </p>
          ) : (enrollments.data?.data ?? []).length === 0 ? (
            <EmptyState title="Chưa có học viên phụ trách" />
          ) : (
            <div className="space-y-2">
              {(enrollments.data?.data ?? []).map((e) => (
                <TeacherStudentRow
                  key={e.id}
                  e={e}
                  studentName={studentName.get(e.student_id ?? '') ?? '—'}
                  courseLabel={
                    e.course_code ??
                    (e.course_id ? courseLabelMap.get(e.course_id) : undefined) ??
                    (e.course_id ? `Khoá #${e.course_id.slice(0, 8)}` : '—')
                  }
                />
              ))}
            </div>
          )}
        </Section>
      )}

      {tab === 'schedule' && (
        <div className="space-y-4">
          <Section title="Lịch dạy sắp tới">
            {schedules.isPending ? (
              <Loading />
            ) : schedules.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(schedules.error)}
              </p>
            ) : (
              <ScheduleRows items={schedules.data?.data ?? []} />
            )}
          </Section>
          <PortalCard title="Xe tập lái và kỳ sát hạch">
            <p className="text-sm text-muted-foreground">
              Thông tin xe, giấy phép và danh sách dự sát hạch của học viên được đồng bộ theo phạm vi phân công của giáo viên.
            </p>
          </PortalCard>
        </div>
      )}

      {tab === 'students' && (
        <Section title="Học viên được phân công">
          <ScopedStudents key={instructorId} scope={{ role: 'TEACHER', entityId: instructorId }} />
        </Section>
      )}

      {tab === 'yard' && <TeacherYardSection studentName={studentName} courseLabelMap={courseLabelMap} />}

      {tab === 'docs' && (
        <Section title="Tài liệu đào tạo">
          {docs.isPending ? (
            <Loading />
          ) : docs.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(docs.error)}
            </p>
          ) : (
            <DocRows docs={docs.data?.data ?? []} />
          )}
        </Section>
      )}
    </PhonePortal>
  );
}

/* ================= STUDENT — Cổng học viên ================= */

const EXAM_PART_LABELS: Record<string, string> = {
  L: 'Lý thuyết',
  MP: 'Mô phỏng',
  H: 'Sa hình',
  D: 'Đường trường',
};
const EXAM_RESULT_LABELS: Record<string, string> = {
  PASS: 'Đạt',
  FAIL: 'Không đạt',
  ABSENT: 'Vắng thi',
  NOT_TAKEN: 'Chưa thi',
  PENDING: 'Chờ kết quả',
};

function ExamAttemptCard({ attempt }: { attempt: ExamCandidateView }) {
  const session = useGetExamSession(attempt.session_id ?? '', {
    query: { enabled: !!attempt.session_id },
  });
  const exam = session.data?.data;
  const amount = attempt.fee_amount;
  const paid = attempt.fee_paid;
  return (
    <article className="space-y-2 rounded-md border p-3 text-sm">
      <p className="font-medium">
        {attempt.session_type === 'GRADUATION' ? 'Xét tốt nghiệp' : 'Sát hạch'} {exam?.code ?? ''} ·
        SBD {attempt.sbd ?? '—'}
      </p>
      {session.isFetching && <p className="text-muted-foreground">Đang tải thông tin kỳ thi...</p>}
      {session.isError && (
        <p role="alert" className="text-destructive">
          {getErrorMessage(session.error)}
        </p>
      )}
      {exam && (
        <p>
          Ngày thi: {fmtDate(exam.exam_date)}{' '}
          {exam.exam_date_2 ? '– ' + fmtDate(exam.exam_date_2) : ''} ·{' '}
          {exam.exam_time ??
            (typeof exam.meta?.exam_time === 'string' ? exam.meta.exam_time : 'Chưa có giờ')}{' '}
          · {exam.location ?? 'Chưa có địa điểm'} ·{' '}
          {exam.status ? (PORTAL_SESSION_STATUS_LABELS[exam.status] ?? exam.status) : '—'}
        </p>
      )}
      <p>
        Nội dung:{' '}
        {attempt.exam_parts
          ?.split(',')
          .map((part) => EXAM_PART_LABELS[part.trim()] ?? part.trim())
          .join(', ') || '—'}
      </p>
      <p>
        Kết quả: {EXAM_RESULT_LABELS[attempt.result_status ?? ''] ?? attempt.result_status ?? '—'}
      </p>
      {Object.entries(attempt.scores ?? {}).map(([part, result]) => (
        <p key={part}>
          {EXAM_PART_LABELS[part] ?? part}: {result.score ?? '—'} ·{' '}
          {EXAM_RESULT_LABELS[result.result ?? ''] ?? result.result ?? '—'}
        </p>
      ))}
      {!!Object.keys(attempt.retained_results ?? {}).length && (
        <div className="rounded border p-2">
          <p className="font-medium">Kết quả được bảo lưu</p>
          {Object.entries(attempt.retained_results ?? {}).map(([part, result]) => (
            <p key={part}>
              {EXAM_PART_LABELS[part] ?? part} ·{' '}
              {EXAM_RESULT_LABELS[result.result ?? ''] ?? result.result ?? '—'} · ghi nhận{' '}
              {fmtDate(result.recorded_at)}
            </p>
          ))}
          <p className="text-xs text-muted-foreground">
            Thời hạn bảo lưu theo cảnh báo chính thức của trung tâm.
          </p>
        </div>
      )}
      <p>
        Lệ phí: {amount == null ? '—' : fmtMoney(amount)} · Đã nộp:{' '}
        {paid == null ? '—' : fmtMoney(paid)} · Còn phải nộp:{' '}
        {amount == null || paid == null ? '—' : fmtMoney(Math.max(0, amount - paid))}
      </p>
    </article>
  );
}

const LEARNER_MISSING_LABELS: Record<string, string> = {
  health_check_date: 'Giấy khám sức khỏe',
  cccd_number: 'Số CCCD',
  documents: 'Giấy tờ hồ sơ đầu vào (ảnh thẻ, bản chụp CCCD, đơn đăng ký)',
  theory: 'Giờ học Lý thuyết',
  cabin: 'Giờ học Cabin mô phỏng',
  dat_km: 'Quãng đường thực hành DAT (km)',
  dat_night: 'Giờ chạy DAT ban đêm',
  dat_auto: 'Giờ chạy xe số tự động',
  practice: 'Thực hành sân tập / đường trường',
};

const STUDENT_LEVEL_ALERT_GROUPS = new Set([
  'ekyc_unverified',
  'c08_violations',
  'cccd_address_changed',
]);

function formatLearnerAlert(
  group: string,
  row: { detail?: string; missing?: string[]; severity?: string; due_date?: string },
): { title: string; detail?: string; guidance: string; tone: 'urgent' | 'warn' | 'info' } {
  const missingRaw = row.missing ?? [];
  const waitingInstructor = missingRaw.includes('instructor_id');
  const learnerMissing = missingRaw
    .filter((k) => k !== 'instructor_id')
    .map((k) => LEARNER_MISSING_LABELS[k] ?? k);

  switch (group) {
    case 'dossier_incomplete': {
      if (learnerMissing.length === 0 && waitingInstructor) {
        return {
          title: 'Đang chờ trung tâm phân công giáo viên hướng dẫn',
          guidance:
            'Hồ sơ của bạn đã được tiếp nhận. Trung tâm đang sắp xếp giáo viên phụ trách trước khi chốt danh sách khóa học.',
          tone: 'info',
        };
      }
      const extraNote = waitingInstructor
        ? ' (đồng thời trung tâm đang chờ phân công giáo viên hướng dẫn)'
        : '';
      return {
        title: 'Hồ sơ đầu vào chưa đầy đủ',
        detail: learnerMissing.length
          ? `Bạn cần bổ sung: ${learnerMissing.join(', ')}${extraNote}.`
          : undefined,
        guidance:
          'Vui lòng nộp bổ sung trực tiếp tại quầy Bộ phận Hồ sơ hoặc gửi qua Giáo viên hướng dẫn để kịp đưa vào danh sách khai giảng.',
        tone: 'warn',
      };
    }
    case 'ekyc_unverified':
      return {
        title: 'Chưa xác thực định danh điện tử (CCCD gắn chip / VNeID)',
        guidance:
          'Vui lòng mang CCCD gắn chip hoặc mở ứng dụng VNeID tại quầy Hồ sơ trung tâm để nhân viên quét xác thực định danh.',
        tone: 'warn',
      };
    case 'health_check_expired':
      return {
        title: 'Giấy khám sức khỏe đã hết hạn',
        detail: row.due_date ? `Ngày khám ghi nhận trước đó: ${fmtDate(row.due_date)}.` : undefined,
        guidance:
          'Vui lòng khám lại sức khỏe người lái xe và nộp giấy khám mới cho trung tâm trước khi đăng ký dự sát hạch.',
        tone: 'urgent',
      };
    case 'c08_violations':
      return {
        title: 'Hồ sơ có cảnh báo tra cứu vi phạm giao thông (C08)',
        guidance:
          'Vui lòng liên hệ Bộ phận Hồ sơ của trung tâm để đối chiếu và hoàn tất xử lý quyết định vi phạm trước kỳ sát hạch.',
        tone: 'urgent',
      };
    case 'cccd_address_changed':
      return {
        title: 'Thông tin địa chỉ trên CCCD có thay đổi',
        guidance:
          'Vui lòng liên hệ Bộ phận Hồ sơ để đối chiếu và cập nhật lại địa chỉ mới khớp với CCCD hiện hành.',
        tone: 'warn',
      };
    case 'progress_below_standard':
      return {
        title: 'Chưa tích lũy đủ định mức giờ học / km thực hành',
        detail: learnerMissing.length
          ? `Các môn còn thiếu định mức: ${learnerMissing.join(', ')}.`
          : undefined,
        guidance:
          'Vui lòng theo dõi lịch học và phối hợp với Giáo viên phụ trách để hoàn thành đủ định mức trước kỳ xét tốt nghiệp.',
        tone: 'warn',
      };
    case 'exam_absent':
      return {
        title: 'Ghi nhận vắng mặt ở kỳ sát hạch gần nhất',
        guidance:
          'Vui lòng liên hệ trung tâm để đăng ký lịch thi lại và hoàn tất lệ phí dự thi theo quy định.',
        tone: 'warn',
      };
    case 'retention_expiring':
      return {
        title: 'Kết quả bảo lưu phần thi sắp hết hiệu lực',
        guidance:
          'Vui lòng liên hệ Bộ phận Hồ sơ để đăng ký dự thi lại các môn còn nợ trước ngày hết hạn bảo lưu 12 tháng.',
        tone: 'urgent',
      };
    case 'retention_expired':
      return {
        title: 'Kết quả bảo lưu phần thi đã hết hạn (quá 12 tháng)',
        guidance:
          'Vui lòng liên hệ trung tâm để được hướng dẫn đăng ký sát hạch lại theo quy định hiện hành.',
        tone: 'urgent',
      };
    default:
      return {
        title: 'Thông báo rà soát hồ sơ từ trung tâm',
        detail: row.detail,
        guidance: 'Vui lòng liên hệ Bộ phận Hồ sơ hoặc Giáo viên phụ trách để được hỗ trợ chi tiết.',
        tone: row.severity === 'GAP' ? 'urgent' : 'warn',
      };
  }
}

function LearnerAlerts() {
  const allowed = useAuthStore((state) => state.permissions.has('alert:read'));
  const alerts = useListStudentAlerts(undefined, { query: { enabled: allowed } });
  if (!allowed) return null;
  if (alerts.isPending) return <Loading />;
  if (alerts.isError)
    return (
      <p role="alert" className="text-destructive text-sm">
        {getErrorMessage(alerts.error)}
      </p>
    );
  const seen = new Set<string>();
  const items: Array<{
    key: string;
    formatted: ReturnType<typeof formatLearnerAlert>;
  }> = [];
  for (const [group, rows] of Object.entries(alerts.data?.data?.groups ?? {})) {
    for (const row of rows ?? []) {
      const dedupKey = STUDENT_LEVEL_ALERT_GROUPS.has(group)
        ? group
        : `${group}:${row.enrollment_id ?? ''}:${row.detail ?? ''}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      items.push({ key: dedupKey, formatted: formatLearnerAlert(group, row) });
    }
  }
  if (!items.length) return <EmptyState title="Chưa có cảnh báo từ trung tâm" />;
  return (
    <div className="space-y-2.5">
      {items.map(({ key, formatted }) => {
        const toneStyles =
          formatted.tone === 'urgent'
            ? 'border-red-200 bg-red-50/70'
            : formatted.tone === 'info'
              ? 'border-emerald-200 bg-emerald-50/50'
              : 'border-amber-200 bg-amber-50/60';
        const badgeStyles =
          formatted.tone === 'urgent'
            ? 'bg-red-100 text-red-800'
            : formatted.tone === 'info'
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-800';
        const badgeLabel =
          formatted.tone === 'urgent'
            ? 'Cần xử lý gấp'
            : formatted.tone === 'info'
              ? 'Trung tâm đang xử lý'
              : 'Việc bạn cần phối hợp';
        return (
          <div key={key} className={`rounded-xl border p-3.5 text-sm ${toneStyles}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-foreground">{formatted.title}</p>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeStyles}`}>
                {badgeLabel}
              </span>
            </div>
            {formatted.detail && (
              <p className="mt-1 text-foreground/90">{formatted.detail}</p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">{formatted.guidance}</p>
          </div>
        );
      })}
    </div>
  );
}

/** Ngày/nơi thi của lượt sắp tới — fetch session của candidate
 * chưa có kết quả (mới nhất trong history). */
function UpcomingExamInfo({ sessionId }: { sessionId: string }) {
  const s = useGetExamSession(sessionId, { query: { enabled: !!sessionId } });
  const d = s.data?.data;
  if (s.isPending) return <span className="text-muted-foreground">đang tải lịch thi…</span>;
  if (s.isError || !d) return <span className="text-muted-foreground">—</span>;
  return (
    <span>
      {fmtDate(d.exam_date)}
      {d.exam_time ? ` ${d.exam_time}` : ''}
      {d.location ? ` · ${d.location}` : ''}
    </span>
  );
}

function addMonthsIso(isoDate?: string | null, months = 12): string | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function EnrollmentCard({
  e,
  courseName,
  defermentMonths = 12,
}: {
  e: Enrollment;
  courseName?: string;
  defermentMonths?: number;
}) {
  const history = useExamHistory(e.id!, { query: { enabled: !!e.id } });
  const progress = useGetEnrollmentProgress(e.id ?? '', { query: { enabled: !!e.id } });
  const dossier = useGetEnrollmentDossierStatus(e.id ?? '', { query: { enabled: !!e.id } });
  const sat = useSetSatisfaction();
  const qc = useQueryClient();
  const [scoreOpen, setScoreOpen] = useState(false);
  const [score, setScore] = useState(e.satisfaction_score ?? 5);
  const attempts = history.data?.data ?? [];
  const pv = progress.data?.data as ProgressView | undefined;
  const p = pv?.progress;
  const gplxInfo = ((e.progress as Record<string, unknown> | undefined)?.gplx_issuance ??
    undefined) as GplxIssuanceInfo | undefined;
  // Lượt sắp tới = candidate mới nhất chưa có kết quả.
  const upcoming = attempts.find((a) => !a.result_status);
  const missingDocs = (dossier.data?.data?.missing_required ?? []).map(
    (k) => PORTAL_DOC_TYPE_LABELS[k] ?? k,
  );
  const retained = upcoming?.retained_results
    ? Object.values(upcoming.retained_results)
    : attempts[0]?.retained_results
      ? Object.values(attempts[0].retained_results)
      : [];
  const progressView = progress.data?.data;
  const feeDebt = attempts.reduce(
    (acc, a) => acc + Math.max(0, (a.fee_amount ?? 0) - (a.fee_paid ?? 0)),
    0,
  );
  const todos: string[] = [];
  if (missingDocs.length > 0) {
    todos.push(`Bổ sung giấy tờ hồ sơ còn thiếu: ${missingDocs.join(', ')}.`);
  }
  if (feeDebt > 0) {
    todos.push(`Hoàn tất lệ phí thi còn thiếu: ${fmtMoney(feeDebt)}.`);
  }
  if (upcoming) {
    todos.push(
      `Chuẩn bị dự thi kỳ sắp tới (SBD: ${upcoming.sbd || 'chờ cấp'}) — mang theo CCCD bản gốc.`,
    );
  }
  if ((e.workflow_step ?? 0) >= 5 && e.satisfaction_score == null) {
    todos.push('Gửi đánh giá mức độ hài lòng khóa học (1–5 sao).');
  }
  if (e.workflow_step === 9 && gplxInfo?.status === 'ISSUED') {
    todos.push(
      `Bằng lái đã được cấp số ${gplxInfo.license_no ?? ''} — liên hệ Trung tâm để nhận bằng.`,
    );
  }
  const [cardTab, setCardTab] = useState<'progress' | 'timeline' | 'exams'>('progress');
  return (
    <article className="space-y-4 rounded-lg border bg-card p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {courseName ?? `Khoá học #${e.course_id?.slice(0, 8) ?? '—'}`}
        </h3>
        <StatusBadge label={`Bước ${e.workflow_step ?? '—'}/9`} tone="muted" />
      </header>

      {todos.length > 0 && (
        <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
          <p className="mb-1 font-semibold">Việc cần làm của bạn:</p>
          <ul className="list-inside list-disc space-y-0.5">
            {todos.map((t, idx) => (
              <li key={idx}>{t}</li>
            ))}
          </ul>
        </div>
      )}

      {e.workflow_step === 9 && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
          <p className="font-semibold">
            Trạng thái cấp phát GPLX:{' '}
            {gplxInfo?.status === 'DELIVERED'
              ? 'Đã bàn giao bằng lái'
              : gplxInfo?.status === 'ISSUED'
                ? 'Đã có số GPLX — chờ nhận bằng'
                : 'Đạt sát hạch — đang chờ Sở cấp GPLX'}
          </p>
          {gplxInfo?.license_no && (
            <p className="mt-0.5 text-xs">
              Số GPLX: <b>{gplxInfo.license_no}</b>
              {gplxInfo.issued_date ? ` · Ngày cấp: ${fmtDate(gplxInfo.issued_date)}` : ''}
              {gplxInfo.delivered_date ? ` · Ngày nhận: ${fmtDate(gplxInfo.delivered_date)}` : ''}
            </p>
          )}
        </div>
      )}

      <Tabs
        label="Chi tiết khóa học"
        value={cardTab}
        onChange={setCardTab}
        items={[
          { value: 'progress', label: 'Tiến độ đào tạo' },
          { value: 'timeline', label: 'Lộ trình 9 bước' },
          {
            value: 'exams',
            label: `Lịch sử thi & Đánh giá${attempts.length ? ` (${attempts.length})` : ''}`,
          },
        ]}
      />

      {cardTab === 'progress' && (
        <div className="space-y-3">
          <div className="grid gap-2 rounded-md border bg-muted/20 p-3 text-sm sm:grid-cols-5">
            <div>
              <p className="text-xs text-muted-foreground">Lý thuyết</p>
              <p className="font-medium tabular-nums">{p?.theory?.hours ?? 0}{pv?.requirements?.theory_hours != null ? ` / ${pv.requirements.theory_hours}` : ''} giờ</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Cabin</p>
              <p className="font-medium tabular-nums">{p?.cabin?.hours ?? 0}{pv?.requirements?.cabin_hours != null ? ` / ${pv.requirements.cabin_hours}` : ''} giờ</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">DAT</p>
              <p className="font-medium tabular-nums">
                {p?.dat?.km ?? 0}{pv?.requirements?.dat_km != null ? ` / ${pv.requirements.dat_km}` : ''} km · {p?.dat?.hours ?? 0} giờ
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">DAT ban đêm</p>
              <p className="font-medium tabular-nums">{p?.dat?.night_hours ?? 0}{pv?.requirements?.dat_night_hours != null ? ` / ${pv.requirements.dat_night_hours}` : ''} giờ</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">DAT số tự động</p>
              <p className="font-medium tabular-nums">{p?.dat?.auto_hours ?? 0}{pv?.requirements?.dat_auto_hours != null ? ` / ${pv.requirements.dat_auto_hours}` : ''} giờ</p>
            </div>
          </div>

          {missingDocs.length > 0 && (
            <p role="alert" className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">
              Giấy tờ còn thiếu: {missingDocs.join(', ')}
            </p>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Tiến độ đào tạo chính thức</p>
            {progress.isPending ? (
              <Loading />
            ) : progress.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(progress.error)}
              </p>
            ) : (
              <>
                <div className="space-y-3">
                  {Object.entries(progressView?.domains ?? {}).map(([key, domain]) => {
                    if (domain.state === 'not_applicable') return null;
                    const km = (domain.required_km ?? 0) > 0;
                    const required = km ? domain.required_km : domain.required_hours;
                    const actual = km ? domain.actual_km : domain.actual_hours;
                    const unit = km ? 'km' : 'giờ';
                    const known =
                      actual != null &&
                      required != null &&
                      required > 0 &&
                      domain.state !== 'config_missing' &&
                      domain.state !== 'data_missing';
                    return (
                      <PortalMetric
                        key={key}
                        label={domainLabel(key)}
                        value={known ? actual + ' / ' + required + ' ' + unit : '— / —'}
                        percent={known ? (actual / required) * 100 : undefined}
                      />
                    );
                  })}
                  <details className="rounded border p-2">
                    <summary className="cursor-pointer text-sm font-medium">
                      Chi tiết định mức và trạng thái
                    </summary>
                    <div className="overflow-x-auto">
                      <DomainsTable domains={progressView?.domains} />
                    </div>
                  </details>
                </div>
                {!!progressView?.missing?.length && (
                  <div className="rounded border p-3 text-sm">
                    <p className="font-medium">Nội dung đào tạo còn thiếu</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {progressView.missing.map((domain) => (
                        <li key={domain}>{domainLabel(domain)}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {!!progressView?.config_missing?.length && (
                  <p className="text-sm text-amber-700">
                    Chưa cấu hình định mức: {progressView.config_missing.map(domainLabel).join(', ')}.
                    Liên hệ trung tâm để kiểm tra.
                  </p>
                )}
              </>
            )}
            <p className="text-xs text-muted-foreground">
              Đối chiếu định mức của khóa học; không thay thế kết quả xét tốt nghiệp.
            </p>
          </div>
        </div>
      )}

      {cardTab === 'timeline' && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Bạn đang ở bước</h4>
          <StageTimeline step={e.workflow_step} />
        </div>
      )}

      {cardTab === 'exams' && (
        <div className="space-y-3">
          {upcoming && (
            <div className="rounded-md border border-blue-200 bg-blue-50 p-2.5 text-sm">
              <span className="font-medium">Kỳ thi sắp tới</span> — SBD{' '}
              <b>{upcoming.sbd ?? 'chưa cấp'}</b>
              {' · '}
              <UpcomingExamInfo sessionId={upcoming.session_id ?? ''} />
              {upcoming.exam_parts ? ` · phần thi: ${fmtExamParts(upcoming.exam_parts)}` : ''}
            </div>
          )}

          {retained.length > 0 && (
            <div className="rounded-md border bg-muted/30 p-2.5 text-xs">
              <p className="font-medium">Kết quả phần thi được bảo lưu ({defermentMonths} tháng):</p>
              <p className="mt-0.5 text-muted-foreground">
                {retained
                  .map((r) => {
                    const exp = addMonthsIso(r.recorded_at, defermentMonths);
                    return `${EXAM_PART_LABELS[r.part ?? ''] ?? r.part} (đạt ${fmtDate(r.recorded_at)}${exp ? ` · hạn bảo lưu ${fmtDate(exp)}` : ''})`;
                  })
                  .join(' · ')}
              </p>
            </div>
          )}

          <div className="space-y-1.5 text-sm">
            <p className="font-medium">Lịch sử sát hạch</p>
            {history.isPending ? (
              <Loading />
            ) : history.isError ? (
              <p role="alert" className="text-destructive">
                {getErrorMessage(history.error)}
              </p>
            ) : (
              !attempts.length && <p className="text-muted-foreground">Chưa có lượt thi.</p>
            )}
            {attempts.map((a, index) => (
              <ExamAttemptCard key={a.id ?? index} attempt={a} />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t pt-3 text-sm">
            <span>
              Đánh giá mức độ hài lòng:{' '}
              <strong>
                {e.satisfaction_score != null ? `${e.satisfaction_score}/5` : 'chưa đánh giá'}
              </strong>
            </span>
            {(e.workflow_step ?? 0) >= 5 ? (
              <Button
                variant="outline"
                onClick={() => {
                  setScore(e.satisfaction_score ?? 5);
                  setScoreOpen(true);
                }}
              >
                {e.satisfaction_score != null ? 'Cập nhật đánh giá' : 'Đánh giá'}
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Đánh giá khi hoàn thành khóa</span>
            )}
            <Button asChild variant="outline">
              <Link to="/practice">Luyện thi thử</Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Luyện thi trên trang công cộng — kết quả làm đề không cộng vào giờ học lý thuyết chính
            thức.
          </p>
        </div>
      )}

      <FormDialog
        open={scoreOpen}
        onOpenChange={setScoreOpen}
        pending={sat.isPending}
        title="Đánh giá mức độ hài lòng"
        description="Chấm điểm từ 1 đến 5 sao cho chất lượng đào tạo của khóa học bạn đang theo học."
      >
        <div className="space-y-3 p-1">
          <Field label="Điểm hài lòng" required>
            <Select
              aria-label="Điểm hài lòng"
              value={score}
              onChange={(ev) => setScore(Number(ev.target.value))}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={sat.isPending} onClick={() => setScoreOpen(false)}>
              Huỷ
            </Button>
            <Button
              disabled={sat.isPending}
              onClick={async () => {
                try {
                  await sat.mutateAsync({ id: e.id!, data: { score } });
                  toast.success('Đã gửi đánh giá');
                  setScoreOpen(false);
                  await qc.invalidateQueries();
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
            >
              Gửi đánh giá
            </Button>
          </div>
        </div>
      </FormDialog>
    </article>
  );
}

export function MyLearningPage({ showLegacyExtras = false }: { showLegacyExtras?: boolean } = {}) {
  const user = useAuthStore((s) => s.user);
  const me = useDashboardMe();
  const dash = me.data?.data as
    | (StudentDashboard & {
        course_code?: string;
        course_name?: string;
        instructor_name?: string;
        instructor_phone?: string;
        center_name?: string;
        center_phone?: string;
        center_address?: string;
        deferment_months?: number;
      })
    | undefined;
  const enrollments = useListEnrollments({ per_page: 20, sort: 'created_at' });
  const schedules = useListSchedules({
    per_page: 10,
    sort: 'start_at',
    from: new Date().toISOString().slice(0, 10),
  });
  const docs = useListDocuments({ per_page: 10, sort: 'updated_at', order: 'desc' }, { query: { enabled: showLegacyExtras } });
  const canCourseRead = useAuthStore((s) => hasPermission(s.permissions, 'course:read'));
  const courses = useListCourses({ per_page: 100 }, { query: { enabled: canCourseRead } });
  const courseName = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of courses.data?.data ?? []) if (c.id) m.set(c.id, c.code ?? c.name ?? '');
    return m;
  }, [courses.data]);
  const [tab, setTab] = useState<'courses' | 'schedule' | 'docs' | 'support'>('courses');

  return (
    <PhonePortal>
      <PortalBanner title={user?.full_name ?? user?.username ?? 'Học viên'} subtitle="Tiến độ của tôi" />
      {showLegacyExtras && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Tile label="Khóa đang học" value={String(dash?.enrollments ?? 0)} />
          <Tile
            label="Tiến độ (bước)"
            value={`${dash?.step_min ?? '—'}–${dash?.step_max ?? '—'}`}
          />
          <Tile label="Lượt thi" value={String(dash?.candidates ?? 0)} />
          <Tile label="Lệ phí" value={fmtMoney(dash?.fee_amount)} />
          <Tile
            label="Còn phải nộp"
            value={fmtMoney(dash?.fee_debt)}
            sub={`Đã nộp ${fmtMoney(dash?.fee_paid)}`}
          />
        </div>
      )}

      <Tabs
        label="Phân hệ học tập"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'courses', label: 'Khóa học & Tiến độ' },
          {
            value: 'schedule',
            label: `Lịch học sắp tới${(schedules.data?.data ?? []).length ? ` (${(schedules.data?.data ?? []).length})` : ''}`,
          },
          ...(showLegacyExtras ? [{ value: 'docs' as const, label: 'Tài liệu khóa học' }] : []),
          { value: 'support', label: 'Cảnh báo & Liên hệ' },
        ]}
      />

      {tab === 'courses' && (
        <Section title="Khóa học của tôi">
          {enrollments.isPending ? (
            <Loading />
          ) : enrollments.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(enrollments.error)}
            </p>
          ) : (enrollments.data?.data ?? []).length ? (
            <div className="space-y-4">
              {(enrollments.data?.data ?? []).map((e) => (
                <EnrollmentCard
                  key={e.id}
                  e={e}
                  courseName={
                    (e.course_code
                      ? `${e.course_code}${e.course_name ? ` — ${e.course_name}` : ''}`
                      : undefined) ||
                    (e.course_id ? courseName.get(e.course_id) : undefined) ||
                    ((enrollments.data?.data ?? []).every((item) => item.course_id === e.course_id) && dash?.course_code
                      ? `${dash.course_code}${dash.course_name ? ` — ${dash.course_name}` : ''}`
                      : undefined)
                  }
                  defermentMonths={dash?.deferment_months ?? 12}
                />
              ))}
            </div>
          ) : (
            <EmptyState title="Chưa có khóa học" />
          )}
        </Section>
      )}

      {tab === 'schedule' && (
        <Section title="Lịch học sắp tới">
          {schedules.isPending ? (
            <Loading />
          ) : schedules.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(schedules.error)}
            </p>
          ) : (
            <ScheduleRows items={schedules.data?.data ?? []} />
          )}
        </Section>
      )}

      {tab === 'docs' && showLegacyExtras && (
        <>
          <Section title="Tài liệu khóa học">
            {docs.isPending ? (
              <Loading />
            ) : docs.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(docs.error)}
              </p>
            ) : (
              <DocRows docs={docs.data?.data ?? []} />
            )}
          </Section>
          {docs.data?.data?.some((d) => d.category === 'REGULATION') && (
            <p className="text-xs text-muted-foreground">
              <LegalStatusBadge status="UNVERIFIED" /> Văn bản chưa xác nhận chỉ mang tính tham khảo.
            </p>
          )}
        </>
      )}

      {tab === 'support' && (
        <div className="space-y-5">
          <Section title="Việc cần làm và cảnh báo">
            <LearnerAlerts />
          </Section>
          <Section title="Liên hệ Giáo viên & Trung tâm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border bg-card p-4 text-sm">
                <p className="text-xs text-muted-foreground">Giáo viên phụ trách</p>
                <p className="mt-1 font-semibold">{dash?.instructor_name || 'Đang phân công'}</p>
                {dash?.instructor_phone ? (
                  <a
                    href={`tel:${dash.instructor_phone}`}
                    className="mt-1 inline-block text-xs font-medium text-primary hover:underline"
                  >
                    Điện thoại / Zalo: {dash.instructor_phone}
                  </a>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">Chưa cập nhật số điện thoại</p>
                )}
              </div>
              <div className="rounded-lg border bg-card p-4 text-sm">
                <p className="text-xs text-muted-foreground">Trung tâm đào tạo</p>
                <p className="mt-1 font-semibold">
                  {dash?.center_name || 'Trung tâm Đào tạo & Sát hạch Lái xe'}
                </p>
                {dash?.center_phone && (
                  <a
                    href={`tel:${dash.center_phone}`}
                    className="mt-1 inline-block text-xs font-medium text-primary hover:underline"
                  >
                    Hotline hỗ trợ: {dash.center_phone}
                  </a>
                )}
                {dash?.center_address && (
                  <p className="mt-0.5 text-xs text-muted-foreground">{dash.center_address}</p>
                )}
              </div>
            </div>
          </Section>
        </div>
      )}
    </PhonePortal>
  );
}