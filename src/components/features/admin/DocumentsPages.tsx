import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { useServerList } from '@/hooks/use-server-list';
import { hasPermission } from '@/auth/permissions';
import { getErrorMessage } from '@/utils/error';
import { useAuthStore } from '@/stores/auth';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListDocumentsQueryKey,
  useDeleteDocument,
  useListDocuments,
  useUpdateDocument,
  useUploadDocument,
  downloadDocument,
} from '@/api/endpoints/documents/documents';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import { useDashboardQuality } from '@/api/endpoints/dashboard/dashboard';
import { useListEnrollments } from '@/api/endpoints/enrollments/enrollments';
import { useSetSatisfaction } from '@/api/endpoints/enrollments/enrollments';
import type {
  DocMeta,
  Document,
  DocMetaLegalStatus,
  Enrollment,
  DocumentUploadRequestCategory,
} from '@/api/models';
import {
  DocMetaLegalStatus as Legal,
  DocumentUploadRequestCategory as UploadCat,
} from '@/api/models';
import { fmtDate, fmtDateTime, CATEGORY_LABELS } from './format';
import { LegalStatusBadge } from './common';
const UPLOAD_CATEGORIES: DocumentUploadRequestCategory[] = [
  UploadCat.LESSON_PLAN,
  UploadCat.TEXTBOOK,
  UploadCat.FORM_TEMPLATE,
  UploadCat.REGULATION,
  UploadCat.ATTACHMENT,
  UploadCat.OTHER,
];
const LICENSE_CLASSES = ['A1', 'A', 'B', 'C1', 'C', 'D1', 'D2', 'D', 'E', 'F'];

function fmtSize(b?: number | null): string {
  if (b == null) return '—';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function pct(v?: number | null): string {
  return v == null ? '—' : `${(v * 100).toFixed(1)}%`;
}

function useCourseOptions(enabled: boolean) {
  const q = useListCourses({ per_page: 100, sort: 'code' }, { query: { enabled } });
  return useMemo(
    () => (q.data?.data ?? []).map((c) => ({ id: c.id!, label: `${c.code} — ${c.name ?? ''}` })),
    [q.data],
  );
}

async function openDownload(id: string) {
  const res = await downloadDocument(id);
  const url = res.data?.url;
  if (url) window.open(url, '_blank', 'noopener');
  else toast.error('Không lấy được liên kết tải');
}

interface MetaFields {
  description: string;
  subject: string;
  license_class: string;
  doc_no: string;
  issued_date: string;
  effective_date: string;
  source: string;
  summary: string;
  legal_status: DocMetaLegalStatus | '';
}
const EMPTY_META: MetaFields = {
  description: '',
  subject: '',
  license_class: '',
  doc_no: '',
  issued_date: '',
  effective_date: '',
  source: '',
  summary: '',
  legal_status: '',
};
function metaFrom(m?: DocMeta): MetaFields {
  return {
    description: m?.description ?? '',
    subject: m?.subject ?? '',
    license_class: m?.license_class ?? '',
    doc_no: m?.doc_no ?? '',
    issued_date: m?.issued_date ?? '',
    effective_date: m?.effective_date ?? '',
    source: m?.source ?? '',
    summary: m?.summary ?? '',
    legal_status: m?.legal_status ?? '',
  };
}
/** Chỉ field có giá trị mới vào patch — merge phía BE giữ field cũ. */
function metaPatch(f: MetaFields): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) if (v !== '') out[k] = v;
  return out;
}

function MetaFieldset({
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

function UploadDialog({
  open,
  onOpenChange,
  courseOptions,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courseOptions: { id: string; label: string }[];
  onDone: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentUploadRequestCategory>(UploadCat.OTHER);
  const [courseId, setCourseId] = useState('');
  const [meta, setMeta] = useState<MetaFields>(EMPTY_META);
  const upload = useUploadDocument();
  const submit = async () => {
    if (!file || !title.trim()) {
      toast.error('Chọn file và nhập tên tài liệu');
      return;
    }
    try {
      const m = metaPatch(meta);
      await upload.mutateAsync({
        data: {
          file,
          category,
          title: title.trim(),
          ...(courseId ? { course_id: courseId } : {}),
          ...(Object.keys(m).length ? { meta: JSON.stringify(m) } : {}),
        },
      });
      toast.success('Đã tải lên tài liệu');
      onDone();
      onOpenChange(false);
      setFile(null);
      setTitle('');
      setMeta(EMPTY_META);
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Tải lên tài liệu"
      description="File đi vào private bucket; kiểm tra định dạng & nội dung phía máy chủ."
    >
      <div className="space-y-3 p-1">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="File" required>
            <Input
              type="file"
              aria-label="File tài liệu"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Field label="Loại tài liệu" required>
            <Select
              aria-label="Loại tài liệu"
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentUploadRequestCategory)}
            >
              {UPLOAD_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tên tài liệu" required className="sm:col-span-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Khóa học" hint="Bỏ trống = dùng chung" className="sm:col-span-2">
            <Select
              aria-label="Khóa học"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">— Dùng chung —</option>
              {courseOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <MetaFieldset meta={meta} onChange={setMeta} isRegulation={category === UploadCat.REGULATION} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={upload.isPending}>
            <Upload size={15} /> {upload.isPending ? 'Đang tải…' : 'Tải lên'}
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

function EditDialog({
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
      for (const k of Object.keys(cur))
        if (!(k in patch)) changed[k] = null;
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
          isRegulation={doc?.category === "REGULATION"}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={update.isPending}>
            {update.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

function DetailDialog({ doc, onOpenChange }: { doc: Document | null; onOpenChange: (o: boolean) => void }) {
  const m = doc?.meta;
  return (
    <FormDialog open={!!doc} onOpenChange={onOpenChange} title={doc?.title ?? 'Chi tiết'}>
      <dl className="grid gap-x-6 gap-y-2 p-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Loại</dt>
          <dd>{CATEGORY_LABELS[doc?.category ?? ''] ?? doc?.category}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Khóa học</dt>
          <dd>{doc?.course_code ?? 'Dùng chung'}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Dung lượng</dt>
          <dd>{fmtSize(doc?.file_size)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Cập nhật</dt>
          <dd>{fmtDateTime(doc?.updated_at)}</dd>
        </div>
        {m?.subject && (
          <div>
            <dt className="text-muted-foreground">Môn/nội dung</dt>
            <dd>{m.subject}</dd>
          </div>
        )}
        {m?.license_class && (
          <div>
            <dt className="text-muted-foreground">Hạng</dt>
            <dd>{m.license_class}</dd>
          </div>
        )}
        {m?.doc_no && (
          <div>
            <dt className="text-muted-foreground">Số hiệu</dt>
            <dd>{m.doc_no}</dd>
          </div>
        )}
        {m?.issued_date && (
          <div>
            <dt className="text-muted-foreground">Ban hành</dt>
            <dd>{fmtDate(m.issued_date)}</dd>
          </div>
        )}
        {m?.effective_date && (
          <div>
            <dt className="text-muted-foreground">Hiệu lực</dt>
            <dd>{fmtDate(m.effective_date)}</dd>
          </div>
        )}
        {m?.source && (
          <div>
            <dt className="text-muted-foreground">Nguồn</dt>
            <dd>{m.source}</dd>
          </div>
        )}
        {doc?.category === 'REGULATION' && (
          <div>
            <dt className="text-muted-foreground">Trạng thái</dt>
            <dd>
              <LegalStatusBadge status={m?.legal_status} />
            </dd>
          </div>
        )}
        {(m?.summary || m?.description) && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{m?.summary ? 'Tóm tắt' : 'Mô tả'}</dt>
            <dd>{m.summary ?? m.description}</dd>
          </div>
        )}
        {!!m?.milestones?.length && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Mốc lộ trình</dt>
            <dd>
              <ul className="list-disc pl-5">
                {m.milestones.map((ms, i) => (
                  <li key={i}>
                    {fmtDate(ms.date)} — {ms.label}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </FormDialog>
  );
}

export function DocumentsPage() {
  const list = useServerList<{
    category?: string;
    course_id?: string;
    license_class?: string;
  }>({ perPage: 10, sort: 'created_at', order: 'desc' });
  const query = useListDocuments(list.params);
  const qc = useQueryClient();
  const permissions = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(permissions, 'document:write');
  const canCourseRead = hasPermission(permissions, 'course:read');
  const courseOptions = useCourseOptions(canCourseRead);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewing, setViewing] = useState<Document | null>(null);
  const [editing, setEditing] = useState<Document | null>(null);
  const [deleting, setDeleting] = useState<Document | null>(null);
  const del = useDeleteDocument();
  const invalidate = () =>
    qc.invalidateQueries({ queryKey: getListDocumentsQueryKey(list.params) }).then(() =>
      query.refetch(),
    );

  const columns: ServerColumn<Document>[] = [
    {
      id: 'title',
      header: 'Tên tài liệu',
      sortKey: 'title',
      cell: (d) => (
        <button className="text-left font-medium hover:underline" onClick={() => setViewing(d)}>
          {d.title}
        </button>
      ),
    },
    {
      id: 'cat',
      header: 'Loại',
      cell: (d) => CATEGORY_LABELS[d.category ?? ''] ?? d.category,
    },
    { id: 'course', header: 'Khóa học', cell: (d) => d.course_code ?? 'Dùng chung' },
    { id: 'cls', header: 'Hạng', cell: (d) => d.meta?.license_class ?? '—' },
    { id: 'size', header: 'Dung lượng', cell: (d) => fmtSize(d.file_size) },
    {
      id: 'upd',
      header: 'Cập nhật',
      sortKey: 'updated_at',
      cell: (d) => fmtDateTime(d.updated_at),
    },
    {
      id: 'act',
      header: '',
      cell: (d) => (
        <span className="flex gap-1">
          <Button
            variant="ghost"
            aria-label={`Tải ${d.title}`}
            onClick={() => d.id && openDownload(d.id)}
          >
            <Download size={15} />
          </Button>
          {canWrite && (
            <>
              <Button
                variant="ghost"
                aria-label={`Sửa ${d.title}`}
                onClick={() => setEditing(d)}
              >
                <Pencil size={15} />
              </Button>
              <Button
                variant="ghost"
                aria-label={`Xoá ${d.title}`}
                onClick={() => setDeleting(d)}
              >
                <Trash2 size={15} />
              </Button>
            </>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Loại tài liệu" className="w-44">
          <Select
            aria-label="Lọc loại tài liệu"
            value={list.filters.category ?? ''}
            onChange={(e) => list.setFilter('category', e.target.value || undefined)}
          >
            <option value="">Tất cả</option>
            {UPLOAD_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Khóa học" className="w-56">
          <Select
            aria-label="Lọc khóa học"
            value={list.filters.course_id ?? ''}
            onChange={(e) => list.setFilter('course_id', e.target.value || undefined)}
          >
            <option value="">Tất cả</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Hạng đào tạo" className="w-32">
          <Select
            aria-label="Lọc hạng đào tạo"
            value={list.filters.license_class ?? ''}
            onChange={(e) => list.setFilter('license_class', e.target.value || undefined)}
          >
            <option value="">Tất cả</option>
            {LICENSE_CLASSES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        {canWrite && (
          <Button onClick={() => setUploadOpen(true)} className="ml-auto">
            <Plus size={15} /> Tải lên tài liệu
          </Button>
        )}
      </div>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(d) => d.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm theo tên tài liệu..."
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        courseOptions={courseOptions}
        onDone={invalidate}
      />
      <EditDialog
        doc={editing}
        courseOptions={courseOptions}
        onOpenChange={() => setEditing(null)}
        onDone={invalidate}
      />
      <DetailDialog doc={viewing} onOpenChange={() => setViewing(null)} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Xoá tài liệu?"
        description={`Tài liệu "${deleting?.title}" sẽ bị xoá mềm — file vật lý giữ nguyên theo chính sách lưu trữ.`}
        onConfirm={async () => {
          try {
            await del.mutateAsync({ id: deleting!.id! });
            toast.success('Đã xoá tài liệu');
            setDeleting(null);
            invalidate();
          } catch (e) {
            toast.error(getErrorMessage(e));
          }
        }}
      />
    </div>
  );
}

/** Quy định & lộ trình — documents category=REGULATION + trạng thái pháp lý. */
export function RegulationsPage() {
  const list = useServerList<Record<string, never>>({
    perPage: 10,
    sort: 'updated_at',
    order: 'desc',
    filters: {},
  });
  const params = { ...list.params, category: 'REGULATION' as const };
  const query = useListDocuments(params);
  const permissions = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(permissions, 'document:write');
  const courseOptions = useCourseOptions(hasPermission(permissions, 'course:read'));
  const qc = useQueryClient();
  const [viewing, setViewing] = useState<Document | null>(null);
  const [editing, setEditing] = useState<Document | null>(null);
  const invalidate = () => qc.invalidateQueries().then(() => query.refetch());

  const columns: ServerColumn<Document>[] = [
    {
      id: 'doc_no',
      header: 'Số hiệu',
      cell: (d) => d.meta?.doc_no ?? '—',
    },
    {
      id: 'title',
      header: 'Tên văn bản',
      sortKey: 'title',
      cell: (d) => (
        <button className="text-left font-medium hover:underline" onClick={() => setViewing(d)}>
          {d.title}
        </button>
      ),
    },
    { id: 'issued', header: 'Ban hành', cell: (d) => fmtDate(d.meta?.issued_date) },
    { id: 'eff', header: 'Hiệu lực', cell: (d) => fmtDate(d.meta?.effective_date) },
    { id: 'src', header: 'Nguồn', cell: (d) => d.meta?.source ?? '—' },
    {
      id: 'status',
      header: 'Trạng thái',
      cell: (d) => <LegalStatusBadge status={d.meta?.legal_status} />,
    },
    {
      id: 'ms',
      header: 'Mốc lộ trình',
      cell: (d) => d.meta?.milestones?.length ?? 0,
    },
    {
      id: 'act',
      header: '',
      cell: (d) => (
        <span className="flex gap-1">
          <Button
            variant="ghost"
            aria-label={`Tải ${d.title}`}
            onClick={() => d.id && openDownload(d.id)}
          >
            <Download size={15} />
          </Button>
          {canWrite && (
            <Button
              variant="ghost"
              aria-label={`Sửa ${d.title}`}
              onClick={() => setEditing(d)}
            >
              <Pencil size={15} />
            </Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Văn bản chưa xác nhận chỉ mang tính tham khảo — trạng thái pháp lý do người quản trị đánh
        dấu, hệ thống không tự suy diễn quy định hiện hành.
      </p>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(d) => d.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm theo tên/số hiệu..."
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      <DetailDialog doc={viewing} onOpenChange={() => setViewing(null)} />
      <EditDialog
        doc={editing}
        courseOptions={courseOptions}
        onOpenChange={() => setEditing(null)}
        onDone={invalidate}
      />
    </div>
  );
}

function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Quality Dashboard — tỷ lệ đạt lần đầu + hài lòng + chỉ tiêu (BC-06 §7). */
export function QualityDashboardPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [courseId, setCourseId] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const permissions = useAuthStore((s) => s.permissions);
  const courseOptions = useCourseOptions(hasPermission(permissions, 'course:read'));
  const instructors = useListInstructors(
    { per_page: 100, sort: 'code' },
    { query: { enabled: hasPermission(permissions, 'instructor:read') } },
  );
  const params = {
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(courseId ? { course_id: courseId } : {}),
    ...(instructorId ? { instructor_id: instructorId } : {}),
  };
  const q = useDashboardQuality(params);
  const r = q.data?.data;
  const a = r?.attempts;
  const s = r?.satisfaction;
  const t = r?.targets;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Từ ngày">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Đến ngày">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Khóa học" className="w-56">
          <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">Tất cả</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Giáo viên" className="w-56">
          <Select value={instructorId} onChange={(e) => setInstructorId(e.target.value)}>
            <option value="">Tất cả</option>
            {(instructors.data?.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.code} — {i.full_name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {q.isError && (
        <div role="alert" className="rounded-md border p-4 text-sm">
          <p className="text-destructive">{getErrorMessage(q.error)}</p>
          <Button variant="outline" className="mt-2" onClick={() => q.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {q.isPending && <p className="text-sm">Đang tải...</p>}

      {r && (
        <>
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">
            Kết quả sát hạch
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Lượt thi hợp lệ"
              value={String(a?.valid_attempts ?? 0)}
              sub={`${a?.pass_attempts ?? 0} đạt · ${a?.distinct_students ?? 0} HV`}
            />
            <StatTile
              label="Tỷ lệ đạt chung"
              value={pct(a?.overall_pass_rate)}
              sub={`${a?.pass_attempts ?? 0}/${a?.valid_attempts ?? 0} lượt`}
            />
            <StatTile
              label="Đạt sát hạch lần đầu"
              value={pct(a?.first_attempt_pass_rate)}
              sub={`${a?.first_attempt_pass ?? 0}/${a?.first_attempt_denom ?? 0} lượt đầu`}
            />
            <StatTile
              label="Đạt cuối cùng"
              value={pct(a?.final_pass_rate)}
              sub={`${a?.final_pass ?? 0}/${a?.first_attempt_denom ?? 0} enrollment`}
            />
            <StatTile
              label="Vắng thi"
              value={String(a?.absent_count ?? 0)}
              sub="Tham khảo — không vào mẫu số"
            />
            <StatTile
              label="Thiếu lịch sử thi"
              value={String(a?.missing_history ?? 0)}
              sub="Enrollment chưa có lượt SH hợp lệ trong hệ thống"
            />
            <StatTile
              label="Lượt đầu là vắng"
              value={String(a?.absent_first_slot ?? 0)}
              sub="Cần kiểm tra thứ tự lần thi"
            />
            <StatTile
              label="Chỉ tiêu đạt lần đầu"
              value={r.targets_configured ? pct(t?.first_attempt_pass_target) : 'Chưa cấu hình'}
              sub="quality.targets trong Settings"
            />
          </div>

          <h2 className="text-sm font-semibold uppercase text-muted-foreground">
            Mức độ hài lòng
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label="HV được khảo sát" value={String(s?.surveyed ?? 0)} />
            <StatTile
              label="Đã đánh giá"
              value={String(s?.responded ?? 0)}
              sub={`Tỷ lệ phản hồi ${pct(s?.response_rate)}`}
            />
            <StatTile label="Điểm TB (1–5)" value={s?.avg_score?.toFixed(2) ?? '—'} />
            <StatTile
              label="Tỷ lệ hài lòng"
              value={s?.satisfied_rate == null ? 'Chưa xác định' : pct(s.satisfied_rate)}
              sub={
                s?.threshold_used == null
                  ? 'Ngưỡng hài lòng chưa xác nhận'
                  : `Ngưỡng ≥ ${s.threshold_used}`
              }
            />
          </div>

          {!!r.data_limitations?.length && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-medium">Hạn chế dữ liệu</p>
              <ul className="mt-1 list-disc pl-5">
                {r.data_limitations.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Đánh giá học viên — staff xem/ghi nhận satisfaction (enrollment:write). */
export function EvaluationsPage() {
  const list = useServerList<{ course_id?: string }>({ perPage: 10 });
  const query = useListEnrollments(list.params);
  const permissions = useAuthStore((s) => s.permissions);
  const canWrite = hasPermission(permissions, 'enrollment:write');
  const courseOptions = useCourseOptions(hasPermission(permissions, 'course:read'));
  const sat = useSetSatisfaction();
  const qc = useQueryClient();
  const [scoring, setScoring] = useState<Enrollment | null>(null);
  const [score, setScore] = useState(5);
  const columns: ServerColumn<Enrollment>[] = [
    { id: 'id', header: 'Enrollment', cell: (e) => e.id?.slice(0, 8) ?? '—' },
    { id: 'course', header: 'Khóa', cell: (e) => e.course_id?.slice(0, 8) ?? '—' },
    { id: 'step', header: 'Bước', cell: (e) => e.workflow_step ?? '—' },
    {
      id: 'sat',
      header: 'Điểm hài lòng',
      cell: (e) => (e.satisfaction_score == null ? '—' : `${e.satisfaction_score}/5`),
    },
    { id: 'upd', header: 'Cập nhật', cell: (e) => fmtDateTime(e.updated_at) },
    {
      id: 'act',
      header: '',
      cell: (e) =>
        canWrite && (
          <Button
            variant="outline"
            onClick={() => {
              setScoring(e);
              setScore(e.satisfaction_score ?? 5);
            }}
          >
            Ghi nhận đánh giá
          </Button>
        ),
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Khóa học" className="w-56">
          <Select
            aria-label="Lọc khóa học"
            value={list.filters.course_id ?? ''}
            onChange={(e) => list.setFilter('course_id', e.target.value || undefined)}
          >
            <option value="">Tất cả</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(e) => e.id ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
        onToggleSort={list.toggleSort}
        sort={list.sort}
        order={list.order}
      />
      <FormDialog
        open={!!scoring}
        onOpenChange={() => setScoring(null)}
        title="Ghi nhận đánh giá của học viên"
        description="Staff ghi nhận hộ — audit ghi self_service=false. Chính sách sửa sau khi gửi chưa xác nhận."
      >
        <div className="space-y-3 p-1">
          <Field label="Điểm hài lòng" required>
            <Select
              aria-label="Điểm hài lòng"
              value={score}
              onChange={(e) => setScore(Number(e.target.value))}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setScoring(null)}>
              Huỷ
            </Button>
            <Button
              disabled={sat.isPending}
              onClick={async () => {
                try {
                  await sat.mutateAsync({ id: scoring!.id!, data: { score } });
                  toast.success('Đã ghi nhận đánh giá');
                  setScoring(null);
                  qc.invalidateQueries();
                } catch (e) {
                  toast.error(getErrorMessage(e));
                }
              }}
            >
              Lưu
            </Button>
          </div>
        </div>
      </FormDialog>
    </div>
  );
}
