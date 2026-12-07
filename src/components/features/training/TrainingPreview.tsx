import { lazy, Suspense, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Users,
  GraduationCap,
  BookOpen,
  LayoutDashboard,
  Workflow as WorkflowIcon,
  CarFront,
  ClipboardCheck,
  UserRoundCheck,
  ChartNoAxesColumnIncreasing,
  CalendarDays,
  FileText,
  Settings2,
  History,
  ListChecks,
  Wallet,
  Building2,
  ArrowUpRight,
  Info,
  CircleCheck,
  Clock3,
  Plus,
  LogOut,
  UserRound,
  ShieldCheck,
  FolderOpen,
  FileCheck,
  FileSpreadsheet,
  BadgeCheck,
  CalendarClock,
  Receipt,
  type LucideIcon,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  aggregateBlockedFor,
  canAccessPage,
  hasPermission,
  PAGE_ROLE_EXCLUDE,
  resolvePermissions,
  ROLE_LABELS,
} from '@/auth/permissions';
import {
  useGetResourceAlerts,
  useListStudentAlerts,
} from '@/api/endpoints/alerts/alerts';
import { useListFinancialAlerts } from '@/api/endpoints/finance/finance';
import { realPages } from '@/lib/real-pages';
import { cn } from '@/lib/utils';
import { useTrainingSnapshot, useTrainingActions, useTrainingQuery } from './use-training';
import {
  AccountsPage,
  ReportOnePage,
  RelatedLinks,
  BatchWorkflowPage,
  CertificatePage,
} from './OperationsViews';
// Real (API-backed) pages are code-split per module so the admin shell
// doesn't ship every screen in one chunk (BC-07 §14 — bundle 538 kB
// trước tách). Mock/demo pages stay static: demo needs them upfront.
const AlertsPage = lazy(() => import('@/components/features/admin/AlertsPage'));
const AllocationPage = lazy(() => import('@/components/features/admin/AllocationPage'));
const CoursesPage = lazy(() => import('@/components/features/admin/CoursesPage'));
const InvestorsPage = lazy(() => import('@/components/features/admin/InvestorsPage'));
const InstructorsPage = lazy(() => import('@/components/features/admin/InstructorsPage'));
const SettingsPage = lazy(() => import('@/components/features/admin/SettingsPage'));
const StudentsPage = lazy(() => import('@/components/features/admin/StudentsPage'));
const SchedulesPage = lazy(() => import('@/components/features/admin/SchedulesPage'));
const UsersPage = lazy(() => import('@/components/features/admin/UsersPage'));
const VehiclesPage = lazy(() => import('@/components/features/admin/VehiclesPage'));
const AuditLogPage = lazy(() =>
  import('../admin/OperationsPages').then((m) => ({ default: m.AuditLogPage })),
);
const InspectionsPage = lazy(() =>
  import('../admin/OperationsPages').then((m) => ({ default: m.InspectionsPage })),
);
const ViolationsPage = lazy(() =>
  import('../admin/OperationsPages').then((m) => ({ default: m.ViolationsPage })),
);
const ExamSessionsPage = lazy(() =>
  import('@/components/features/admin/ExamsPages').then((m) => ({
    default: m.ExamSessionsPage,
  })),
);
const CertificatesPage = lazy(() =>
  import('@/components/features/admin/GraduationPages').then((m) => ({
    default: m.CertificatesPage,
  })),
);
const GraduationEligibilityPage = lazy(() =>
  import('@/components/features/admin/GraduationPages').then((m) => ({
    default: m.GraduationEligibilityPage,
  })),
);
const GraduationResultsPage = lazy(() =>
  import('@/components/features/admin/GraduationPages').then((m) => ({
    default: m.GraduationResultsPage,
  })),
);
const Report2Page = lazy(() =>
  import('@/components/features/admin/GraduationPages').then((m) => ({
    default: m.Report2Page,
  })),
);
const WorkflowPage = lazy(() =>
  import('@/components/features/admin/WorkflowPage').then((m) => ({
    default: m.WorkflowPage,
  })),
);
const InvoicesPage = lazy(() =>
  import('@/components/features/admin/BillingPages').then((m) => ({
    default: m.InvoicesPage,
  })),
);
const SubmissionsPage = lazy(() =>
  import('@/components/features/admin/BillingPages').then((m) => ({
    default: m.SubmissionsPage,
  })),
);
const YardBookingsPage = lazy(() =>
  import('@/components/features/admin/BillingPages').then((m) => ({
    default: m.YardBookingsPage,
  })),
);
const FinanceAlertsPage = lazy(() =>
  import('@/components/features/admin/FinancePages').then((m) => ({
    default: m.FinanceAlertsPage,
  })),
);
const FinanceOverviewPage = lazy(() =>
  import('@/components/features/admin/FinancePages').then((m) => ({
    default: m.FinanceOverviewPage,
  })),
);
const OverviewPage = lazy(() =>
  import('@/components/features/admin/FinancePages').then((m) => ({
    default: m.OverviewPage,
  })),
);
const ReconcilePage = lazy(() =>
  import('@/components/features/admin/FinancePages').then((m) => ({
    default: m.ReconcilePage,
  })),
);
const TransactionsPage = lazy(() =>
  import('@/components/features/admin/FinancePages').then((m) => ({
    default: m.TransactionsPage,
  })),
);
const DocumentsPage = lazy(() =>
  import('@/components/features/admin/DocumentsPages').then((m) => ({
    default: m.DocumentsPage,
  })),
);
const EvaluationsPage = lazy(() =>
  import('@/components/features/admin/DocumentsPages').then((m) => ({
    default: m.EvaluationsPage,
  })),
);
const QualityDashboardPage = lazy(() =>
  import('@/components/features/admin/DocumentsPages').then((m) => ({
    default: m.QualityDashboardPage,
  })),
);
const RegulationsPage = lazy(() =>
  import('@/components/features/admin/DocumentsPages').then((m) => ({
    default: m.RegulationsPage,
  })),
);
const MyCenterPage = lazy(() =>
  import('@/components/features/admin/PortalPages').then((m) => ({
    default: m.MyCenterPage,
  })),
);
const MyGroupPage = lazy(() =>
  import('@/components/features/admin/PortalPages').then((m) => ({
    default: m.MyGroupPage,
  })),
);
const MyLearningPage = lazy(() =>
  import('@/components/features/admin/PortalPages').then((m) => ({
    default: m.MyLearningPage,
  })),
);
const MyTeachingPage = lazy(() =>
  import('@/components/features/admin/PortalPages').then((m) => ({
    default: m.MyTeachingPage,
  })),
);
import { toast } from 'sonner';
import { MODULES, NAV_GROUPS, PAGE_MODULE_KEYS } from './modules';
import {
  allocationForCourse,
  getAlerts,
  investorPoints,
  trainingReady,
  STAGES,
  HANG,
  DEFAULT_PROGRAM,
  localDate,
} from './domain';
import RecordPage from './RecordPage';
import { AdminShell } from '@/components/layout/AdminShell';
import { adminPagePath, appRoutes } from '@/configs/app-routes';
import { useLogout } from '@/hooks/use-auth';
import { useAuthStore } from '@/stores/auth';
import { usePreviewStore } from './preview-store';
import { UserRole } from '@/api/models';
type PageLink = (page: string) => string;
const panel = 'rounded-lg border bg-card p-4 sm:p-5';
const navIcons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  workflow: WorkflowIcon,
  alerts: AlertTriangle,
  investors: Building2,
  vehicles: CarFront,
  inspections: ClipboardCheck,
  teachers: UserRoundCheck,
  allocation: ChartNoAxesColumnIncreasing,
  courses: BookOpen,
  students: Users,
  cabins: CalendarDays,
  dat: CarFront,
  graduation: GraduationCap,
  exams: ListChecks,
  expenses: Wallet,
  settings: Settings2,
  audit: History,
  roadmap: FileText,
  accounts: ShieldCheck,
  report1: FileSpreadsheet,
  report2: FileSpreadsheet,
  certificates: BadgeCheck,
  'graduation-sessions': CalendarClock,
  'graduation-results': FileCheck,
  candidates: ListChecks,
  submissions: Receipt,
  finance: Wallet,
  transactions: BookOpen,
  reconcile: FileCheck,
  'finance-alerts': AlertTriangle,
  documents: FolderOpen,
  regulations: FileText,
  evaluations: ClipboardCheck,
  quality: ChartNoAxesColumnIncreasing,
  violations: AlertTriangle,
  'yard-bookings': CalendarDays,
};
function Overview({ path }: { path: PageLink }) {
  const { records, settings, audit } = useTrainingSnapshot();
  const alerts = getAlerts(records, localDate(), settings.warningDays);
  const points = records.investors.reduce(
    (n, i) => n + investorPoints(records, i.id, localDate(), settings.factors),
    0,
  );
  const total = records.students.length,
    bad = alerts.filter((a) => a.level === 'bad').length;
  const cards = [
    {
      label: 'Học viên',
      value: total,
      page: 'students',
      icon: Users,
      sub: 'Tổng số hồ sơ tiếp nhận',
      tone: '',
    },
    {
      label: 'Khoá học',
      value: records.courses.length,
      page: 'courses',
      icon: BookOpen,
      sub: records.courses.filter((c) => c.values.status === 'Đang học').length + ' khoá đang học',
      tone: '',
    },
    {
      label: 'Xe tập lái',
      value: records.vehicles.length,
      page: 'vehicles',
      icon: CarFront,
      sub: 'Tổng phương tiện quản lý',
      tone: 'green',
    },
    {
      label: 'Giáo viên',
      value: records.teachers.length,
      page: 'teachers',
      icon: UserRoundCheck,
      sub:
        records.teachers.filter((t) => t.values.status === 'Đang dạy').length +
        ' giáo viên đang dạy',
      tone: 'green',
    },
    {
      label: 'Điểm lưu lượng',
      value: points,
      page: 'allocation',
      icon: ChartNoAxesColumnIncreasing,
      sub: 'Theo điều kiện xe và giáo viên',
      tone: '',
    },
    {
      label: 'Việc cần xử lý',
      value: alerts.length,
      page: 'alerts',
      icon: AlertTriangle,
      sub: bad + ' cảnh báo quá hạn',
      tone: 'amber',
    },
  ];
  return (
    <div className="ops-dashboard">
      <div className="ops-page-heading">
        <div>
          <h1>Tổng quan điều hành</h1>
          <p>Theo dõi hồ sơ, nguồn lực và tiến độ đào tạo của trung tâm.</p>
        </div>
        <div className="ops-heading-actions">
          <span className="ops-date">
            <CalendarDays size={15} />
            {new Date().toLocaleDateString('vi-VN')}
          </span>
          <Button asChild>
            <Link to={path('students')}>
              <Plus size={16} />
              Hồ sơ học viên
            </Link>
          </Button>
        </div>
      </div>
      <div className="ops-kpi-grid">
        {cards.map((c) => (
          <Link to={path(c.page)} key={c.page} className="ops-kpi">
            <div className="ops-kpi-top">
              <span className={cn('ops-kpi-icon', c.tone)}>
                <c.icon size={20} />
              </span>
              <ArrowUpRight size={17} />
            </div>
            <div>
              <p className="ops-kpi-label">{c.label}</p>
              <p className="ops-kpi-value">{c.value.toLocaleString('vi-VN')}</p>
              <p className="ops-kpi-sub">{c.sub}</p>
            </div>
          </Link>
        ))}
      </div>
      <div className="ops-two-col">
        <section className="ops-panel">
          <header className="ops-panel-head">
            <div>
              <h2>Tiến độ đào tạo</h2>
              <p>Phân bố học viên theo 9 bước nghiệp vụ</p>
            </div>
            <Link className="ops-panel-link" to={path('workflow')}>
              Quy trình <ArrowRight size={14} />
            </Link>
          </header>
          <div className="ops-panel-body">
            <div className="ops-stage-summary">
              <strong>{total}</strong> hồ sơ đang được quản lý
            </div>
            {STAGES.map((stage, i) => {
              const count = records.students.filter((s) => s.values.stage === stage).length;
              return (
                <div className="ops-stage-row" key={stage}>
                  <span className="ops-stage-index">{String(i + 1).padStart(2, '0')}</span>
                  <span className="ops-stage-label">{stage}</span>
                  <span
                    className="ops-stage-track"
                    role="progressbar"
                    aria-label={stage}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(total, 1)}
                    aria-valuenow={count}
                  >
                    <i style={{ width: (total ? (100 * count) / total : 0) + '%' }} />
                  </span>
                  <b>{count}</b>
                </div>
              );
            })}
          </div>
        </section>
        <section className="ops-panel">
          <header className="ops-panel-head">
            <div>
              <h2>Cảnh báo cần xử lý</h2>
              <p>Hồ sơ và giấy tờ đến hạn</p>
            </div>
            <Link className="ops-panel-link" to={path('alerts')}>
              Tất cả <ArrowRight size={14} />
            </Link>
          </header>
          <div className="ops-panel-body">
            <div className="ops-alert-summary">
              <div>
                <strong>{bad}</strong>
                <span>Quá hạn</span>
              </div>
              <div>
                <strong>{alerts.length - bad}</strong>
                <span>Cần lưu ý</span>
              </div>
            </div>
            {alerts.length ? (
              [...alerts]
                .sort((a, b) => Number(b.level === 'bad') - Number(a.level === 'bad'))
                .slice(0, 5)
                .map((a, i) => (
                  <Link to={path(a.page)} key={i} className="ops-alert-row">
                    <AlertTriangle
                      size={17}
                      className={a.level === 'bad' ? 'text-red-600' : 'text-amber-600'}
                    />
                    <div>
                      <strong>{a.label}</strong>
                      <p>{a.detail}</p>
                    </div>
                  </Link>
                ))
            ) : (
              <div className="ops-empty">
                <CircleCheck size={30} />
                <strong>Chưa có cảnh báo</strong>
                <span>
                  {total || records.vehicles.length || records.teachers.length
                    ? 'Không có cảnh báo từ dữ liệu hiện tại.'
                    : 'Cảnh báo sẽ xuất hiện khi có dữ liệu hồ sơ, xe hoặc giáo viên.'}
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
      <div className="ops-two-col">
        <section className="ops-panel">
          <header className="ops-panel-head">
            <div>
              <h2>Thiết lập và nhập liệu</h2>
              <p>Thứ tự khởi tạo dữ liệu của trung tâm</p>
            </div>
          </header>
          <div className="ops-panel-body ops-setup-list">
            {[
              'settings',
              'investors',
              'vehicles',
              'teachers',
              'courses',
              'allocation',
              'students',
            ].map((p, i) => (
              <Link className="ops-setup-link" to={path(p)} key={p}>
                <span className="ops-step-num">{String(i + 1).padStart(2, '0')}</span>
                <span>{NAV_GROUPS.flatMap((g) => g.items).find((item) => item[0] === p)?.[1]}</span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </section>
        <section className="ops-panel">
          <header className="ops-panel-head">
            <div>
              <h2>Hoạt động gần đây</h2>
              <p>Nhật ký trong phiên xem thử</p>
            </div>
            <Link className="ops-panel-link" to={path('audit')}>
              Nhật ký <ArrowRight size={14} />
            </Link>
          </header>
          <div className="ops-panel-body">
            {audit.length ? (
              audit.slice(0, 5).map((a) => (
                <div className="ops-activity-row" key={a.id}>
                  <Clock3 size={17} />
                  <div>
                    <strong>
                      {a.action} · {MODULES.find((m) => m.key === a.module)?.title || a.module}
                    </strong>
                    <small>{new Date(a.time).toLocaleString('vi-VN')}</small>
                  </div>
                </div>
              ))
            ) : (
              <div className="ops-empty">
                <History size={29} />
                <strong>Chưa có hoạt động</strong>
                <span>Các thao tác thêm, sửa, xoá sẽ được ghi nhận tại đây.</span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
function Alerts({ path }: { path: PageLink }) {
  const { records, settings } = useTrainingSnapshot();
  const alerts = getAlerts(records, localDate(), settings.warningDays);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Cảnh báo</h1>
      <div className={panel}>
        {alerts.length ? (
          alerts.map((a, i) => (
            <Link
              to={path(a.page)}
              key={i}
              className="flex items-start gap-3 border-b py-3 last:border-none"
            >
              <AlertTriangle
                className={cn(
                  'mt-1 h-5 w-5 shrink-0',
                  a.level === 'bad' ? 'text-destructive' : 'text-amber-600',
                )}
              />
              <div>
                <p className="font-medium">{a.label}</p>
                <p className="text-sm text-muted-foreground">{a.detail}</p>
              </div>
            </Link>
          ))
        ) : (
          <EmptyState title="Không có cảnh báo" />
        )}
      </div>
    </div>
  );
}
function Allocation() {
  const { records, settings, allocations } = useTrainingSnapshot();
  const mutation = useTrainingActions();
  const [courseId, setCourseId] = useState('');
  const [confirm, setConfirm] = useState(false);
  const course = records.courses.find((c) => c.id === courseId);
  const locked = allocations[courseId];
  const rows = course
    ? allocationForCourse(records, course, allocations, localDate(), settings.factors)
    : [];
  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Phân bổ lưu lượng</h1>
          <p>
            Điểm từ giáo viên thực hành và xe còn hạn; chốt phân bổ và chuyển phần lẻ theo mục 10.
          </p>
        </div>
        <Button
          disabled={!course || !!locked || !rows.some((r) => r.points > 0) || mutation.isPending}
          onClick={() => setConfirm(true)}
        >
          {locked ? 'Đã chốt' : 'Chốt phân bổ'}
        </Button>
      </header>
      <div className={panel}>
        <label className="text-sm">
          Khoá học
          <select
            className="mt-2 block h-10 w-full max-w-md rounded-md border px-3"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
          >
            <option value="">Chọn khoá</option>
            {records.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.values.name}
                {allocations[c.id] ? ' – đã chốt' : ''}
              </option>
            ))}
          </select>
        </label>
        {course && (
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <span>
              Số học viên kế hoạch: <b>{course.values.capacity}</b>
            </span>
            <span>
              Lưu lượng được phép: <b>{settings.allowed}</b>
            </span>
            <span className={cn('ops-status', locked ? 'good' : 'warn')}>
              {locked ? 'Đã chốt ' + new Date(locked.lockedAt).toLocaleString('vi-VN') : 'Dự kiến'}
            </span>
          </div>
        )}
      </div>
      <div className="ops-data-table">
        <div className="ops-table-scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Nhà đầu tư',
                  'Điểm',
                  'Số tính ra',
                  'Phần lẻ trước',
                  'Được nộp',
                  'Đã nộp',
                  'Còn lại',
                  'Phần lẻ sau',
                ].map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {[
                    r.name,
                    r.points,
                    r.adjusted.toFixed(2),
                    r.carry.toFixed(2),
                    r.granted,
                    r.submitted,
                    r.granted - r.submitted,
                    r.nextCarry.toFixed(2),
                  ].map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <EmptyState title="Chọn khoá và nhập dữ liệu nhà đầu tư" />}
      </div>
      <p className="text-xs text-muted-foreground">
        Chốt trong bộ nhớ demo, chưa có khóa giao dịch đồng thời trên BE. Công thức làm tròn cần
        khách hàng xác nhận.
      </p>
      <ConfirmDialog
        className="ops-record-dialog"
        open={confirm}
        onOpenChange={setConfirm}
        title="Chốt phân bổ và chuyển phần lẻ?"
        description="Lưu suất được nộp của từng nhà đầu tư cho khoá này và cập nhật phần lẻ sang khoá tiếp theo. Chỉ áp dụng trong phiên thử nghiệm."
        pending={mutation.isPending}
        onConfirm={async () => {
          try {
            await mutation.mutateAsync({ type: 'lockAllocation', courseId });
            setConfirm(false);
            toast.success('Đã chốt phân bổ mẫu');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Không thể chốt');
          }
        }}
      />
    </div>
  );
}
function Workflow({ path }: { path: PageLink }) {
  const records = useTrainingSnapshot().records;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Quy trình khoá học</h1>
      <p className="text-sm text-muted-foreground">
        Theo dõi theo bước được ghi nhận trong hồ sơ. Chưa tự động chuyển trạng thái từ hệ thống sát
        hạch.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {STAGES.map((stage, i) => (
          <div key={stage} className={panel}>
            <span className="text-xs font-semibold text-primary">BƯỚC {i + 1}</span>
            <h2 className="mt-2 font-medium">{stage}</h2>
            <p className="mt-2 text-2xl font-semibold">
              {records.students.filter((s) => s.values.stage === stage).length}
            </p>
            <Link to={path('students')} className="mt-2 block text-sm text-primary">
              Xem hồ sơ học viên
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
function Graduation() {
  const records = useTrainingSnapshot().records;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Xét tốt nghiệp</h1>
      <p className="text-sm text-muted-foreground">
        Đối chiếu điều kiện lý thuyết, cabin, km DAT, giờ ban đêm và số tự động theo cấu hình mẫu
        của source cũ. Đây chỉ là kiểm tra tiến độ, chưa phải kết quả tốt nghiệp.
      </p>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted">
            <tr>
              {[
                'Học viên',
                'Khoá',
                'Lý thuyết',
                'Cabin',
                'Km DAT',
                'Ban đêm',
                'Số tự động',
                'Điều kiện',
              ].map((c) => (
                <th key={c} className="whitespace-nowrap p-3">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.students.map((s) => {
              const c = records.courses.find((x) => x.id === s.values.course);
              const p = DEFAULT_PROGRAM[c?.values.hang as keyof typeof DEFAULT_PROGRAM];
              const ready = trainingReady(s, c);
              return (
                <tr className="border-t" key={s.id}>
                  <td className="p-3">{s.values.name}</td>
                  <td className="p-3">{c?.values.name}</td>
                  {['lt', 'cabin', 'km', 'night', 'automatic'].map((k) => (
                    <td className="whitespace-nowrap p-3" key={k}>
                      {s.values[k] || 0} / {p?.[k as keyof typeof p] ?? '—'}
                    </td>
                  ))}
                  <td
                    className={cn('p-3 font-medium', ready ? 'text-green-700' : 'text-amber-700')}
                  >
                    {ready ? 'Đủ tiến độ' : 'Chưa đủ'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!records.students.length && <EmptyState />}
      </div>
    </div>
  );
}
function Settings() {
  const { settings } = useTrainingSnapshot();
  const mutation = useTrainingActions();
  const [value, setValue] = useState(settings);
  const [saved, setSaved] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Cài đặt</h1>
      <form
        className={cn(panel, 'max-w-2xl space-y-4')}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await mutation.mutateAsync({ type: 'settings', value });
            setSaved(true);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Không lưu được cài đặt');
          }
        }}
      >
        <h2 className="font-semibold">Lưu lượng và cảnh báo</h2>
        <label className="block space-y-1 text-sm">
          Lưu lượng được phép
          <Input
            type="number"
            min={0}
            required
            value={value.allowed}
            onChange={(e) => {
              setSaved(false);
              setValue({ ...value, allowed: Number(e.target.value) });
            }}
          />
        </label>
        <label className="block space-y-1 text-sm">
          Số ngày cảnh báo trước hạn
          <Input
            type="number"
            min={0}
            required
            value={value.warningDays}
            onChange={(e) => {
              setSaved(false);
              setValue({ ...value, warningDays: Number(e.target.value) });
            }}
          />
        </label>
        {HANG.map((h) => (
          <label className="block space-y-1 text-sm" key={h}>
            Học viên trên mỗi giáo viên thực hành – {h}
            <Input
              type="number"
              min={0}
              required
              value={value.factors[h]}
              onChange={(e) => {
                setSaved(false);
                setValue({ ...value, factors: { ...value.factors, [h]: Number(e.target.value) } });
              }}
            />
          </label>
        ))}
        <Button type="submit" disabled={mutation.isPending}>
          Lưu cài đặt thử nghiệm
        </Button>
        {saved && (
          <p role="status" className="text-sm text-green-700">
            Đã lưu.
          </p>
        )}
      </form>
      {/* ORM-011 (HDSD tr.10) — Khôi phục dữ liệu minh hoạ: chỉ thay
        bộ hồ sơ giả lập trong localStorage key riêng dtlx360-demo-v1.
        Không gọi API thật, không đụng auth storage, /practice,
        database hay phiên đăng nhập thật; giữ nguyên vai trò demo. */}
      <div className={cn(panel, 'max-w-2xl space-y-3')}>
        <h2 className="font-semibold">Dữ liệu minh hoạ</h2>
        <p className="text-sm text-muted-foreground">
          Khôi phục bộ hồ sơ mẫu hư cấu của bản xem thử. Thao tác chỉ thay đổi dữ liệu giả
          lập lưu trong trình duyệt này — không gọi máy chủ, không ảnh hưởng tài khoản thật
          hay dữ liệu luyện thi.
        </p>
        <Button variant="outline" onClick={() => setRestoreOpen(true)}>
          Khôi phục dữ liệu minh hoạ
        </Button>
        <ConfirmDialog
          className="ops-record-dialog"
          open={restoreOpen}
          onOpenChange={setRestoreOpen}
          title="Khôi phục dữ liệu minh hoạ?"
          description="Mọi thay đổi đã nhập trong bản xem thử sẽ bị thay bằng bộ hồ sơ mẫu hư cấu. Vai trò đang chọn được giữ nguyên. Chỉ tác động dữ liệu giả lập trong trình duyệt — không gọi máy chủ, không xoá phiên đăng nhập hay dữ liệu luyện thi."
          pending={mutation.isPending}
          onConfirm={async () => {
            try {
              await mutation.mutateAsync({ type: 'sample' });
              setRestoreOpen(false);
              toast.success('Đã khôi phục dữ liệu minh hoạ');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Không thực hiện được');
            }
          }}
        />
      </div>
      <div className={panel}>
        <h2 className="font-semibold">Chương trình đào tạo (tham chiếu source cũ)</h2>
        <p className="mt-1 text-sm text-muted-foreground">Chưa hỗ trợ chỉnh sửa các ngưỡng này.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {HANG.map((h) => (
            <div className="rounded-md border p-3 text-sm" key={h}>
              <b>{h}</b>
              <p>Lý thuyết: {DEFAULT_PROGRAM[h].lt} giờ</p>
              <p>Cabin: {DEFAULT_PROGRAM[h].cabin} giờ</p>
              <p>DAT: {DEFAULT_PROGRAM[h].km} km</p>
              <p>Ban đêm: {DEFAULT_PROGRAM[h].night} giờ</p>
              <p>Số tự động: {DEFAULT_PROGRAM[h].automatic} giờ</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Audit() {
  const audit = useTrainingSnapshot().audit;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Nhật ký thử nghiệm</h1>
      <p className="text-sm text-muted-foreground">
        Nhật ký phiên xem thử, không thay thế audit log backend.
      </p>
      <div className={panel}>
        {audit.length ? (
          audit.map((a) => (
            <div key={a.id} className="border-b py-3 text-sm">
              <b>
                {a.action} · {MODULES.find((m) => m.key === a.module)?.title || a.module}
              </b>
              <p className="text-muted-foreground">{new Date(a.time).toLocaleString('vi-VN')}</p>
            </div>
          ))
        ) : (
          <EmptyState />
        )}
      </div>
    </div>
  );
}
function Roadmap() {
  return (
    <div className="space-y-4">
      <h1>Phạm vi cần hoàn thiện</h1>
      <div className={panel}>
        <p className="mb-4 text-sm text-muted-foreground">
          Trạng thái sau Business Correction 07 — toàn bộ trang vận hành trong chế độ thật đã
          chạy trên API (không còn mock dữ liệu nghiệp vụ). Các mục dưới đây chờ xác nhận
          nghiệp vụ hoặc cấu hình — không phải lỗi triển khai.
        </p>
        {[
          'Gate nghiệp vụ G1–G4 chưa xác nhận: định mức/hệ số lưu lượng, template file import chính thức (LMS/BA GPS/C08), biểu phí đầy đủ và ngưỡng chất lượng — hệ thống hiển thị "chưa cấu hình" thay vì giả lập giá trị.',
          'Đơn giá tập sân (practice_yard.unit_price) chưa cấu hình trên DEV — đăng ký giờ tập sân trả CONFIGURATION_REQUIRED đúng thiết kế.',
          'Reversal/hoàn tiền và payments table — chờ quy tắc nghiệp vụ được phê duyệt (BRP-C3/C10).',
          'Biểu mẫu chính thức Báo cáo 1/2, chứng chỉ, thẻ học viên do Sở ban hành — chờ mẫu để render đúng.',
          'Tích hợp ngoài phạm vi hiện tại: VNeID/eKYC thật, BA GPS trực tuyến, cổng thanh toán — chưa có hợp đồng/quyết định kỹ thuật.',
          'Xem chi tiết: docs/BUSINESS_PENDING.md.',
        ].map((x) => (
          <p key={x} className="border-b py-3 text-sm last:border-none">
            {x}
          </p>
        ))}
      </div>
    </div>
  );
}
export default function TrainingAdmin({ demoMode = false }: { demoMode?: boolean }) {
  const path: PageLink = (page) => adminPagePath(page, demoMode);
  const navigate = useNavigate();
  const { page: routePage = 'overview' } = useParams();
  // HDSD §2.2 (ORM-129/135/136) — demo chọn vai trò bất kỳ, đổi vai
  // trò trên thanh trên; dữ liệu persist localStorage (key riêng);
  // menu lọc theo quyền vai trò đã chọn, không gọi API thật.
  const demoRole = usePreviewStore((s) => s.demoRole);
  const setDemoRole = usePreviewStore((s) => s.setDemoRole);
  const [resetOpen, setResetOpen] = useState(false);
  const query = useTrainingQuery();
  const mutation = useTrainingActions();
  const [sampleOpen, setSampleOpen] = useState(false);
  async function reset(sample = false) {
    try {
      await mutation.mutateAsync({ type: sample ? 'sample' : 'reset' });
      setResetOpen(false);
      setSampleOpen(false);
      toast.success(sample ? 'Đã nạp dữ liệu mẫu' : 'Đã đặt lại dữ liệu');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thực hiện được');
    }
  }
  const logout = useLogout();
  const user = useAuthStore((s) => s.user);
  const permissions = useAuthStore((s) => s.permissions);
  const { records, settings } = useTrainingSnapshot();
  const alertCount = getAlerts(records, localDate(), settings.warningDays).length;
  // §10 (HDSD Hình 1) — badge số cảnh báo cạnh menu lấy từ API thật
  // (đã scope theo quyền); không hardcode, không tải row-level chỉ
  // để đếm — endpoints trả summary/counts sẵn. Tắt trong demo mode
  // (demo không gọi API thật).
  const canAlertRead = hasPermission(permissions, 'alert:read');
  const alertQueriesOn = canAlertRead && !demoMode;
  const studentAlerts = useListStudentAlerts(undefined, {
    query: { enabled: alertQueriesOn },
  });
  const resourceAlerts = useGetResourceAlerts({ query: { enabled: alertQueriesOn } });
  const finAlerts = useListFinancialAlerts({ query: { enabled: alertQueriesOn } });
  const dossierAlertCount =
    Object.values(studentAlerts.data?.data?.summary ?? {}).reduce((a, n) => a + n, 0) +
    Object.values(resourceAlerts.data?.data?.counts ?? {}).reduce((a, n) => a + n, 0);
  const financeAlertCount = (finAlerts.data?.data ?? []).length;
  // BC-06 portals — vai trò NĐT/GV/HV đáp xuống trang chủ portal của mình
  // thay vì overview tổng hợp (vốn 403/không phù hợp scope).
  const PORTAL_HOME: Record<string, string> = {
    // A04 §5 — OWNER đáp xuống trang tổng hợp riêng (số aggregate,
    // không row-level) thay vì 'overview' dùng chung.
    OWNER: 'my-center',
    INVESTOR: 'my-group',
    TEACHER: 'my-teaching',
    STUDENT: 'my-learning',
  };
  // Portal pages chỉ hiển thị cho đúng vai trò — không chỉ theo permission.
  const PORTAL_ROLE: Record<string, string> = {
    'my-center': 'OWNER',
    'my-group': 'INVESTOR',
    'my-teaching': 'TEACHER',
    'my-learning': 'STUDENT',
  };
  // [BUG-07 + A03 §9] OWNER = scope AggregateOnly — mọi endpoint
  // tài chính row-level trả 403 trừ khi OWNER giữ quyền mở rộng
  // tương ứng (aggregateBlockedFor); số liệu tổng hợp vẫn xem ở
  // 'finance'.
  // Demo: vai trò hiệu lực = demoRole (menu lọc theo quyền vai trò
  // đó — §2.2); thật: user đăng nhập.
  const effectiveRole = demoMode ? demoRole : user?.role;
  const effectivePerms = demoMode
    ? resolvePermissions(demoRole ?? undefined, [])
    : permissions;
  const pageAccessible = (id: string) =>
    canAccessPage(effectivePerms, id) &&
    !(effectiveRole === 'OWNER' && aggregateBlockedFor(effectivePerms, id)) &&
    (!PORTAL_ROLE[id] || PORTAL_ROLE[id] === effectiveRole) &&
    !(effectiveRole != null && PAGE_ROLE_EXCLUDE[id]?.includes(effectiveRole));
  const page =
    routePage === 'overview' && effectiveRole && PORTAL_HOME[effectiveRole]
      ? PORTAL_HOME[effectiveRole]
      : routePage;
  const module = MODULES.find((m) => m.key === (PAGE_MODULE_KEYS[page] || page));
  // Mock-backed screens still respect the backend permission set —
  // a page the role cannot access renders the forbidden view. Demo
  // không bypass quyền — vai trò demo đã chọn quyết định menu/trang.
  const pageAllowed = pageAccessible(page);
  // Phase-2 API-backed screens replace the mock views outside demo mode.
  const pageIsReal = realPages(demoMode).has(page);
  const apiOnly = (
    <EmptyState title="Phân hệ chỉ có trên bản API thật — không có dữ liệu demo cho mục này" />
  );
  const views: Record<string, React.ReactNode> = {
    overview: pageIsReal ? <OverviewPage path={path} /> : <Overview path={path} />,
    alerts: pageIsReal ? <AlertsPage /> : <Alerts path={path} />,
    allocation: pageIsReal ? <AllocationPage /> : <Allocation />,
    workflow: pageIsReal ? <WorkflowPage path={path} /> : <Workflow path={path} />,
    graduation: pageIsReal ? <GraduationEligibilityPage /> : <Graduation />,
    settings: pageIsReal ? <SettingsPage /> : <Settings />,
    audit: pageIsReal ? <AuditLogPage /> : <Audit />,
    // inspections/violations: khi pageIsReal dùng trang API; demo
    // mode rơi về RecordPage mock qua nhánh `module && !pageIsReal`.
    inspections: <InspectionsPage />,
    violations: <ViolationsPage />,
    roadmap: <Roadmap />,
    quality: pageIsReal ? <QualityDashboardPage /> : apiOnly,
    documents: <DocumentsPage />,
    regulations: <RegulationsPage />,
    evaluations: <EvaluationsPage />,
    'my-center': pageIsReal ? <MyCenterPage /> : apiOnly,
    'my-group': pageIsReal ? <MyGroupPage /> : apiOnly,
    'my-teaching': pageIsReal ? <MyTeachingPage /> : apiOnly,
    'my-learning': pageIsReal ? <MyLearningPage /> : apiOnly,
    // API-backed module pages — reached only when pageIsReal (non-demo),
    // otherwise the mock module dispatch below handles them.
    accounts: <UsersPage />,
    investors: <InvestorsPage />,
    vehicles: <VehiclesPage />,
    teachers: <InstructorsPage />,
    courses: <CoursesPage />,
    students: <StudentsPage />,
    report1: pageIsReal ? <CoursesPage /> : apiOnly,
    cabins: <SchedulesPage type="CABIN" />,
    dat: <SchedulesPage type="DAT" />,
    'graduation-sessions': <ExamSessionsPage type="GRADUATION" />,
    'graduation-results': <GraduationResultsPage />,
    report2: pageIsReal ? <Report2Page /> : apiOnly,
    certificates: <CertificatesPage />,
    exams: <ExamSessionsPage type="OFFICIAL_EXAM" />,
    candidates: <ExamSessionsPage type="OFFICIAL_EXAM" />,
    // Trang chỉ có bản API thật — demo không có dữ liệu mock tương
    // ứng nên hiển thị placeholder thay vì gọi API thật.
    finance: pageIsReal ? (
      <FinanceOverviewPage path={path} />
    ) : (
      apiOnly
    ),
    submissions: <SubmissionsPage />,
    expenses: <InvoicesPage />,
    transactions: pageIsReal ? (
      <TransactionsPage />
    ) : (
      apiOnly
    ),
    reconcile: pageIsReal ? <ReconcilePage /> : apiOnly,
    'finance-alerts': pageIsReal ? (
      <FinanceAlertsPage path={path} />
    ) : (
      apiOnly
    ),
    'yard-bookings': <YardBookingsPage />,
  };
  const current = NAV_GROUPS.find((g) => g.items.some((i) => i[0] === page));
  const title = current?.items.find((i) => i[0] === page)?.[1] || 'Phân hệ';
  const groups = NAV_GROUPS.map((g) => ({
    title: g.title,
    items: g.items
      .filter(([id]) => pageAccessible(id))
      .map(([id, label]) => ({
        id,
        label,
        to: path(id),
        icon: navIcons[id] || FileText,
        // Badge cảnh báo cạnh menu — API thật khi trang real; mock
        // count chỉ còn ý nghĩa trong demo mode (không gọi API).
        count:
          id === 'alerts'
            ? realPages(demoMode).has('alerts')
              ? dossierAlertCount
              : alertCount
            : id === 'finance-alerts' && realPages(demoMode).has('finance-alerts')
              ? financeAlertCount
              : undefined,
      })),
  })).filter((g) => g.items.length > 0);
  const displayName = user?.full_name || user?.username;
  const roleLabel = effectiveRole ? ROLE_LABELS[effectiveRole] : undefined;
  // HDSD §2.2 — bản xem thử bắt chọn vai trò trước khi vào.
  if (demoMode && !demoRole) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-4 p-6">
        <h1 className="text-xl font-semibold">Xem thử DTLX 360</h1>
        <p className="text-center text-sm text-muted-foreground">
          Chọn vai trò bất kỳ rồi bấm Vào — dữ liệu minh hoạ lưu trong trình
          duyệt, không gọi máy chủ thật. Không nhập dữ liệu thật của học viên.
        </p>
        <div className="grid w-full gap-2 sm:grid-cols-2">
          {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
            <Button
              key={r}
              variant="outline"
              className="justify-start"
              onClick={() => setDemoRole(r)}
            >
              {ROLE_LABELS[r]}
            </Button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <>
      <AdminShell
        groups={groups}
        home={path('overview')}
        title={title}
        group={current?.title || 'Quản trị'}
        preview={demoMode}
        actions={
          <>
            {demoMode && (
              <>
                <Button variant="outline" onClick={() => setSampleOpen(true)}>
                  <Plus size={15} />
                  <span className="hidden sm:inline">Nạp dữ liệu mẫu</span>
                  <span className="sm:hidden">Mẫu</span>
                </Button>
                <Button variant="outline" onClick={() => setResetOpen(true)}>
                  <History size={15} />
                  Đặt lại
                </Button>
              </>
            )}
            {demoMode && (
              <Button
                variant="outline"
                onClick={() => setDemoRole(null)}
                title="Đổi vai trò xem thử"
              >
                Đổi vai trò
              </Button>
            )}
            <span
              className="hidden items-center gap-2 text-xs sm:flex"
              title={roleLabel || undefined}
            >
              <UserRound size={16} />
              {demoMode
                ? `Khách xem thử${roleLabel ? ` · ${roleLabel}` : ''}`
                : displayName
                  ? `${displayName}${roleLabel ? ` · ${roleLabel}` : ''}`
                  : 'Tài khoản'}
            </span>
            <Button
              variant="outline"
              aria-label={demoMode ? 'Thoát xem thử' : 'Đăng xuất'}
              disabled={mutation.isPending}
              onClick={async () => {
                await reset();
                if (demoMode) navigate(appRoutes.login, { replace: true });
                else logout();
              }}
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">{demoMode ? 'Thoát xem thử' : 'Đăng xuất'}</span>
            </Button>
          </>
        }
      >
        {!pageIsReal && (
          <div className="ops-demo-note">
            <Info size={16} />
            <span>
              <strong>Dữ liệu thử nghiệm (mock).</strong> Trang này là nội dung minh hoạ/thông
              báo — toàn bộ phân hệ vận hành trong chế độ đăng nhập đã chạy trên API thật.
              Dữ liệu demo lưu trong trình duyệt (localStorage) và được xoá khi nhấn Reset
              hoặc đổi vai trò demo.
            </span>
          </div>
        )}
        {query.isPending ? (
          <p role="status" className="p-6 text-sm">
            Đang tải dữ liệu...
          </p>
        ) : query.isError ? (
          <div role="alert" className={panel}>
            <p>Không tải được dữ liệu.</p>
            <Button onClick={() => query.refetch()}>Thử lại</Button>
          </div>
        ) : !pageAllowed ? (
          <div role="alert" className={panel}>
            <h1 className="text-xl font-semibold">Không có quyền truy cập</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tài khoản {displayName ? `(${displayName}) ` : ''}không được cấp quyền cho phân hệ này
              {roleLabel ? ` — vai trò ${roleLabel}` : ''}.
            </p>
            <Button asChild className="mt-4" variant="outline">
              <Link to={path('overview')}>Về tổng quan</Link>
            </Button>
          </div>
        ) : (
          <>
            {page === 'exams' && (
              <RelatedLinks
                path={path}
                items={[
                  { page: 'candidates', title: 'Thí sinh, lệ phí và thi lại' },
                  { page: 'yard-bookings', title: 'Giờ tập sân' },
                ]}
              />
            )}{' '}
            {page === 'graduation' && (
              <RelatedLinks
                path={path}
                items={[
                  { page: 'graduation-sessions', title: 'Kỳ xét tốt nghiệp' },
                  { page: 'graduation-results', title: 'Kết quả tốt nghiệp' },
                ]}
              />
            )}{' '}
            {module && !pageIsReal ? (
              page === 'accounts' ? (
                <AccountsPage key={page} module={module} />
              ) : page === 'report1' ? (
                <ReportOnePage key={page} module={module} />
              ) : page === 'certificates' ? (
                <CertificatePage key={page} module={module} />
              ) : ['report2', 'graduation-results', 'candidates'].includes(page) ? (
                <BatchWorkflowPage key={page} module={module} />
              ) : (
                <RecordPage key={page} module={module} />
              )
            ) : (
              <Suspense fallback={<Loading />}>
                {views[page] || <EmptyState title="Không tìm thấy phân hệ" />}
              </Suspense>
            )}
          </>
        )}
      </AdminShell>
      <ConfirmDialog
        className="ops-record-dialog"
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Đặt lại bản xem thử?"
        description="Toàn bộ dữ liệu giả lập trong phiên sẽ bị xoá."
        pending={mutation.isPending}
        onConfirm={() => {
          void reset();
        }}
      />
      <ConfirmDialog
        className="ops-record-dialog"
        open={sampleOpen}
        onOpenChange={setSampleOpen}
        title="Nạp dữ liệu minh hoạ?"
        description="Dữ liệu thử nghiệm hiện tại sẽ được thay bằng bộ hồ sơ mẫu hư cấu có liên kết. Không dùng thông tin thật."
        pending={mutation.isPending}
        onConfirm={() => {
          void reset(true);
        }}
      />
    </>
  );
}
