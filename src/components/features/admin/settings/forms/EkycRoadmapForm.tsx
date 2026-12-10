import { useState } from 'react';
import { Field, Input } from '@/components/shared/Field';
import { type FormProps, stripEmpty } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

export function EkycRoadmapForm({ initial, onSave, pending, canManage }: FormProps) {
  const [deadline, setDeadline] = useState(String(initial.deadline ?? ''));
  const [source, setSource] = useState(String(initial.source ?? ''));
  const [note, setNote] = useState(String(initial.note ?? ''));
  const [err, setErr] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!deadline.trim()) {
          setErr('Hạn xác thực là bắt buộc — để trống thì xóa key này khỏi cấu hình.');
          return;
        }
        setErr('');
        onSave(
          stripEmpty({ deadline: deadline.trim(), source: source.trim(), note: note.trim() }),
        );
      }}
    >
      <p className="text-xs text-muted-foreground">
        Mốc hạn xác thực định danh điện tử hiển thị trên trang Quy định định danh. Chưa cấu
        hình → trang báo "chưa xác nhận" thay vì tự suy diễn ngày hạn.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hạn xác thực" required>
          <Input
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            disabled={!canManage}
          />
        </Field>
        <Field label="Nguồn tham chiếu" hint="vd: văn bản/quyết định — tối đa 300 ký tự">
          <Input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            disabled={!canManage}
            maxLength={300}
          />
        </Field>
      </div>
      <Field label="Ghi chú" hint="tối đa 500 ký tự">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={!canManage}
          maxLength={500}
        />
      </Field>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

// ---------- Shared bits ----------
