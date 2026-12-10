import { useState } from 'react';
import { Field, Input } from '@/components/shared/Field';
import { type FormProps } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

export function InstructorCodeForm({ initial, onSave, pending, canManage }: FormProps) {
  const [unit, setUnit] = useState(String(initial.unit_code ?? ''));
  const [err, setErr] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = unit.trim().toUpperCase();
        if (!v) {
          setErr('Mã đơn vị là bắt buộc — để trống thì xóa key này khỏi cấu hình.');
          return;
        }
        if (v.length > 20 || !/^[A-Z0-9\-_]+$/.test(v)) {
          setErr('Chỉ chữ hoa A–Z, số 0–9, "-" hoặc "_"; tối đa 20 ký tự.');
          return;
        }
        setErr('');
        onSave({ unit_code: v });
      }}
    >
      <p className="text-xs text-muted-foreground">
        Khi đã cấu hình, hệ thống tự sinh <b>mã giáo viên nội bộ</b> dạng
        "{'{'}đơn vị{'}'}-{'{'}năm{'}'}-{'{'}số thứ tự{'}'}" cho giáo viên mới tạo — không thay
        đổi giáo viên cũ và không thay mã giáo viên do Sở cấp (nhập tay ở hồ sơ giáo viên).
        Độ dài số thứ tự và quy tắc reset theo năm đang chờ xác nhận nghiệp vụ.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Mã đơn vị"
          required
          hint="vd: TT01 — chỉ dùng làm tiền tố mã nội bộ, không phải mã cơ sở Sở cấp"
        >
          <Input
            value={unit}
            onChange={(e) => setUnit(e.target.value.toUpperCase())}
            disabled={!canManage}
            placeholder="Chưa cấu hình"
            maxLength={20}
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}
