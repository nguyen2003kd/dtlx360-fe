import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { hasPermission } from '@/auth/permissions';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import { useUpdateStudent } from '@/api/endpoints/students/students';
import { StatusBadge } from '@/components/features/admin/common';
import { fmtDate } from '@/components/features/admin/format';

const EKYC_METHODS: Array<[string, string]> = [
  ['CHIP_READER', 'Đầu đọc chip'],
  ['VNEID', 'VNeID'],
  ['FACE_RECOGNITION', 'Nhận diện khuôn mặt'],
];

export function EkycPanel({
  studentId,
  ekyc,
}: {
  studentId: string;
  ekyc: Record<string, unknown>;
}) {
  const canManage = hasPermission(
    useAuthStore((s) => s.permissions),
    'student:manage',
  );
  const update = useUpdateStudent();
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<string>(
    (ekyc.status as string) ?? 'UNVERIFIED',
  );
  const [method, setMethod] = useState<string>(
    (ekyc.method as string) ?? '',
  );
  const [verifiedAt, setVerifiedAt] = useState<string>(
    (ekyc.verified_at as string) ?? '',
  );
  const [note, setNote] = useState<string>((ekyc.note as string) ?? '');

  const methodLabel = (m: unknown) =>
    EKYC_METHODS.find(([k]) => k === m)?.[1] ?? (m ? String(m) : '—');
  const verified = ekyc.status === 'VERIFIED';

  const save = () => {
    const payload: Record<string, unknown> = { status };
    if (status === 'VERIFIED') {
      payload.method = method || null;
      payload.verified_at = verifiedAt || null;
      payload.note = note || null;
    } else {
      payload.method = null;
      payload.verified_at = null;
      payload.note = note || null;
    }
    update.mutate(
      { id: studentId, data: { ekyc_info: payload } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({
            queryKey: ['/api/v1/students'],
          });
          setEditing(false);
          toast.success('Đã ghi nhận trạng thái định danh');
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="mt-1 rounded-md border p-3">
      {!editing ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <StatusBadge
            label={verified ? 'Đã xác thực' : 'Chưa xác thực'}
            tone={verified ? 'good' : 'warn'}
          />
          <span>Cách: {methodLabel(ekyc.method)}</span>
          <span>
            Ngày:{' '}
            {ekyc.verified_at ? fmtDate(String(ekyc.verified_at)) : '—'}
          </span>
          {!!ekyc.note && <span className="text-muted-foreground">Ghi chú: {String(ekyc.note)}</span>}
          {canManage && (
            <Button
              variant="outline"
              className="ml-auto"
              onClick={() => setEditing(true)}
            >
              Cập nhật
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Trạng thái xác thực" required>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="UNVERIFIED">Chưa xác thực</option>
              <option value="VERIFIED">Đã xác thực</option>
            </Select>
          </Field>
          <Field label="Phương thức">
            <Select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              disabled={status !== 'VERIFIED'}
            >
              <option value="">—</option>
              {EKYC_METHODS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày xác thực">
            <Input
              type="date"
              value={verifiedAt}
              onChange={(e) => setVerifiedAt(e.target.value)}
              disabled={status !== 'VERIFIED'}
            />
          </Field>
          <Field label="Ghi chú">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button
              variant="outline"
              onClick={() => setEditing(false)}
            >
              Huỷ
            </Button>
            <Button onClick={save} disabled={update.isPending}>
              {update.isPending ? 'Đang lưu...' : 'Lưu định danh'}
            </Button>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        DTLX 360 chỉ ghi nhận trạng thái xác thực — không tích hợp
        VNeID/đầu đọc chip/nhận diện khuôn mặt; đọc QR CCCD không phải
        xác thực định danh.
      </p>
    </div>
  );
}

// ---------- Enrollment tab (list + filters + delete + docs) ----------
