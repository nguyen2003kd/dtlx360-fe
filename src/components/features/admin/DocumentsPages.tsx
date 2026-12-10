import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { Field, Input, Select } from '@/components/shared/Field';
import { FileDropzone } from '@/components/shared/FileDropzone';
import { FormDialog } from '@/components/shared/FormDialog';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { useServerList } from '@/hooks/use-server-list';
import { hasPermission } from '@/auth/permissions';
import { getErrorMessage } from '@/utils/error';
import { fetchAllFiltered } from '@/lib/fetch-all';
import { workflowStepLabel } from '@/lib/workflow-steps';
import { useAuthStore } from '@/stores/auth';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListDocumentsQueryKey,
  useDeleteDocument,
  useListDocuments,
  useGetDocument,
  useUpdateDocument,
  useUploadDocument,
  downloadDocument,
} from '@/api/endpoints/documents/documents';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useListInstructors } from '@/api/endpoints/instructors/instructors';
import { listStudents, useListStudents, useUpdateStudent } from '@/api/endpoints/students/students';
import { useGetSetting } from '@/api/endpoints/settings/settings';
import type { Student } from '@/api/models';
import { useDashboardQuality } from '@/api/endpoints/dashboard/dashboard';
import { useListEnrollments } from '@/api/endpoints/enrollments/enrollments';
import { useSetSatisfaction } from '@/api/endpoints/enrollments/enrollments';
import type {
  DocMeta,
  Document,
  DocMetaLegalStatus,
  Enrollment,
  DocumentUploadRequestCategory,
  QualityBreakdownRow,
} from '@/api/models';
import {
  DocMetaLegalStatus as Legal,
  DocumentUploadRequestCategory as UploadCat,
} from '@/api/models';
import { fmtDate, fmtDateTime, CATEGORY_LABELS } from './format';
import { LegalStatusBadge } from './common';
import { ALLOWED_DOC_EXT, MAX_DOC_SIZE, prepareDocumentFile, validateUploadFile } from './upload';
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
    const fileErr = validateUploadFile(file.name, file.size);
    if (fileErr) {
      toast.error(fileErr);
      return;
    }
    // Kiểm tra và chuẩn bị tệp trước khi lưu (tối đa 100 MB).
    const prepared = await prepareDocumentFile(file);
    if (!prepared || prepared.size > MAX_DOC_SIZE) {
      toast.error('Không đọc được tệp hoặc dung lượng vượt quá 100 MB.');
      return;
    }
    try {
      const m = metaPatch(meta);
      await upload.mutateAsync({
        data: {
          file: prepared,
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
      pending={upload.isPending}
      title="Tải lên tài liệu"
      description="Tệp được lưu trữ bảo mật và kiểm tra định dạng phía máy chủ (tối đa 100 MB)."
    >
      <div className="space-y-3 p-1">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <span className="ui-field-label text-sm font-medium">
              Tệp tài liệu <span className="ui-required">*</span>
            </span>
            <FileDropzone
              file={file}
              onFileChange={(picked) => {
                setFile(picked);
                if (picked && !title.trim()) {
                  setTitle(picked.name.replace(/\.[^.]+$/, ''));
                }
              }}
              accept={ALLOWED_DOC_EXT.map((x) => `.${x}`).join(',')}
              disabled={upload.isPending}
              ariaLabel="File tài liệu"
              title="Kéo thả tài liệu vào đây"
              hint="hoặc nhấp để chọn từ máy tính · tự động tối ưu dung lượng ảnh"
              formats={['PDF', 'JPG/PNG', 'DOCX', 'XLSX', 'CSV']}
              maxSizeLabel="Tối đa 100 MB"
            />
          </div>
          <Field label="Tên tài liệu" required>
            <Input
              value={title}
              placeholder="Tự động gợi ý từ tên tệp hoặc nhập thủ công"
              onChange={(e) => setTitle(e.target.value)}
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
        <MetaFieldset
          meta={meta}
          onChange={setMeta}
          isRegulation={category === UploadCat.REGULATION}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={upload.isPending}>
            Huỷ
          </Button>
          <Button onClick={submit} loading={upload.isPending}>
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

function DetailDialog({
  doc: selected,
  onOpenChange,
}: {
  doc: Document | null;
  onOpenChange: (o: boolean) => void;
}) {
  const detail = useGetDocument(selected?.id ?? '', { query: { enabled: !!selected?.id } });
  const doc = detail.data?.data;
  const m = doc?.meta;
  return (
    <FormDialog open={!!selected} onOpenChange={onOpenChange} title={doc?.title ?? 'Chi tiết'}>
      {detail.isPending ? <p role="status">Đang tải tài liệu...</p> : detail.isError || !doc ?
        <p role="alert" className="text-sm text-destructive">{getErrorMessage(detail.error ?? new Error('Không có dữ liệu tài liệu.'))}</p> :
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
      </dl>}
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
    qc
      .invalidateQueries({ queryKey: getListDocumentsQueryKey(list.params) })
      .then(() => query.refetch());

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
      header: 'Thao tác',
      cell: (d) => (
        <span className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="ops-row-action"
            title={`Tải ${d.title}`}
            aria-label={`Tải ${d.title}`}
            onClick={() => d.id && openDownload(d.id)}
          >
            <Download size={15} />
          </Button>
          {canWrite && (
            <>
              <Button variant="ghost" size="icon" className="ops-row-action" title={`Sửa ${d.title}`} aria-label={`Sửa ${d.title}`} onClick={() => setEditing(d)}>
                <Pencil size={15} />
              </Button>
              <Button variant="ghost" size="icon" className="ops-row-action" title={`Xoá ${d.title}`} aria-label={`Xoá ${d.title}`} onClick={() => setDeleting(d)}>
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
        confirmLabel="Xóa tài liệu"
        tone="destructive"
        pending={del.isPending}
        description={`Tài liệu "${deleting?.title}" sẽ bị xoá mềm — file vật lý giữ nguyên theo chính sách lưu trữ.`}
        onConfirm={async () => {
          try {
            if (!deleting?.id || del.isPending || !canWrite) return;
            await del.mutateAsync({ id: deleting.id });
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
      header: 'Thao tác',
      cell: (d) => (
        <span className="flex gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="ops-row-action"
            title={`Tải ${d.title}`}
            aria-label={`Tải ${d.title}`}
            onClick={() => d.id && openDownload(d.id)}
          >
            <Download size={15} />
          </Button>
          {canWrite && (
            <Button variant="ghost" size="icon" className="ops-row-action" title={`Sửa ${d.title}`} aria-label={`Sửa ${d.title}`} onClick={() => setEditing(d)}>
              <Pencil size={15} />
            </Button>
          )}
        </span>
      ),
    },
  ];

  const [regTab, setRegTab] = useState<'regulations' | 'ekyc'>('regulations');
  return (
    <div className="space-y-4">
      <Tabs
        label="Quy định & Định danh"
        value={regTab}
        onChange={setRegTab}
        items={[
          { value: 'regulations', label: 'Văn bản quy định' },
          { value: 'ekyc', label: 'Lộ trình định danh điện tử (eKYC)' },
        ]}
      />
      {regTab === 'regulations' && (
        <>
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
        </>
      )}
      {regTab === 'ekyc' && <EkycRoadmapPanel permissions={permissions} />}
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

/* [Alignment-02 §10/HDSD §18.2 tr.40-41] Lộ trình định danh điện
   tử: countdown đọc từ settings.ekyc.roadmap (không hardcode — mốc
   01/01/2027 trong tài liệu chỉ là tham chiếu nghiệp vụ), số + danh
   sách học viên chưa xác thực, cập nhật trạng thái, xuất CSV theo
   phạm vi dữ liệu của tài khoản. */
function EkycRoadmapPanel({
  permissions,
}: {
  permissions: ReadonlySet<string>;
}) {
  const roadmap = useGetSetting('ekyc.roadmap');
  const canReadStudents = hasPermission(permissions, 'student:read');
  const canManage = hasPermission(permissions, 'student:manage');
  const unverified = useListStudents(
    { alert: 'ekyc_unverified' as never, per_page: 100 },
    { query: { enabled: canReadStudents } },
  );
  const update = useUpdateStudent();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Student | null>(null);
  const [method, setMethod] = useState('');
  const [verifiedAt, setVerifiedAt] = useState('');
  const [note, setNote] = useState('');

  const value = (roadmap.data?.data?.value ?? null) as {
    deadline?: string;
    source?: string;
    note?: string;
  } | null;
  const configured = !!roadmap.data?.data?.configured && !!value?.deadline;
  const daysLeft = configured
    ? Math.ceil(
        (new Date(value!.deadline!).getTime() - Date.now()) / 86400000,
      )
    : null;

  const students: Student[] = unverified.data?.data ?? [];
  const total = unverified.data?.meta?.total ?? students.length;

  const exportCsv = () => {
    const header = 'student_id,code,full_name,cccd_number,ekyc_status';
    const rows = students.map((s) =>
      [
        s.id ?? '',
        s.code ?? '',
        `"${(s.full_name ?? '').replace(/"/g, '""')}"`,
        s.cccd_number ?? '',
        ((s.ekyc_info as Record<string, unknown> | undefined)?.status as string) ??
          'UNVERIFIED',
      ].join(','),
    );
    const blob = new Blob(
      ['﻿' + [header, ...rows].join('\n')],
      { type: 'text/csv;charset=utf-8' },
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'hoc-vien-chua-xac-thuc.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const save = () => {
    if (!editing?.id) return;
    update.mutate(
      {
        id: editing.id,
        data: {
          ekyc_info: {
            status: 'VERIFIED',
            method: method || null,
            verified_at: verifiedAt || null,
            note: note || null,
          },
        },
      },
      {
        onSuccess: () => {
          setEditing(null);
          toast.success('Đã ghi nhận xác thực');
          void qc.invalidateQueries({ queryKey: ['/api/v1/students'] });
          void unverified.refetch();
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  return (
    <div className="rounded-md border p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-4">
        <h3 className="text-sm font-semibold">
          Lộ trình định danh điện tử
        </h3>
        {configured ? (
          <>
            <span className="text-sm">
              Hạn: <b>{fmtDate(value!.deadline)}</b>
            </span>
            <span className="text-sm">
              Còn lại:{' '}
              <b>
                {daysLeft! >= 0
                  ? `${daysLeft} ngày`
                  : `Quá hạn ${-daysLeft!} ngày`}
              </b>
            </span>
            {!!value?.source && (
              <span className="text-xs text-muted-foreground">
                Nguồn: {value.source}
              </span>
            )}
          </>
        ) : (
          <span className="rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">
            Chưa cấu hình mốc hạn định danh điện tử
          </span>
        )}
      </div>
      {canReadStudents && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">
              Học viên chưa xác thực:{' '}
              <b>{unverified.isPending ? '…' : total}</b>
            </span>
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={!students.length}
            >
              <Download className="h-4 w-4" /> Xuất danh sách (CSV)
            </Button>
            {/* HDSD §20.2 — sao chép toàn bộ danh sách chưa xác thực
                (alert=ekyc_unverified), không chỉ 100 dòng đã tải. */}
            <CopyTableButton
              label="Sao chép bảng"
              scope="filtered"
              headers={['Mã HV', 'Họ tên', 'CCCD', 'Trạng thái định danh']}
              rows={async () => {
                const { rows, truncated } = await fetchAllFiltered((p) =>
                  listStudents({ ...p, alert: 'ekyc_unverified' as never }),
                );
                if (truncated) {
                  toast.warning('Danh sách vượt 2.000 HV — chỉ sao chép phần đầu.');
                }
                return rows.map((s) => [
                  s.code ?? '',
                  s.full_name ?? '',
                  s.cccd_number ?? '',
                  ((s.ekyc_info as Record<string, unknown> | undefined)?.status as string) ??
                    'UNVERIFIED',
                ]);
              }}
            />
          </div>
          {students.length > 0 && (
            <div className="ops-data-table">
              <div className="ops-table-scroll max-h-72 overflow-auto">
                <table>
                  <thead>
                    <tr>
                      <th>Mã HV</th>
                      <th>Họ tên</th>
                      <th>CCCD</th>
                      {canManage && <th className="w-28 text-right">Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s) => (
                      <tr key={s.id}>
                        <td className="font-medium whitespace-nowrap">{s.code}</td>
                        <td>{s.full_name}</td>
                        <td className="whitespace-nowrap">{s.cccd_number ?? '—'}</td>
                        {canManage && (
                          <td className="text-right">
                            <Button
                              variant="outline"
                              onClick={() => {
                                const ek = (s.ekyc_info ?? {}) as Record<
                                  string,
                                  unknown
                                >;
                                setMethod((ek.method as string) ?? '');
                                setVerifiedAt(
                                  (ek.verified_at as string) ?? '',
                                );
                                setNote((ek.note as string) ?? '');
                                setEditing(s);
                              }}
                            >
                              Cập nhật
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
      {editing && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={`Ghi xác thực — ${editing.full_name}`}
          description="DTLX 360 chỉ ghi nhận trạng thái — không tích hợp VNeID/đầu đọc chip/nhận diện khuôn mặt."
        >
          <div className="grid gap-3">
            <Field label="Phương thức xác thực" required>
              <Select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option value="">— Chọn —</option>
                <option value="CHIP_READER">Đầu đọc chip</option>
                <option value="VNEID">VNeID</option>
                <option value="FACE_RECOGNITION">
                  Nhận diện khuôn mặt
                </option>
              </Select>
            </Field>
            <Field label="Ngày xác thực">
              <Input
                type="date"
                value={verifiedAt}
                onChange={(e) => setVerifiedAt(e.target.value)}
              />
            </Field>
            <Field label="Ghi chú">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>
                Huỷ
              </Button>
              <Button onClick={save} disabled={update.isPending || !method}>
                {update.isPending ? 'Đang lưu...' : 'Ghi xác thực'}
              </Button>
            </div>
          </div>
        </FormDialog>
      )}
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
/** Bảng breakdown chất lượng (theo khóa / theo hạng — HDSD §18.3). */
function QualityBreakdownTable({ rows }: { rows: QualityBreakdownRow[] }) {
  if (!rows.length)
    return <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>;
  return (
    <div className="ops-data-table">
      <div className="ops-table-scroll">
        <table>
          <thead>
            <tr>
              <th>Nhóm</th>
              <th className="text-right">Lượt đầu</th>
              <th className="text-right">Đạt</th>
              <th className="text-right">Tỷ lệ đạt lần đầu</th>
              <th className="text-right">Khảo sát</th>
              <th className="text-right">Điểm TB</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key ?? r.label}>
                <td>{r.label ?? r.key}</td>
                <td className="text-right tabular-nums">{r.first_attempt_denom ?? 0}</td>
                <td className="text-right tabular-nums">{r.first_attempt_pass ?? 0}</td>
                <td className="text-right tabular-nums">{pct(r.first_attempt_pass_rate)}</td>
                <td className="text-right tabular-nums">{r.surveyed ?? 0}</td>
                <td className="text-right tabular-nums">
                  {r.avg_score == null ? '—' : r.avg_score.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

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
  const instructorCodeMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const inst of instructors.data?.data ?? []) {
      if (inst.id && inst.code) m.set(inst.id, inst.code);
    }
    return m;
  }, [instructors.data]);
  const formatLimitation = (raw: string) => {
    if (raw.startsWith('lich_su_thieu:')) {
      return 'Một số hồ sơ từ bước 6 trở lên chưa có lượt sát hạch ghi nhận trong hệ thống (ví dụ hồ sơ chuyển tiếp hoặc chưa chốt kỳ thi).';
    }
    if (raw.startsWith('vang_thi:')) {
      return 'Các lượt vắng thi được tách riêng, không tính vào mẫu số tỷ lệ đạt.';
    }
    if (raw.startsWith('chi_tieu_chua_cau_hinh:')) {
      return 'Chưa cấu hình ngưỡng chỉ tiêu chất lượng tại Cài đặt hệ thống.';
    }
    return raw;
  };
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
  const [qualityTab, setQualityTab] = useState<'overview' | 'instructors' | 'courses' | 'classes'>('overview');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Từ ngày">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Đến ngày">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Khóa học">
          <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">Tất cả</option>
            {courseOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Giáo viên">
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
          <Tabs
            label="Phân tích chất lượng đào tạo"
            value={qualityTab}
            onChange={setQualityTab}
            items={[
              { value: 'overview', label: 'Chỉ số tổng hợp' },
              {
                value: 'instructors',
                label: `Giáo viên theo chỉ tiêu${(r.instructors ?? []).length ? ` (${(r.instructors ?? []).length})` : ''}`,
              },
              { value: 'courses', label: 'Thống kê theo khóa' },
              { value: 'classes', label: 'Thống kê theo hạng' },
            ]}
          />

          {qualityTab === 'overview' && (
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
                  sub="Thiết lập tại Cài đặt hệ thống"
                />
              </div>

              <h2 className="text-sm font-semibold uppercase text-muted-foreground">Mức độ hài lòng</h2>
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
                      <li key={i}>{formatLimitation(l)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {qualityTab === 'instructors' && (
            <>
              <h2 className="text-sm font-semibold uppercase text-muted-foreground">
                Giáo viên theo chỉ tiêu
              </h2>
              {!r.targets_configured ? (
                <p className="text-sm text-muted-foreground">
                  Chưa cấu hình chỉ tiêu chất lượng trong Cài đặt hệ thống — hệ thống chưa xếp loại
                  giáo viên dưới chỉ tiêu.
                </p>
              ) : (r.instructors ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Chưa có dữ liệu giáo viên.</p>
              ) : (
                <div className="ops-data-table">
                  <div className="ops-table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Mã GV</th>
                          <th>Họ tên</th>
                          <th className="text-right">Lượt đầu</th>
                          <th className="text-right">Đạt</th>
                          <th className="text-right">Tỷ lệ đạt lần đầu</th>
                          <th>Chỉ tiêu</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(r.instructors ?? []).map((i) => (
                          <tr
                            key={i.instructor_id}
                            className={i.below_target === true ? 'bg-red-50' : undefined}
                          >
                            <td>{(i.instructor_id && instructorCodeMap.get(i.instructor_id)) ?? i.instructor_id?.slice(0, 8)}</td>
                            <td>{i.instructor_name}</td>
                            <td className="text-right tabular-nums">
                              {i.first_attempt_denom ?? 0}
                            </td>
                            <td className="text-right tabular-nums">
                              {i.first_attempt_pass ?? 0}
                            </td>
                            <td className="text-right tabular-nums">
                              {pct(i.first_attempt_pass_rate)}
                            </td>
                            <td>
                              {i.below_target === true ? (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-medium text-red-800">
                                  Dưới chỉ tiêu
                                </span>
                              ) : (
                                <span className="text-xs text-muted-foreground">Đạt</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {qualityTab === 'courses' && (
            <>
              <h2 className="text-sm font-semibold uppercase text-muted-foreground">
                Thống kê theo khóa
              </h2>
              <QualityBreakdownTable rows={r.by_course ?? []} />
            </>
          )}

          {qualityTab === 'classes' && (
            <>
              <h2 className="text-sm font-semibold uppercase text-muted-foreground">
                Thống kê theo hạng đào tạo
              </h2>
              <QualityBreakdownTable rows={r.by_license_class ?? []} />
            </>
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
    { id: 'step', header: 'Bước', cell: (e) => workflowStepLabel(e.workflow_step) },
    {
      id: 'sat',
      header: 'Điểm hài lòng',
      cell: (e) => (e.satisfaction_score == null ? '—' : `${e.satisfaction_score}/5`),
    },
    { id: 'upd', header: 'Cập nhật', cell: (e) => fmtDateTime(e.updated_at) },
    {
      id: 'act',
      header: 'Thao tác',
      cell: (e) =>
        canWrite && (
          <Button
            variant="outline"
            size="sm"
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
        pending={sat.isPending}
        title="Ghi nhận đánh giá của học viên"
        description="Nhân viên trung tâm ghi nhận hộ phản hồi của học viên và lưu vết vào nhật ký hệ thống."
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
            <Button variant="outline" disabled={sat.isPending} onClick={() => setScoring(null)}>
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