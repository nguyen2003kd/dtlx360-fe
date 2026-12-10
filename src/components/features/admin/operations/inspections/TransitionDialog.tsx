import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { getListVehiclesQueryKey, moveInspectionStep } from '@/api/endpoints/vehicles/vehicles';
import type { InspectionTransitionRequest, Vehicle } from '@/api/models';
import { INSPECTION_STEPS, stepLabel } from '@/components/features/admin/operations/inspections/inspection-meta';

export function TransitionDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState<number | ''>('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const current = vehicle?.inspection_step ?? 0;

  const submit = async () => {
    if (!vehicle?.id || step === '' || pending) return;
    setPending(true);
    try {
      const data: InspectionTransitionRequest = {
        step,
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      await moveInspectionStep(vehicle.id, data);
      void queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      toast.success(`Đã chuyển ${vehicle.plate_number}: ${stepLabel(current)} → ${stepLabel(step)}`);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <FormDialog
      open={!!vehicle}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={`Chuyển bước xét xe — ${vehicle?.plate_number ?? ''}`}
      description="Mọi thay đổi trạng thái xét xe đều được lưu vào nhật ký hoạt động."
    >
      <div className="space-y-4">
        <p className="text-sm">
          Trạng thái hiện tại: <strong>{stepLabel(current)}</strong>
        </p>
        <Field label="Chuyển đến" required>
          <Select
            value={step === '' ? '' : String(step)}
            onChange={(e) => setStep(e.target.value === '' ? '' : Number(e.target.value))}
            disabled={pending}
          >
            <option value="">-- Chọn trạng thái --</option>
            {INSPECTION_STEPS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.value} — {s.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ghi chú">
          <Input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            disabled={pending}
          />
        </Field>
        <div className="ops-dialog-actions">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button
            variant="warning"
            onClick={() => void submit()}
            loading={pending}
            disabled={step === ''}
          >
            {pending ? 'Đang chuyển...' : 'Chuyển bước'}
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
