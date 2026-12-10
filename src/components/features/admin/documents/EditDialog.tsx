import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { getErrorMessage } from '@/utils/error';
import { useUpdateDocument } from '@/api/endpoints/documents/documents';
import type { DocMeta, Document } from '@/api/models';
import { type MetaFields, metaFrom, metaPatch } from '@/components/features/admin/documents/document-metadata';
import { MetaFieldset } from '@/components/features/admin/documents/MetaFieldset';

export function EditDialog({
  doc,
  courseOptions,
  onOpenChange,
  onDone,
}: {
  doc: Document | null;
  courseOptions: { id: string; label: string }[];
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const update = useUpdateDocument();
  const [title, setTitle] = useState(doc?.title ?? '');
  const [courseId, setCourseId] = useState(doc?.course_id ?? '');
  const [meta, setMeta] = useState<MetaFields>(() => metaFrom(doc?.meta));
  const submit = async () => {
    if (!doc?.id) return;
    try {
      const patch = metaPatch(meta);
      const cur = metaPatch(metaFrom(doc.meta));
      const changed: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch))
        if (JSON.stringify(v) !== JSON.stringify(cur[k])) changed[k] = v;
      for (const k of Object.keys(cur)) if (!(k in patch)) changed[k] = null;
      await update.mutateAsync({
        id: doc.id,
        data: {
          ...(title.trim() && title !== doc.title ? { title: title.trim() } : {}),
          ...(courseId !== (doc.course_id ?? '')
            ? courseId
              ? { course_id: courseId }
              : { clear_course: true }
            : {}),
          ...(Object.keys(changed).length ? { meta: changed as DocMeta } : {}),
        },
      });
      toast.success('Đã cập nhật tài liệu');
      onDone();
      onOpenChange(false);
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };
  return (
    <FormDialog
      open={!!doc}
      onOpenChange={onOpenChange}
      pending={update.isPending}
      title={`Chỉnh sửa — ${doc?.title ?? ''}`}
      description="PATCH theo field — trường để trống giữ nguyên giá trị cũ."
    >
      <div className="space-y-3 p-1">
        <Field label="Tên tài liệu" required>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Khóa học" hint="Để trống + lưu = chuyển về dùng chung">
          <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">— Dùng chung —</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <MetaFieldset
          meta={meta}
          onChange={setMeta}
          isRegulation={doc?.category === 'REGULATION'}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={update.isPending}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={update.isPending}>
            {update.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}
