import { Field, Input, Select } from '@/components/shared/Field';
import type { DocMetaLegalStatus } from '@/api/models';
import { DocMetaLegalStatus as Legal } from '@/api/models';
import { LICENSE_CLASSES } from '@/components/features/admin/documents/document-helpers';
import { type MetaFields } from '@/components/features/admin/documents/document-metadata';

export function MetaFieldset({
  meta,
  onChange,
  isRegulation,
}: {
  meta: MetaFields;
  onChange: (m: MetaFields) => void;
  isRegulation: boolean;
}) {
  const set = (k: keyof MetaFields, v: string) => onChange({ ...meta, [k]: v });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Môn học / nội dung liên quan">
        <Input value={meta.subject} onChange={(e) => set('subject', e.target.value)} />
      </Field>
      <Field label="Hạng đào tạo">
        <Select value={meta.license_class} onChange={(e) => set('license_class', e.target.value)}>
          <option value="">— Không áp dụng —</option>
          {LICENSE_CLASSES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </Field>
      {isRegulation && (
        <>
          <Field label="Số hiệu văn bản">
            <Input value={meta.doc_no} onChange={(e) => set('doc_no', e.target.value)} />
          </Field>
          <Field label="Nguồn tham chiếu">
            <Input value={meta.source} onChange={(e) => set('source', e.target.value)} />
          </Field>
          <Field label="Ngày ban hành">
            <Input
              type="date"
              value={meta.issued_date}
              onChange={(e) => set('issued_date', e.target.value)}
            />
          </Field>
          <Field label="Ngày hiệu lực">
            <Input
              type="date"
              value={meta.effective_date}
              onChange={(e) => set('effective_date', e.target.value)}
            />
          </Field>
          <Field label="Trạng thái văn bản" hint="Mặc định: chưa xác nhận (tham khảo)">
            <Select
              value={meta.legal_status}
              onChange={(e) => set('legal_status', e.target.value as DocMetaLegalStatus)}
            >
              <option value="">— Mặc định —</option>
              <option value={Legal.UNVERIFIED}>Chưa xác nhận — tham khảo</option>
              <option value={Legal.VERIFIED}>Đã xác nhận</option>
            </Select>
          </Field>
          <Field label="Tóm tắt nội dung" className="sm:col-span-2">
            <Input value={meta.summary} onChange={(e) => set('summary', e.target.value)} />
          </Field>
        </>
      )}
      <Field label="Mô tả" className="sm:col-span-2">
        <Input value={meta.description} onChange={(e) => set('description', e.target.value)} />
      </Field>
    </div>
  );
}
