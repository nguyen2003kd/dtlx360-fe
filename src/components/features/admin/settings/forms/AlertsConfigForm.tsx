import { useState } from 'react';
import { Field, Input } from '@/components/shared/Field';
import { type JsonMap, num, type FormProps } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

export function AlertsConfigForm({ initial, onSave, pending, canManage }: FormProps) {
  const [v, setV] = useState<JsonMap>(initial);
  const [err, setErr] = useState('');
  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: Number(e.target.value) }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = [
          'vehicle_expiry_warn_days',
          'cert_expiry_warn_days',
          'health_check_months',
          'cash_warn_amount',
          'bc1_submit_before_days',
          'deferment_months',
          'deferment_warn_days',
        ];
        if (fields.some((k) => num(v[k]) < 0)) {
          setErr('Các ngưỡng phải >= 0.');
          return;
        }
        setErr('');
        onSave(Object.fromEntries(fields.map((k) => [k, num(v[k])])));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Cảnh báo giấy tờ xe (ngày)"
          hint="GP tập lái, đăng kiểm, bảo hiểm, hợp đồng thuê"
        >
          <Input
            type="number"
            min={0}
            value={num(v.vehicle_expiry_warn_days)}
            onChange={f('vehicle_expiry_warn_days')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Cảnh báo chứng chỉ GV (ngày)">
          <Input
            type="number"
            min={0}
            value={num(v.cert_expiry_warn_days)}
            onChange={f('cert_expiry_warn_days')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Chu kỳ khám sức khoẻ (tháng)">
          <Input
            type="number"
            min={0}
            value={num(v.health_check_months)}
            onChange={f('health_check_months')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Ngưỡng cảnh báo tiền mặt (đồng)">
          <Input
            type="number"
            min={0}
            value={num(v.cash_warn_amount)}
            onChange={f('cash_warn_amount')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Gửi BC1 trước khai giảng (ngày)" hint="0 = chưa cấu hình">
          <Input
            type="number"
            min={0}
            value={num(v.bc1_submit_before_days)}
            onChange={f('bc1_submit_before_days')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Thời hạn bảo lưu (tháng)" hint="0 = chưa cấu hình">
          <Input
            type="number"
            min={0}
            value={num(v.deferment_months)}
            onChange={f('deferment_months')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Cảnh báo hết bảo lưu trước (ngày)" hint="0 = chưa cấu hình">
          <Input
            type="number"
            min={0}
            value={num(v.deferment_warn_days)}
            onChange={f('deferment_warn_days')}
            disabled={!canManage}
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}
