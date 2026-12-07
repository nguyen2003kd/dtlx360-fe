import { AlertTriangle, ArrowRight, CircleCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { adminPagePath } from '@/configs/app-routes';
import { getErrorMessage } from '@/utils/error';
import { cn } from '@/utils/utils';
import { useGetResourceAlerts, useListStudentAlerts } from '@/api/endpoints/alerts/alerts';
import type { InstructorAlert, VehicleAlert } from '@/api/models';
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
      className="flex items-start gap-3 border-b py-3 last:border-none"
    >
      <AlertTriangle
        className={cn(
          'mt-1 h-5 w-5 shrink-0',
          (alert.days_left ?? 0) < 0 ? 'text-destructive' : 'text-amber-600',
        )}
      />
      <div className="flex-1">
        <p className="font-medium">
          Xe {alert.plate_number} — {ALERT_TYPE_LABELS[alert.alert_type ?? ''] ?? alert.alert_type}
        </p>
        <p className="text-sm text-muted-foreground">Hết hạn {fmtDate(alert.expires_at)}</p>
      </div>
      <div className="flex items-center gap-2">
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
      className="flex items-start gap-3 border-b py-3 last:border-none"
    >
      <AlertTriangle
        className={cn(
          'mt-1 h-5 w-5 shrink-0',
          (alert.days_left ?? 0) < 0 ? 'text-destructive' : 'text-amber-600',
        )}
      />
      <div className="flex-1">
        <p className="font-medium">
          GV {alert.code} — {alert.full_name}: chứng chỉ sư phạm
        </p>
        <p className="text-sm text-muted-foreground">Hết hạn {fmtDate(alert.expires_at)}</p>
      </div>
      <div className="flex items-center gap-2">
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
  const query = useGetResourceAlerts();
  const data = query.data?.data;
  const counts = data?.counts ?? {};
  const vehicles = data?.vehicles;
  const instructors = data?.instructors;
  const hasDetails = vehicles !== undefined || instructors !== undefined;
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Cảnh báo nguồn lực</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Giấy tờ xe và chứng chỉ giáo viên sắp/đã hết hạn — ngưỡng cấu hình tại alerts.config.
          </p>
        </div>
      </header>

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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ['permit', 'GP tập lái'],
              ['inspection', 'Đăng kiểm'],
              ['insurance', 'Bảo hiểm'],
              ['rental', 'HĐ thuê'],
            ].map(([type, label]) => (
              <div key={type} className={`${panel} text-center`}>
                <p className="text-2xl font-semibold">{counts[`vehicle_${type}`] ?? 0}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
            <div className={`${panel} text-center`}>
              <p className="text-2xl font-semibold">{counts['instructor_cert'] ?? 0}</p>
              <p className="text-xs text-muted-foreground">Chứng chỉ GV</p>
            </div>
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

      <StudentAlertsSection />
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

/** GET /api/v1/alerts/students — cảnh báo học viên (§14 + exam-state BC-05.3). */
function StudentAlertsSection() {
  const query = useListStudentAlerts();
  const data = query.data?.data;
  const summary = data?.summary ?? {};
  const groups = data?.groups ?? {};
  const groupKeys = Object.keys(summary);
  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h2 className="text-xl font-semibold">Cảnh báo học viên</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Nhóm cảnh báo theo dữ liệu thực tế — không suy diễn trạng thái vắng thi/bảo lưu khi chưa
            có nguồn dữ liệu.
          </p>
        </div>
      </header>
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
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {groupKeys.map((key) => (
                  <div key={key} className={`${panel} text-center`}>
                    <p className="text-2xl font-semibold">{summary[key] ?? 0}</p>
                    <p className="text-xs text-muted-foreground">
                      {STUDENT_GROUP_LABELS[key] ?? key}
                    </p>
                  </div>
                ))}
              </div>
              {groupKeys.map((key) => {
                const items = groups[key] ?? [];
                if (!items.length) return null;
                return (
                  <div key={key} className={panel}>
                    <h3 className="mb-2 font-semibold">
                      {STUDENT_GROUP_LABELS[key] ?? key} ({items.length})
                    </h3>
                    {items.map((item, i) => (
                      <Link
                        key={`${item.enrollment_id}-${i}`}
                        to={adminPagePath('students')}
                        className="flex items-start gap-3 border-b py-2 last:border-none"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div className="flex-1 text-sm">
                          <p className="font-medium">
                            {item.student_code ?? ''} {item.full_name}
                          </p>
                          <p className="text-muted-foreground">
                            {item.detail}
                            {item.missing?.length ? ` — thiếu: ${item.missing.join(', ')}` : ''}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </Link>
                    ))}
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
