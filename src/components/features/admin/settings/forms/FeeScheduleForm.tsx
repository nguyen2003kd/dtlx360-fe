import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/shared/Field';
import { type JsonMap, num, type FormProps } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

interface FeeRow {
  code: string;
  name: string;
  amount: number;
}

export function FeeScheduleForm({ initial, onSave, pending, canManage }: FormProps) {
  const [rows, setRows] = useState<FeeRow[]>(() =>
    Object.entries(initial).map(([code, raw]) => {
      const p = (raw ?? {}) as JsonMap;
      return { code, name: String(p.name ?? ''), amount: num(p.amount) };
    }),
  );
  const [err, setErr] = useState('');
  const patch = (i: number, k: keyof FeeRow, val: string | number) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filled = rows.filter((r) => r.code.trim());
        if (!filled.length) {
          setErr('Cần ít nhất một khoản phí.');
          return;
        }
        if (filled.some((r) => !r.name.trim())) {
          setErr('Tên khoản phí không được để trống.');
          return;
        }
        if (filled.some((r) => num(r.amount) < 0)) {
          setErr('Số tiền phải >= 0.');
          return;
        }
        setErr('');
        onSave(
          Object.fromEntries(
            filled.map((r) => [
              r.code.trim().toUpperCase(),
              { name: r.name.trim(), amount: num(r.amount) },
            ]),
          ),
        );
      }}
    >
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-3 rounded-md border p-3 sm:grid-cols-4"
        >
          <Field label="Mã phí" required>
            <Input
              value={r.code}
              placeholder="EXAM_FEE"
              onChange={(e) => patch(i, 'code', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Tên khoản phí" required>
            <Input
              value={r.name}
              onChange={(e) => patch(i, 'name', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          <Field label="Số tiền (đồng)">
            <Input
              type="number"
              min={0}
              value={r.amount}
              onChange={(e) => patch(i, 'amount', e.target.value)}
              disabled={!canManage}
            />
          </Field>
          {canManage && (
            <Button
              type="button"
              variant="ghost"
              className="ops-row-action justify-self-end"
              aria-label="Xoá khoản phí"
              onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      ))}
      {canManage && (
        <Button
          type="button"
          variant="outline"
          onClick={() => setRows((rs) => [...rs, { code: '', name: '', amount: 0 }])}
        >
          <Plus className="h-4 w-4" /> Thêm khoản phí
        </Button>
      )}
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}
