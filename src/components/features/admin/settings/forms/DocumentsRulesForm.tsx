import { useState } from 'react';
import { Field, Input } from '@/components/shared/Field';
import { type FormProps } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

export function DocumentsRulesForm({ initial, onSave, pending, canManage }: FormProps) {
  const join = (v: unknown) => (Array.isArray(v) ? v.map(String).join(', ') : '');
  const [required, setRequired] = useState(() => join(initial.required));
  const [paperNot, setPaperNot] = useState(() => join(initial.paper_not_allowed));
  const [err, setErr] = useState('');
  const parseList = (v: string) =>
    v
      .split(/[\n,]/)
      .map((x) => x.trim())
      .filter(Boolean);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const req = parseList(required);
        const notAllowed = parseList(paperNot);
        const bad = [...req, ...notAllowed].find((x) => !/^[a-zA-Z0-9_-]{1,50}$/.test(x));
        if (bad) {
          setErr(`Mã loại giấy tờ không hợp lệ: "${bad}" — chỉ dùng chữ cái không dấu, số, gạch dưới hoặc gạch ngang (tối đa 50 ký tự).`);
          return;
        }
        setErr('');
        onSave({ required: req, paper_not_allowed: notAllowed });
      }}
    >
      <Field
        label="Loại giấy tờ bắt buộc (mỗi dòng một mã, hoặc ngăn cách bằng dấu phẩy)"
        hint="Ví dụ: cccd, giay_kham_sk, anh_the — để trống nếu chưa áp dụng kiểm tra tự động."
      >
        <Input
          value={required}
          onChange={(e) => setRequired(e.target.value)}
          disabled={!canManage}
          placeholder="cccd, giay_kham_sk"
        />
      </Field>
      <Field
        label="Loại giấy tờ bắt buộc có tệp điện tử (không tính bản giấy)"
        hint="Những loại giấy tờ bắt buộc phải tải tệp đính kèm lên hệ thống."
      >
        <Input
          value={paperNot}
          onChange={(e) => setPaperNot(e.target.value)}
          disabled={!canManage}
        />
      </Field>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}

// quality.targets — mục tiêu chất lượng (tỷ lệ 0–1 + ngưỡng 1–5);
// trường trống = chưa xác nhận → dashboard hiển thị thay vì tự
// đặt ngưỡng. Lưu toàn bộ payload kể cả field rỗng bỏ qua.