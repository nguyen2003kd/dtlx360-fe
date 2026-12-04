import { useState } from 'react';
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
import { EmptyState } from '@/components/shared/Feedback';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { canAccessPage, ROLE_LABELS } from '@/auth/permissions';
import { cn } from '@/lib/utils';
import { useTrainingSnapshot, useTrainingActions, useTrainingQuery } from './use-training';
import {
  AccountsPage,
  QualityPage,
  ReportOnePage,
  RelatedLinks,
  BatchWorkflowPage,
  CertificatePage,
} from './OperationsViews';
import AlertsPage from '@/components/features/admin/AlertsPage';
import InvestorsPage from '@/components/features/admin/InvestorsPage';
import InstructorsPage from '@/components/features/admin/InstructorsPage';
import SettingsPage from '@/components/features/admin/SettingsPage';
import UsersPage from '@/components/features/admin/UsersPage';
import VehiclesPage from '@/components/features/admin/VehiclesPage';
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
          Giao diện demo có dữ liệu liên kết. Không phải hệ thống đã nghiệm thu.
        </p>
        {[
          'BE: đăng nhập, phân quyền thực tế và các cổng riêng theo vai trò; giới hạn dữ liệu theo chủ sở hữu',
          'Báo cáo 1/2: mẫu chính thức, lập theo lô, in, Excel và gửi Sở',
          'Import Excel học trực tuyến, C08, số báo danh; đối chiếu QR CCCD và định danh; upload/download tệp',
          'Kiểm chứng chốt phân bổ trên BE, đồng thời và giới hạn toàn trung tâm; xếp lịch cabin/DAT tự động; cập nhật tiến độ liên hệ thống',
          'Thi lại, bảo lưu từng phần, bảng phí và xét tốt nghiệp chính thức',
          'Chứng chỉ: cấp số, in thẻ và xuất hồ sơ học chính thức',
          'Phiếu nộp hồ sơ theo lô, công nợ, sổ thu chi, duyệt chi, lương và ngân sách',
          'Kiểm chứng toàn bộ nghiệp vụ, quy định và tham số với khách hàng; kết nối API có phân trang, audit backend',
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
  const { page = 'overview' } = useParams();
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
  const module = MODULES.find((m) => m.key === (PAGE_MODULE_KEYS[page] || page));
  // Mock-backed screens still respect the backend permission set —
  // a page the role cannot access renders the forbidden view.
  const pageAllowed = demoMode || canAccessPage(permissions, page);
  // Phase-2 API-backed screens replace the mock views outside demo mode.
  const REAL_PAGES: ReadonlySet<string> = demoMode
    ? new Set()
    : new Set(['alerts', 'settings', 'accounts', 'investors', 'vehicles', 'teachers']);
  const pageIsReal = REAL_PAGES.has(page);
  const views: Record<string, React.ReactNode> = {
    overview: <Overview path={path} />,
    alerts: pageIsReal ? <AlertsPage /> : <Alerts path={path} />,
    allocation: <Allocation />,
    workflow: <Workflow path={path} />,
    graduation: <Graduation />,
    settings: pageIsReal ? <SettingsPage /> : <Settings />,
    audit: <Audit />,
    roadmap: <Roadmap />,
    quality: <QualityPage path={path} />,
    // API-backed module pages — reached only when pageIsReal (non-demo),
    // otherwise the mock module dispatch below handles them.
    accounts: <UsersPage />,
    investors: <InvestorsPage />,
    vehicles: <VehiclesPage />,
    teachers: <InstructorsPage />,
  };
  const current = NAV_GROUPS.find((g) => g.items.some((i) => i[0] === page));
  const title = current?.items.find((i) => i[0] === page)?.[1] || 'Phân hệ';
  const groups = NAV_GROUPS.map((g) => ({
    title: g.title,
    items: g.items
      .filter(([id]) => demoMode || canAccessPage(permissions, id))
      .map(([id, label]) => ({
        id,
        label,
        to: path(id),
        icon: navIcons[id] || FileText,
        // Mock alert count only makes sense while the alerts page is mock.
        count: id === 'alerts' && !REAL_PAGES.has('alerts') ? alertCount : undefined,
      })),
  })).filter((g) => g.items.length > 0);
  const displayName = user?.full_name || user?.username;
  const roleLabel = user?.role ? ROLE_LABELS[user.role] : undefined;
  return (
    <>
      <AdminShell
        groups={groups}
        home={path('overview')}
        title={title}
        group={current?.title || 'Quản trị'}
        preview
        actions={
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
            <span
              className="hidden items-center gap-2 text-xs sm:flex"
              title={roleLabel || undefined}
            >
              <UserRound size={16} />
              {demoMode
                ? 'Khách xem thử'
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
              <strong>Dữ liệu thử nghiệm (mock).</strong> Phân hệ này chưa tích hợp API — các phân
              hệ Tài khoản, Cài đặt, Nhà đầu tư, Xe, Giáo viên và Cảnh báo đã chạy trên backend
              thật. Dữ liệu nhập mất khi tải lại hoặc đăng xuất.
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
              views[page] || <EmptyState title="Không tìm thấy phân hệ" />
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
