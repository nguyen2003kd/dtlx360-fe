import { useState } from 'react';
import { Field, Input } from '@/components/shared/Field';
import { type FormProps, stripEmpty } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

export function QualityTargetsForm({ initial, onSave, pending, canManage }: FormProps) {
  const [first, setFirst] = useState(
    initial.first_attempt_pass_target === undefined
      ? ''
      : String(Number(initial.first_attempt_pass_target) * 100),
  );
  const [sat, setSat] = useState(
    initial.satisfaction_target === undefined
      ? ''
      : String(Number(initial.satisfaction_target) * 100),
  );
  const [th, setTh] = useState(
    initial.satisfied_threshold === undefined
      ? ''
      : String(initial.satisfied_threshold),
  );
  const [err, setErr] = useState('');
  const pct = (v: string): number | undefined =>
    v.trim() === '' ? undefined : Number(v) / 100;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = pct(first);
        const s = pct(sat);
        const t = th.trim() === '' ? undefined : Number(th);
        if ((first.trim() && (f === undefined || f <= 0 || f > 1)) ||
          (sat.trim() && (s === undefined || s <= 0 || s > 1))) {
          setErr('Mục tiêu phải trong khoảng (0, 100]%.');
          return;
        }
        if (t !== undefined && (!Number.isInteger(t) || t < 1 || t > 5)) {
          setErr('Ngưỡng hài lòng phải là số nguyên 1–5.');
          return;
        }
        setErr('');
        onSave(
          stripEmpty({
            first_attempt_pass_target: f,
            satisfaction_target: s,
            satisfied_threshold: t,
          }),
        );
      }}
    >
      <p className="text-xs text-muted-foreground">
        Để trống một trường = chưa xác nhận — Quality Dashboard sẽ hiển thị "chưa cấu hình"
        thay vì tự suy diễn ngưỡng. Tài liệu gốc đề xuất 75% (đạt SH lần đầu) và 90% (hài
        lòng).
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Mục tiêu đạt SH lần đầu (%)">
          <Input
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={first}
            onChange={(e) => setFirst(e.target.value)}
            disabled={!canManage}
            placeholder="75"
          />
        </Field>
        <Field label="Mục tiêu hài lòng (%)">
          <Input
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={sat}
            onChange={(e) => setSat(e.target.value)}
            disabled={!canManage}
            placeholder="90"
          />
        </Field>
        <Field label="Ngưỡng điểm hài lòng (1–5)" hint="vd 4 = điểm ≥4 tính là hài lòng">
          <Input
            type="number"
            min={1}
            max={5}
            step="1"
            value={th}
            onChange={(e) => setTh(e.target.value)}
            disabled={!canManage}
            placeholder="4"
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}
