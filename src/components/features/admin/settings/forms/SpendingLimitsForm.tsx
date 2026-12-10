import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { ROLE_LABELS } from '@/auth/permissions';
import { UserRole } from '@/api/models';
import { num, type FormProps } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

interface LimitRow {
  role: string;
  amount: number;
}

export function SpendingLimitsForm({ initial, onSave, pending, canManage }: FormProps) {
  const [rows, setRows] = useState<LimitRow[]>(() =>
    Object.entries(initial).map(([role, raw]) => ({ role, amount: num(raw) })),
  );
  const [err, setErr] = useState('');
  const roles = Object.values(UserRole);
  const patch = (i: number, k: keyof LimitRow, val: string | number) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const filled = rows.filter((r) => r.role);
        if (!filled.length) {
          setErr('Cần ít nhất một quy tắc hạn mức.');
          return;
        }
        if (filled.some((r) => num(r.amount) < 0)) {
          setErr('Hạn mức phải >= 0.');
          return;
        }
        setErr('');
        onSave(Object.fromEntries(filled.map((r) => [r.role, num(r.amount)])));
      }}
    >
      {rows.map((r, i) => (
        <div
          key={i}
          className="grid grid-cols-2 items-end gap-3 rounded-md border p-3 sm:grid-cols-3"
        >
          <Field label="Vai trò" required>
            <Select
              value={r.role}
              onChange={(e) => patch(i, 'role', e.target.value)}
              disabled={!canManage}
            >
              <option value="">-- Vai trò --</option>
              {roles.map((x) => (
                <option key={x} value={x}>
                  {ROLE_LABELS[x]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hạn mức tự duyệt (đồng)">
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
              aria-label="Xoá hạn mức"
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
          onClick={() => setRows((rs) => [...rs, { role: '', amount: 0 }])}
        >
          <Plus className="h-4 w-4" /> Thêm hạn mức
        </Button>
      )}
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}