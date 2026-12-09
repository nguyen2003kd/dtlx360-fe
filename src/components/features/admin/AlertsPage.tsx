import ImportDataButton from './ImportDataDialog';
import { useState } from 'react';
import { AlertTriangle, ArrowRight, CircleCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { adminPagePath } from '@/configs/app-routes';
import { getErrorMessage } from '@/utils/error';
import { cn } from '@/lib/utils';
import { useGetResourceAlerts, useListStudentAlerts } from '@/api/endpoints/alerts/alerts';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { hasPermission } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import type { AlertItem, InstructorAlert, VehicleAlert } from '@/api/models';
import { MetricCard } from './MetricCard';
import { StatusBadge } from './common';
import { fmtDate } from './format';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

const ALERT_TYPE_LABELS: Record<string, string> = {
  permit: 'Giấy phép tập lái',
  inspection: 'Đăng kiểm',
  insurance: 'Bảo hiểm',
  rental: 'Hợp đồng thuê',
};

function ExpiryBadge({ daysLeft }: { daysLeft?: number }) {
  const d = daysLeft ?? 0;
  if (d < 0) return <StatusBadge label={`Đã hết hạn ${-d} ngày`} tone="bad" />;
  if (d === 0) return <StatusBadge label="Hết hạn hôm nay" tone="bad" />;
  return <StatusBadge label={`Còn ${d} ngày`} tone="warn" />;
}

function VehicleAlertRow({ alert }: { alert: VehicleAlert }) {
  return (
    <Link
      to={adminPagePath('vehicles')}
      className="flex items-center justify-between gap-3 border-b px-1 py-3 transition-colors hover:bg-muted/40 last:border-none"
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle
          className={cn(
            'mt-0.5 h-5 w-5 shrink-0',
            (alert.days_left ?? 0) < 0 ? 'text-destructive' : 'text-amber-600',
          )}
        />
        <div className="min-w-0">
          <p className="font-semibold text-foreground">
            Xe {alert.plate_number} — {ALERT_TYPE_LABELS[alert.alert_type ?? ''] ?? alert.alert_type}
          </p>
          <p className="text-xs text-muted-foreground">Hết hạn {fmtDate(alert.expires_at)}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ExpiryBadge daysLeft={alert.days_left} />
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
      </div>
    </Link>
  );
}

function InstructorAlertRow({ alert }: { alert: InstructorAlert }) {
  return (
    <Link
      to={adminPagePath('teachers')}
      className="flex items-center justify-between gap-3 border-b px-1 py-3 transition-colors hover:bg-muted/40 last:border-none"
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertTriangle
          className={cn(
            'mt-0.5 h-5 w-5 shrink-0',
            (alert.days_left ?? 0) < 0 ? 'text-destructive' : 'text-amber-600',
          )}
        />
        <div className="min-w-0">
          <p className="font-semibold text-foreground">
            GV {alert.code} — {alert.full_name}: chứng chỉ sư phạm
          </p>
          <p className="text-xs text-muted-foreground">Hết hạn {fmtDate(alert.expires_at)}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ExpiryBadge daysLeft={alert.days_left} />
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
      </div>
    </Link>
  );
}

/**
 * GET /api/v1/alerts/resources — cảnh báo hết hạn giấy tờ xe + chứng chỉ GV.
 * Ngưỡng cảnh báo lấy từ alerts.config (settings) phía BE; OWNER (AggregateOnly)
 * chỉ nhận counts, không có danh sách PII.
 */
export default function AlertsPage() {
  const [tab, setTab] = useState<'resources' | 'students'>('resources');
  const query = useGetResourceAlerts();
  const studentQuery = useListStudentAlerts();
  const data = query.data?.data;
  const counts = data?.counts ?? {};
  const vehicles = data?.vehicles;
  const instructors = data?.instructors;
  const hasDetails = vehicles !== undefined || instructors !== undefined;
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const studentTotal = Object.values(studentQuery.data?.data?.summary ?? {}).reduce(
    (a, b) => a + (b ?? 0),
    0,
  );

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Trung tâm cảnh báo</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Theo dõi hạn giấy tờ phương tiện, chứng chỉ giáo viên và cảnh báo hồ sơ/tiến độ học viên cần xử lý.
          </p>
        </div>
        <ImportDataButton kind="c08" label="Nhập danh sách vi phạm" />
      </header>

      <Tabs
        label="Phân loại cảnh báo"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'resources', label: `Phương tiện & Giáo viên (${total})` },
          { value: 'students', label: `Cảnh báo học viên (${studentTotal})` },
        ]}
      />

      {tab === 'resources' && (
        <>
          {query.isPending && <Loading label="Đang tải cảnh báo..." />}
          {query.isError && (
            <div role="alert" className={`${panel} flex items-center justify-between`}>
              <p className="text-sm text-destructive">{getErrorMessage(query.error)}</p>
              <Button variant="outline" onClick={() => query.refetch()}>
                Thử lại
              </Button>
            </div>
          )}

          {data && (
            <>
              <div className="ops-metric-grid ops-metric-grid-5">
                {[
                  ['permit', 'GP tập lái'],
                  ['inspection', 'Đăng kiểm'],
                  ['insurance', 'Bảo hiểm'],
                  ['rental', 'HĐ thuê'],
                ].map(([type, label]) => {
                  const count = counts[`vehicle_${type}`] ?? 0;
                  return (
                    <MetricCard
                      key={type}
                      label={label}
                      value={count}
                      warn={count > 0}
                      hint="Phương tiện đến hạn"
                    />
                  );
                })}
                <MetricCard
                  label="Chứng chỉ GV"
                  value={counts['instructor_cert'] ?? 0}
                  warn={(counts['instructor_cert'] ?? 0) > 0}
                  hint="Giáo viên đến hạn"
                />
              </div>

              {!hasDetails && total > 0 && (
                <div className={`${panel} text-sm text-muted-foreground`}>
                  Vai trò hiện tại chỉ xem được số liệu tổng hợp — danh sách chi tiết cần quyền đọc
                  xe/giáo viên.
                </div>
              )}

              {(vehicles?.length ?? 0) === 0 && (instructors?.length ?? 0) === 0 && (
                <div className={panel}>
                  <EmptyState title="Không có cảnh báo — tất cả giấy tờ còn hạn theo ngưỡng cấu hình" />
                  <p className="-mt-4 flex items-center justify-center gap-1 pb-4 text-sm text-muted-foreground">
                    <CircleCheck className="h-4 w-4 text-emerald-600" />
                    Mọi thứ đều trong tầm kiểm soát.
                  </p>
                </div>
              )}

              {!!vehicles?.length && (
                <div className={panel}>
                  <h2 className="mb-2 font-semibold">Giấy tờ xe ({vehicles.length})</h2>
                  {[...vehicles]
                    .sort((a, b) => (a.days_left ?? 0) - (b.days_left ?? 0))
                    .map((a, i) => (
                      <VehicleAlertRow key={`${a.vehicle_id}-${a.alert_type}-${i}`} alert={a} />
                    ))}
                </div>
              )}
              {!!instructors?.length && (
                <div className={panel}>
                  <h2 className="mb-2 font-semibold">Chứng chỉ giáo viên ({instructors.length})</h2>
                  {[...instructors]
                    .sort((a, b) => (a.days_left ?? 0) - (b.days_left ?? 0))
                    .map((a, i) => (
                      <InstructorAlertRow key={`${a.instructor_id}-${i}`} alert={a} />
                    ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === 'students' && <StudentAlertsSection />}
    </section>
  );
}

const STUDENT_GROUP_LABELS: Record<string, string> = {
  health_check_expired: 'Giấy khám SK hết hạn',
  dossier_incomplete: 'Hồ sơ chưa đủ',
  c08_violations: 'Vi phạm C08',
  ekyc_unverified: 'Chưa xác thực định danh',
  progress_below_standard: 'Tiến độ chưa đạt',
  cccd_address_changed: 'CCCD đổi địa chỉ',
  exam_absent: 'Vắng thi sát hạch',
  retention_expiring: 'Bảo lưu sắp hết hạn',
  retention_expired: 'Bảo lưu đã hết hạn',
};

// [Alignment-02 §11/HDSD Hình 28] MỨC: chỉ 2 mức trong tài liệu —
// "Gấp" (đã xác nhận trên hình) và "Chú ý" (mặc định cho nhóm chưa
// có căn cứ mức — không tự nâng hạng).
const SEVERITY_LABELS: Record<string, [string, 'bad' | 'warn']> = {
  GAP: ['Gấp', 'bad'],
  CHU_Y: ['Chú ý', 'warn'],
};

/** GET /api/v1/alerts/students — cảnh báo học viên (§14 + exam-state BC-05.3). */
function StudentAlertsSection() {
  const query = useListStudentAlerts();
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const canReadCourse = hasPermission(
    useAuthStore((s) => s.permissions),
    'course:read',
  );
  const courses = useListCourses(
    { per_page: 100 },
    { query: { enabled: canReadCourse } },
  );
  const courseCode = new Map(
    (courses.data?.data ?? []).map((c) => [c.id, c.code ?? c.id ?? '']),
  );
  const data = query.data?.data;
  const summary = data?.summary ?? {};
  const groups = data?.groups ?? {};
  const groupKeys = Object.keys(summary);
  const activeGroupWithItems = groupKeys.filter((k) => (groups[k]?.length ?? 0) > 0);
  const shownKeys =
    activeGroup === 'all' || !activeGroupWithItems.includes(activeGroup)
      ? activeGroupWithItems
      : [activeGroup];
  return (
    <section className="space-y-4">
      {query.isPending && <Loading label="Đang tải cảnh báo học viên..." />}
      {query.isError && (
        <div role="alert" className={`${panel} text-sm text-destructive`}>
          {getErrorMessage(query.error)}
        </div>
      )}
      {data && (
        <>
          {!groupKeys.length ? (
            <div className={panel}>
              <EmptyState title="Không có cảnh báo học viên" />
            </div>
          ) : (
            <>
              <div className="ops-metric-grid">
                {groupKeys.map((key) => {
                  const count = summary[key] ?? 0;
                  return (
                    <MetricCard
                      key={key}
                      label={STUDENT_GROUP_LABELS[key] ?? key}
                      value={count}
                      warn={count > 0}
                      hint="Hồ sơ cần lưu ý"
                    />
                  );
                })}
              </div>
              {activeGroupWithItems.length > 1 && (
                <Tabs
                  label="Nhóm cảnh báo học viên"
                  value={activeGroupWithItems.includes(activeGroup) ? activeGroup : 'all'}
                  onChange={setActiveGroup}
                  items={[
                    { value: 'all', label: 'Tất cả nhóm' },
                    ...activeGroupWithItems.map((key) => ({
                      value: key,
                      label: `${STUDENT_GROUP_LABELS[key] ?? key} (${groups[key]?.length ?? 0})`,
                    })),
                  ]}
                />
              )}
              {shownKeys.map((key) => {
                const items = groups[key] ?? [];
                if (!items.length) return null;
                return (
                  <div key={key} className="ops-data-table">
                    <div className="ops-table-toolbar">
                      <h3 className="font-display text-sm font-bold text-foreground">
                        {STUDENT_GROUP_LABELS[key] ?? key}
                      </h3>
                      <span className="ops-table-count">{items.length} cảnh báo</span>
                    </div>
                    <div className="ops-table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Mức</th>
                            <th>Học viên</th>
                            <th>Khoá</th>
                            <th>Bước</th>
                            <th>Nội dung</th>
                            <th>Việc cần làm</th>
                            <th className="text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((item, i) => (
                            <StudentAlertRow
                              key={`${item.enrollment_id}-${i}`}
                              item={item}
                              courseLabel={courseCode.get(item.course_id ?? '')}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </>
      )}
    </section>
  );
}

// Mã trường kỹ thuật BE trả trong `missing` → nhãn hiển thị.
const MISSING_FIELD_LABELS: Record<string, string> = {
  health_check_date: 'giấy khám SK',
  instructor_id: 'giáo viên phụ trách',
  cccd_number: 'số CCCD',
  documents: 'giấy tờ đính kèm',
  theory: 'lý thuyết',
  cabin: 'cabin/mô phỏng',
  dat_km: 'DAT (km)',
  dat_night: 'DAT ban đêm',
  dat_auto: 'DAT tự động',
  practice: 'đường trường/sân tập',
};

// `detail` BE emit kỹ thuật tiếng Anh → tiếng Việt; giữ phần động
// (mã kỳ thi, tên phần thi) theo sau.
function detailLabel(detail?: string): string {
  if (!detail) return '';
  const exact: Record<string, string> = {
    'health check older than configured months':
      'Giấy khám SK quá hạn theo cấu hình',
    'student has C08 violation records': 'Có bản ghi vi phạm C08',
    'ekyc_info empty': 'Chưa ghi nhận thông tin định danh',
    'progress below course program snapshot':
      'Tiến độ thấp hơn chương trình khung của khóa',
    'cccd_address_changed flag set — verify dossier':
      'CCCD đổi địa chỉ — cần rà soát hồ sơ',
  };
  if (exact[detail]) return exact[detail];
  const prefixes: [string, string][] = [
    ['ekyc status: ', 'Trạng thái định danh: '],
    ['absent in exam session ', 'Vắng kỳ sát hạch '],
    ['retention expired for part ', 'Hết hạn bảo lưu phần '],
    ['retention expiring for part ', 'Sắp hết hạn bảo lưu phần '],
  ];
  for (const [en, vi] of prefixes) {
    if (detail.startsWith(en)) {
      return vi + detail.slice(en.length).replace(' — must re-sit', ' — phải thi lại').replace(' in session ', ' trong kỳ ');
    }
  }
  return detail;
}

function StudentAlertRow({
  item,
  courseLabel,
}: {
  item: AlertItem;
  courseLabel?: string;
}) {
  const [sevLabel, sevTone] =
    SEVERITY_LABELS[item.severity ?? 'CHU_Y'] ?? SEVERITY_LABELS.CHU_Y;
  return (
    <tr>
      <td>
        <StatusBadge label={sevLabel} tone={sevTone} />
      </td>
      <td className="font-medium">
        {item.student_code} {item.full_name}
      </td>
      <td>{courseLabel ?? '—'}</td>
      <td>
        {item.workflow_step ? workflowStepLabel(item.workflow_step) : '—'}
      </td>
      <td>
        {detailLabel(item.detail)}
        {item.missing?.length
          ? ` — thiếu: ${item.missing.map((f) => MISSING_FIELD_LABELS[f] ?? f).join(', ')}`
          : ''}
        {item.due_date ? ` (${fmtDate(item.due_date)})` : ''}
      </td>
      <td className="max-w-72 text-muted-foreground">{item.action ?? '—'}</td>
      <td className="text-right">
        {/* ORM-070: deep-link vào đúng hồ sơ học viên của cảnh báo
            (StudentsPage mở detail qua ?student=<id>). */}
        <Button asChild variant="outline" size="sm">
          <Link to={`${adminPagePath('students')}?student=${item.student_id}`}>
            Hồ sơ
            <ArrowRight size={13} />
          </Link>
        </Button>
      </td>
    </tr>
  );
}