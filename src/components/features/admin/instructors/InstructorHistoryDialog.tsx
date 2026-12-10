import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { getListInstructorsQueryKey, getGetInstructorQueryKey, useAddInstructorHistory } from '@/api/endpoints/instructors/instructors';
import type { Instructor } from '@/api/models';

// InstructorHistoryDialog — [D] §8 Giáo viên: chọn ngày + Vào/Ra +
// ghi chú → ghi nhận sự kiện vào/ra trung tâm (dữ liệu lập báo cáo 1).
// Khác với đổi trạng thái trong form hồ sơ (stamp thời điểm hiện tại),
// dialog này cho phép ghi lùi ngày sự kiện.
export function InstructorHistoryDialog({
  instructor,
  onClose,
}: {
  instructor: Instructor;
  onClose: () => void;
}) {
  const add = useAddInstructorHistory();
  const [direction, setDirection] = useState<'IN' | 'OUT'>(
    instructor.status === 'ACTIVE' ? 'OUT' : 'IN',
  );
  const [at, setAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (add.isPending || !instructor.id || !at) return;
    add.mutate(
      { id: instructor.id, data: { direction, at, note: note || undefined } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getListInstructorsQueryKey() });
          void queryClient.invalidateQueries({
            queryKey: getGetInstructorQueryKey(instructor.id!),
          });
          toast.success(
            direction === 'IN' ? 'Đã ghi nhận giáo viên vào trung tâm.' : 'Đã ghi nhận giáo viên ra khỏi trung tâm.',
          );
          onClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title="Ghi nhận vào/ra trung tâm"
      description={`${instructor.code} — ${instructor.full_name ?? ''}`}
      className="max-w-md"
    >
      <div className="space-y-3">
        <Field label="Sự kiện" required>
          <Select
            value={direction}
            onChange={(e) => setDirection(e.target.value as 'IN' | 'OUT')}
          >
            <option value="IN">Vào trung tâm (chuyển sang Đang làm)</option>
            <option value="OUT">Ra khỏi trung tâm (chuyển sang Nghỉ)</option>
          </Select>
        </Field>
        <Field label="Ngày sự kiện" required hint="Có thể chọn ngày đã qua để ghi lùi.">
          <Input
            type="date"
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
        </Field>
        <Field label="Ghi chú">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="VD: nghỉ phép, hết hợp đồng..."
          />
        </Field>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={add.isPending || !at}>
            Ghi nhận
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
