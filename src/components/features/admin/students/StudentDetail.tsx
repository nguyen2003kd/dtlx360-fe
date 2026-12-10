import { useState } from 'react';
import { Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import { useGetStudent } from '@/api/endpoints/students/students';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from '@/components/features/admin/common';
import { StudentAlertsCard } from '@/components/features/admin/students/StudentAlertsCard';
import { EnrollmentRows } from '@/components/features/admin/enrollments/EnrollmentRows';
import { EkycPanel } from '@/components/features/admin/students/EkycPanel';

export function StudentDetail({ studentId }: { studentId: string }) {
  const q = useGetStudent(studentId);
  const [tab, setTab] = useState<'info' | 'enrollments'>('info');
  if (q.isPending) return <Loading label="Đang tải hồ sơ..." />;
  if (q.isError || !q.data?.data)
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const s = q.data.data;
  const ekyc = (s.ekyc_info ?? {}) as Record<string, unknown>;
  return (
    <div>
      <div className="mb-4 flex gap-1 border-b">
        {(
          [
            ['info', 'Thông tin'],
            ['enrollments', 'Ghi danh & giấy tờ'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'border-b-2 px-3 py-2 text-sm font-medium',
              tab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'info' && (
        <div>
          <DetailRow label="Mã học viên">{s.code}</DetailRow>
          <DetailRow label="Họ tên">{s.full_name}</DetailRow>
          <DetailRow label="CCCD">{s.cccd_number ?? '—'}</DetailRow>
          <DetailRow label="Năm sinh">{s.birth_year ?? '—'}</DetailRow>
          <DetailRow label="Điện thoại">{s.phone ?? '—'}</DetailRow>
          <DetailRow label="Địa chỉ">{s.address ?? '—'}</DetailRow>
          <DetailRow label="Định danh điện tử">
            {Object.keys(ekyc).length ? (
              <StatusBadge label="Đã ghi nhận định danh" tone="good" />
            ) : (
              <StatusBadge label="Chưa xác thực" tone="warn" />
            )}
          </DetailRow>
          <EkycPanel studentId={studentId} ekyc={ekyc} />
          <DetailRow label="Vi phạm C08">
            {(s.violations ?? []).length ? `${s.violations!.length} bản ghi` : 'Không'}
          </DetailRow>
          <DetailRow label="Đổi địa chỉ trên CCCD">
            {s.cccd_address_changed ? 'Có' : 'Không'}
          </DetailRow>
          {/* ORM-054 ([D] §11.3 thẻ Thông tin) — cảnh báo của riêng
              HV trong hồ sơ, cùng nguồn với trang Cảnh báo chung. */}
          <StudentAlertsCard studentId={studentId} />
        </div>
      )}
      {tab === 'enrollments' && (
        <div className="space-y-3">
          <EnrollmentRows studentId={studentId} />
          <p className="text-xs text-muted-foreground">
            Bấm <b>Ảnh &amp; giấy tờ</b> ngay trên dòng khóa học để tải lên hoặc xem Ảnh chân dung,
            CCCD, Giấy khám sức khỏe và các biểu mẫu pháp lý.
          </p>
        </div>
      )}
    </div>
  );
}

// [Alignment-02 §9/HDSD §11.3+§18.2] Ghi nhận xác thực định danh —
// status/method/verified_at/note. Không tích hợp VNeID/chip reader/
// nhận diện mặt; đọc QR ≠ xác thực.