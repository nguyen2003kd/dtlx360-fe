import { FormDialog } from '@/components/shared/FormDialog';
import { getErrorMessage } from '@/utils/error';
import { useGetStudent } from '@/api/endpoints/students/students';
import { DetailRow } from '@/components/features/admin/common';
import { panel } from '@/components/features/admin/operations/operations-meta';

const VIOLATION_FIELD_LABELS: Record<string, string> = {
  key: 'Khoá',
  violation_code: 'Mã vi phạm',
  description: 'Nội dung',
  decision_no: 'Số quyết định',
  violated_at: 'Thời gian vi phạm',
  status: 'Trạng thái',
  source: 'Nguồn',
  imported_at: 'Ngày nhập',
};

export function StudentViolationDetail({
  studentId,
  onClose,
}: {
  studentId: string;
  onClose: () => void;
}) {
  const q = useGetStudent(studentId);
  const st = q.data?.data;
  const violations = st?.violations ?? [];
  return (
    <FormDialog
      open={!!studentId}
      onOpenChange={(open) => !open && onClose()}
      title={`Vi phạm — ${st?.code ?? ''} ${st?.full_name ?? ''}`}
      description="Bản ghi violations JSONB từ import C08 — chỉ đọc; không sửa/xoá thủ công."
    >
      <div className="space-y-3">
        {q.isPending && <p className="text-sm">Đang tải...</p>}
        {q.isError && (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(q.error)}
          </p>
        )}
        {!q.isPending && violations.length === 0 && (
          <p className="text-sm text-muted-foreground">Không có bản ghi vi phạm.</p>
        )}
        {violations.map((v, i) => (
          <div key={i} className={`${panel} space-y-1`}>
            {Object.entries(VIOLATION_FIELD_LABELS).map(([k, label]) => {
              const raw = v[k];
              if (raw === undefined || raw === null || raw === '') return null;
              return (
                <DetailRow key={k} label={label}>
                  {String(raw)}
                </DetailRow>
              );
            })}
          </div>
        ))}
      </div>
    </FormDialog>
  );
}
