import { useState } from 'react';
import { Field, Input } from '@/components/shared/Field';
import { type JsonMap, type FormProps, stripEmpty } from '@/components/features/admin/settings/settings-meta';
import { FormFooter } from '@/components/features/admin/settings/forms/FormFooter';

export function CenterInfoForm({ initial, onSave, pending, canManage }: FormProps) {
  const [v, setV] = useState<JsonMap>(initial);
  const [err, setErr] = useState('');
  const f = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((o) => ({ ...o, [k]: e.target.value }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!String(v.name ?? '').trim()) {
          setErr('Tên trung tâm là bắt buộc.');
          return;
        }
        setErr('');
        onSave(stripEmpty(v));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên trung tâm" required>
          <Input value={String(v.name ?? '')} onChange={f('name')} disabled={!canManage} />
        </Field>
        <Field label="Đơn vị chủ quản">
          <Input
            value={String(v.parent_org ?? '')}
            onChange={f('parent_org')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Mã cơ sở đào tạo">
          <Input
            value={String(v.facility_code ?? '')}
            onChange={f('facility_code')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Số GPHĐ đào tạo">
          <Input
            value={String(v.license_no ?? '')}
            onChange={f('license_no')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Giám đốc đứng tên">
          <Input
            value={String(v.director_name ?? '')}
            onChange={f('director_name')}
            disabled={!canManage}
          />
        </Field>
        <Field label="Điện thoại">
          <Input value={String(v.phone ?? '')} onChange={f('phone')} disabled={!canManage} />
        </Field>
        <Field label="Email">
          <Input value={String(v.email ?? '')} onChange={f('email')} disabled={!canManage} />
        </Field>
        <Field label="Địa chỉ">
          <Input value={String(v.address ?? '')} onChange={f('address')} disabled={!canManage} />
        </Field>
        <Field label="Nơi gửi Báo cáo 1">
          <Input
            value={String(v.report1_destination ?? '')}
            onChange={f('report1_destination')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Nơi đăng ký sát hạch">
          <Input
            value={String(v.exam_registration_place ?? '')}
            onChange={f('exam_registration_place')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Nơi sát hạch">
          <Input
            value={String(v.exam_place ?? '')}
            onChange={f('exam_place')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
        <Field label="Logo (file key)" hint="Object key trong kho tài liệu — upload qua phân hệ tài liệu.">
          <Input
            value={String(v.logo_file_key ?? '')}
            onChange={f('logo_file_key')}
            placeholder="Chưa cấu hình"
            disabled={!canManage}
          />
        </Field>
      </div>
      <FormFooter err={err} pending={pending} canManage={canManage} />
    </form>
  );
}
