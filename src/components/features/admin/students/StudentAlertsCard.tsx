import { Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import { useListStudentAlerts } from '@/api/endpoints/alerts/alerts';
import { StatusBadge } from '@/components/features/admin/common';
import {
  detailLabel,
  missingListLabel,
} from '@/components/features/admin/alerts-labels';

export function StudentAlertsCard({ studentId }: { studentId: string }) {
  const q = useListStudentAlerts(
    { student_id: studentId },
    { query: { retry: false } },
  );
  const items = Object.values(q.data?.data?.groups ?? {}).flat();
  return (
    <div className="mt-4 rounded-md border p-3">
      <h3 className="mb-2 text-sm font-semibold">Cảnh báo của học viên</h3>
      {q.isPending && <Loading label="Đang tải cảnh báo..." />}
      {q.isError && (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(q.error)}
        </p>
      )}
      {q.data && !items.length && (
        <p className="text-sm text-muted-foreground">Không có cảnh báo.</p>
      )}
      {items.map((a, i) => (
        <div key={i} className="border-b py-2 text-sm last:border-none">
          <div className="flex items-center gap-2">
            <StatusBadge
              label={a.severity === 'GAP' ? 'Gấp' : 'Chú ý'}
              tone={a.severity === 'GAP' ? 'bad' : 'warn'}
            />
            <span className="font-medium">{a.action ?? ''}</span>
          </div>
          {a.detail && (
            <p className="mt-1 text-muted-foreground">{detailLabel(a.detail)}</p>
          )}
          {(a.missing ?? []).length > 0 && (
            <p className="mt-1 text-muted-foreground">
              Thiếu: {missingListLabel(a.missing!)}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

// ---------- Enrollment progress (5 chỉ số BC-03 §6) ----------
