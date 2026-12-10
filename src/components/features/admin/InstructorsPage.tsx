import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, FileSpreadsheet, History, Pencil, Plus, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useServerList } from '@/hooks/use-server-list';
import { applyServerValidation } from '@/lib/api-validation';
import { toApiError } from '@/lib/api-error';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  downloadInstructorDocument,
  getListInstructorsQueryKey,
  getGetInstructorQueryKey,
  useAddInstructorHistory,
  useCreateInstructor,
  useDeleteInstructor,
  useGetInstructor,
  useListInstructors,
  useUpdateInstructor,
  useUploadInstructorDocument,
} from '@/api/endpoints/instructors/instructors';
import { useListVehicles } from '@/api/endpoints/vehicles/vehicles';
import type { Instructor, InstructorCreateRequest, InstructorUpdateRequest } from '@/api/models';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from './common';
import { fmtDate, fmtDateTime } from './format';
import { DocumentsPanel } from './DocumentsPanel';

const INSTRUCTOR_TYPE_LABELS: Record<string, string> = {
  THEORY: 'Lý thuyết',
  PRACTICE: 'Thực hành',
  BOTH: 'Lý thuyết + Thực hành',
};
const EMPLOYMENT_LABELS: Record<string, string> = {
  OFFICIAL: 'Chính thức',
  CONTRACT: 'Hợp đồng',
  PARTTIME: 'Bán thời gian',
};
const INSTRUCTOR_STATUS_LABELS: Record<string, { label: string; tone: 'good' | 'bad' | 'muted' }> =
  {
    ACTIVE: { label: 'Đang làm', tone: 'good' },
    INACTIVE: { label: 'Nghỉ', tone: 'bad' },
  };
const LICENSE_CLASSES = ['B', 'B1', 'C', 'C1', 'CE', 'D', 'D1', 'D2', 'DE', 'E', 'F'];

const instructorStatusBadge = (s?: string) => {
  const meta = (s && INSTRUCTOR_STATUS_LABELS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
};

const formSchema = z.object({
  code: z.string().trim().min(1, 'Vui lòng nhập mã giáo viên').max(50),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  instructor_type: z.string().min(1, 'Chọn loại giáo viên'),
  license_class: z.string().max(10),
  vehicle_id: z.string(),
  cert_expires_at: z.string(),
  phone: z.string().max(20),
  has_zalo: z.boolean(),
  employment_type: z.string().max(20),
  status: z.string(),
  hired_at: z.string(),
  history_note: z.string().max(500, 'Tối đa 500 ký tự'),
});
type FormValues = z.infer<typeof formSchema>;

function VehiclePicker({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const canRead = hasPermission(
    useAuthStore((s) => s.permissions),
    'vehicle:read',
  );
  const vehicles = useListVehicles(
    { per_page: 100, status: 'ACTIVE', sort: 'plate_number' },
    { query: { enabled: canRead } },
  );
  if (!canRead) {
    return (
      <Field
        label="Mã xe phân công"
        error={error}
        hint="Không tải được danh sách xe — nhập trực tiếp mã định danh xe"
      >
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="uuid (để trống = không phân công)"
        />
      </Field>
    );
  }
  return (
    <Field label="Xe phân công" error={error}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">-- Không phân công --</option>
        {(vehicles.data?.data ?? []).map((v) => (
          <option key={v.id} value={v.id}>
            {v.plate_number} {v.license_class ? `(${v.license_class})` : ''}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function InstructorFormDialog({
  instructor,
  onClose,
}: {
  instructor: Instructor | null | 'new';
  onClose: () => void;
}) {
  const isNew = instructor === 'new';
  const editing = isNew ? null : instructor;
  const create = useCreateInstructor();
  const update = useUpdateInstructor();
  const pending = create.isPending || update.isPending;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: editing?.code ?? '',
      full_name: editing?.full_name ?? '',
      instructor_type: editing?.instructor_type ?? '',
      license_class: editing?.license_class ?? '',
      vehicle_id: editing?.vehicle_id ?? '',
      cert_expires_at: editing?.cert_expires_at?.slice(0, 10) ?? '',
      phone: editing?.phone ?? '',
      has_zalo: editing?.has_zalo ?? false,
      employment_type: editing?.employment_type ?? '',
      status: editing?.status ?? 'ACTIVE',
      hired_at: editing?.hired_at?.slice(0, 10) ?? '',
      history_note: '',
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    const onError = (err: unknown) => {
      const apiErr = toApiError(err);
      if (apiErr.code === 'CONFLICT') {
        setError('code', { type: 'server', message: 'Mã giáo viên đã tồn tại.' });
        return;
      }
      const mapped = applyServerValidation(err, setError);
      if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
    };
    const done = (msg: string) => () => {
      void queryClient.invalidateQueries({ queryKey: getListInstructorsQueryKey() });
      if (editing?.id)
        void queryClient.invalidateQueries({ queryKey: getGetInstructorQueryKey(editing.id) });
      toast.success(msg);
      onClose();
    };
    if (isNew) {
      const data: InstructorCreateRequest = {
        code: values.code.trim(),
        full_name: values.full_name.trim(),
        instructor_type: values.instructor_type as InstructorCreateRequest['instructor_type'],
        ...(values.license_class ? { license_class: values.license_class } : {}),
        ...(values.vehicle_id ? { vehicle_id: values.vehicle_id } : {}),
        ...(values.cert_expires_at ? { cert_expires_at: values.cert_expires_at } : {}),
        ...(values.phone ? { phone: values.phone } : {}),
        has_zalo: values.has_zalo,
        ...(values.employment_type
          ? {
              employment_type: values.employment_type as InstructorCreateRequest['employment_type'],
            }
          : {}),
        ...(values.hired_at ? { hired_at: values.hired_at } : {}),
      };
      create.mutate({ data }, { onSuccess: done(`Đã tạo giáo viên ${values.code}`), onError });
    } else if (editing?.id) {
      const data: InstructorUpdateRequest = {
        full_name: values.full_name.trim(),
        instructor_type: values.instructor_type as InstructorUpdateRequest['instructor_type'],
        license_class: values.license_class || null,
        ...(values.vehicle_id ? { vehicle_id: values.vehicle_id } : { clear_vehicle: true }),
        ...(values.cert_expires_at ? { cert_expires_at: values.cert_expires_at } : {}),
        phone: values.phone || null,
        has_zalo: values.has_zalo,
        employment_type: (values.employment_type ||
          null) as InstructorUpdateRequest['employment_type'],
        status: values.status as InstructorUpdateRequest['status'],
        ...(values.hired_at ? { hired_at: values.hired_at } : {}),
        ...(values.history_note ? { history_note: values.history_note } : {}),
      };
      update.mutate(
        { id: editing.id, data },
        { onSuccess: done('Đã cập nhật giáo viên'), onError },
      );
    }
  });

  return (
    <FormDialog
      open={instructor !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={isNew ? 'Thêm giáo viên' : `Sửa giáo viên ${editing?.code ?? ''}`}
      description="Lịch sử vào/ra được hệ thống tự động ghi nhận khi thay đổi trạng thái hoặc xe phân công."
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mã giáo viên (Sở cấp)" required={isNew} error={errors.code?.message}>
            <Input disabled={!isNew} placeholder="GV-001" {...register('code')} />
          </Field>
          <Field label="Họ tên" required error={errors.full_name?.message}>
            <Input {...register('full_name')} />
          </Field>
          <Field label="Loại giáo viên" required error={errors.instructor_type?.message}>
            <Select {...register('instructor_type')}>
              <option value="">-- Loại --</option>
              {Object.entries(INSTRUCTOR_TYPE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hạng đào tạo" error={errors.license_class?.message}>
            <Select {...register('license_class')}>
              <option value="">-- Hạng --</option>
              {LICENSE_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <VehiclePicker
            value={watch('vehicle_id')}
            onChange={(v) => setValue('vehicle_id', v)}
            error={errors.vehicle_id?.message}
          />
          <Field label="Hạn chứng chỉ" error={errors.cert_expires_at?.message}>
            <Input type="date" {...register('cert_expires_at')} />
          </Field>
          <Field label="Điện thoại" error={errors.phone?.message}>
            <Input {...register('phone')} />
          </Field>
          <Field label="Loại hợp đồng" error={errors.employment_type?.message}>
            <Select {...register('employment_type')}>
              <option value="">-- Loại hợp đồng --</option>
              {Object.entries(EMPLOYMENT_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày vào làm" error={errors.hired_at?.message}>
            <Input type="date" {...register('hired_at')} />
          </Field>
          {!isNew && (
            <>
              <Field label="Trạng thái" error={errors.status?.message}>
                <Select {...register('status')}>
                  {Object.entries(INSTRUCTOR_STATUS_LABELS).map(([v, m]) => (
                    <option key={v} value={v}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label="Ghi chú lịch sử"
                error={errors.history_note?.message}
                hint="Lưu kèm vào lịch sử khi thay đổi trạng thái hoặc xe phân công"
                className="sm:col-span-2"
              >
                <Input maxLength={500} {...register('history_note')} />
              </Field>
            </>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" {...register('has_zalo')} />
          Có Zalo
        </label>
        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? 'Đang lưu...' : isNew ? 'Tạo giáo viên' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function InstructorDocuments({
  instructorId,
  documents,
}: {
  instructorId: string;
  documents: Instructor['documents'];
}) {
  const permissions = useAuthStore((s) => s.permissions);
  const canUpload =
    hasPermission(permissions, 'instructor:manage') || hasPermission(permissions, 'document:write');
  const upload = useUploadInstructorDocument();
  const [downloading, setDownloading] = useState<string | null>(null);

  return (
    <DocumentsPanel
      documents={documents}
      canUpload={canUpload}
      canDownload
      uploading={upload.isPending}
      downloading={downloading}
      onUpload={(file, docType) => {
        if (upload.isPending) return;
        upload.mutate(
          { id: instructorId, data: { file, doc_type: docType } },
          {
            onSuccess: () => {
              void queryClient.invalidateQueries({
                queryKey: getGetInstructorQueryKey(instructorId),
              });
              toast.success(`Đã tải lên giấy tờ "${docType}"`);
            },
            onError: (err) => toast.error(getErrorMessage(err)),
          },
        );
      }}
      onDownload={(docType) => {
        setDownloading(docType);
        // Presigned URL 900s — xin mới mỗi lần, không lưu lại.
        downloadInstructorDocument(instructorId, docType)
          .then((res) => {
            const url = res.data?.url;
            if (url) window.open(url, '_blank', 'noopener');
            else toast.error('Không nhận được URL tải xuống.');
          })
          .catch((err) => toast.error(getErrorMessage(err)))
          .finally(() => setDownloading(null));
      }}
    />
  );
}

function InstructorHistory({ history }: { history: Instructor['history'] }) {
  const rows = history ?? [];
  if (!rows.length)
    return (
      <EmptyState title="Chưa có lịch sử vào/ra — hệ thống tự động ghi nhận khi đổi trạng thái hoặc xe." />
    );
  return (
    <div className="ops-table-scroll">
      <table>
        <thead>
          <tr>
            <th>Từ</th>
            <th>Đến</th>
            <th>Thời điểm</th>
            <th>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((h, i) => (
            <tr key={i}>
              <td>{h.from || '—'}</td>
              <td>{h.to || '—'}</td>
              <td>{fmtDateTime(h.at)}</td>
              <td>{h.note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Checklist tiêu chuẩn giáo viên theo Khoản 2 Điều 10 Nghị định 94/2025/NĐ-CP (HDSD §8.2);
 * lưu vào instructors.compliance.standard_checklist JSONB. */
const CHECKLIST_ITEMS: Array<[string, string]> = [
  ['trinh_do_chuyen_mon', 'Bằng tốt nghiệp trung cấp chuyên nghiệp trở lên (Khoản 2 Điều 10 NĐ 94)'],
  ['gplx', 'Giấy phép lái xe hạng tương ứng hoặc cao hơn hạng xe đào tạo (đủ thâm niên)'],
  ['chung_chi_gv', 'Giấy chứng nhận giáo viên dạy thực hành lái xe còn hiệu lực'],
  ['suc_khoe', 'Giấy khám sức khỏe đủ điều kiện hành nghề'],
  ['hop_dong', 'Hợp đồng lao động / hồ sơ nhân sự tại trung tâm'],
];

function ChecklistTab({ instructor }: { instructor: Instructor }) {
  const update = useUpdateInstructor();
  const canManage = hasPermission(
    useAuthStore((s) => s.permissions),
    'instructor:manage',
  );
  const current = (instructor.compliance?.standard_checklist ?? {}) as Record<string, boolean>;
  const [value, setValue] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(CHECKLIST_ITEMS.map(([k]) => [k, !!current[k]])),
  );
  const dirty = CHECKLIST_ITEMS.some(([k]) => !!value[k] !== !!current[k]);
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Checklist tiêu chuẩn giáo viên dạy lái xe theo Khoản 2 Điều 10 Nghị định 94.
      </p>
      {CHECKLIST_ITEMS.map(([key, label]) => (
        <label key={key} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-emerald-700"
            checked={!!value[key]}
            disabled={!canManage || update.isPending}
            onChange={(e) => setValue((v) => ({ ...v, [key]: e.target.checked }))}
          />
          {label}
        </label>
      ))}
      {canManage && (
        <Button
          disabled={!dirty || update.isPending}
          onClick={() =>
            update.mutate(
              { id: instructor.id ?? '', data: { standard_checklist: value } },
              {
                onSuccess: () => {
                  void queryClient.invalidateQueries({ queryKey: ['/api/v1/instructors'] });
                  if (instructor.id) {
                    void queryClient.invalidateQueries({
                      queryKey: getGetInstructorQueryKey(instructor.id),
                    });
                  }
                  toast.success('Đã lưu checklist tiêu chuẩn giáo viên');
                },
                onError: (err) => toast.error(getErrorMessage(err)),
              },
            )
          }
        >
          {update.isPending ? 'Đang lưu...' : 'Lưu checklist'}
        </Button>
      )}
    </div>
  );
}

function InstructorDetailDialog({
  instructorId,
  onClose,
}: {
  instructorId: string;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'info' | 'history' | 'documents' | 'checklist'>('info');
  const detail = useGetInstructor(instructorId);
  const t = detail.data?.data;
  const tabs = [
    ['info', 'Thông tin'],
    ['checklist', 'Checklist hồ sơ'],
    ['history', 'Lịch sử vào/ra'],
    ['documents', 'Hồ sơ'],
  ] as const;

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Giáo viên ${t?.code ?? ''}`}
    >
      <div className="mb-4 flex gap-1 border-b">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'border-b-2 px-3 py-2 text-sm font-medium',
              tab === key
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {detail.isPending && <Loading label="Đang tải chi tiết giáo viên..." />}
      {detail.isError && (
        <p role="alert" className="p-3 text-sm text-destructive">
          {getErrorMessage(detail.error)}
        </p>
      )}
      {t && tab === 'info' && (
        <div>
          <DetailRow label="Mã giáo viên">{t.code}</DetailRow>
          <DetailRow label="Mã nội bộ">
            {String(t.compliance?.internal_code ?? '') || (
              <span className="font-normal text-muted-foreground">
                Chưa cấp — cấu hình "Mã đơn vị" trong Cài đặt để tự sinh
              </span>
            )}
          </DetailRow>
          <DetailRow label="Họ tên">{t.full_name}</DetailRow>
          <DetailRow label="Loại giáo viên">
            {t.instructor_type ? INSTRUCTOR_TYPE_LABELS[t.instructor_type] : '—'}
          </DetailRow>
          <DetailRow label="Hạng đào tạo">{t.license_class || '—'}</DetailRow>
          <DetailRow label="Xe phân công">{t.vehicle_plate || t.vehicle_id || '—'}</DetailRow>
          <DetailRow label="Nhà đầu tư">
            {[t.investor_code, t.investor_name].filter(Boolean).join(' · ') || '—'}
          </DetailRow>
          <DetailRow label="Hạn chứng chỉ">{fmtDate(t.cert_expires_at)}</DetailRow>
          <DetailRow label="Điện thoại">{t.phone || '—'}</DetailRow>
          <DetailRow label="Zalo">{t.has_zalo ? 'Có' : 'Không'}</DetailRow>
          <DetailRow label="Loại hợp đồng">
            {t.employment_type ? EMPLOYMENT_LABELS[t.employment_type] : '—'}
          </DetailRow>
          <DetailRow label="Trạng thái">{instructorStatusBadge(t.status)}</DetailRow>
          <DetailRow label="Ngày vào làm">{fmtDate(t.hired_at)}</DetailRow>
        </div>
      )}
      {t && tab === 'checklist' && <ChecklistTab instructor={t} />}
      {t && tab === 'history' && <InstructorHistory history={t.history} />}
      {t && tab === 'documents' && t.id && (
        <InstructorDocuments instructorId={t.id} documents={t.documents} />
      )}
    </FormDialog>
  );
}

// InstructorHistoryDialog — [D] §8 Giáo viên: chọn ngày + Vào/Ra +
// ghi chú → ghi nhận sự kiện vào/ra trung tâm (dữ liệu lập báo cáo 1).
// Khác với đổi trạng thái trong form hồ sơ (stamp thời điểm hiện tại),
// dialog này cho phép ghi lùi ngày sự kiện.
function InstructorHistoryDialog({
  instructor,
  onClose,
}: {
  instructor: Instructor;
  onClose: () => void;
}) {
  const add = useAddInstructorHistory();
  const [direction, setDirection] = useState<'IN' | 'OUT'>(
    instructor.status === 'ACTIVE' ? 'OUT' : 'IN',
  );
  const [at, setAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (add.isPending || !instructor.id || !at) return;
    add.mutate(
      { id: instructor.id, data: { direction, at, note: note || undefined } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getListInstructorsQueryKey() });
          void queryClient.invalidateQueries({
            queryKey: getGetInstructorQueryKey(instructor.id!),
          });
          toast.success(
            direction === 'IN' ? 'Đã ghi nhận giáo viên vào trung tâm.' : 'Đã ghi nhận giáo viên ra khỏi trung tâm.',
          );
          onClose();
        },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <FormDialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title="Ghi nhận vào/ra trung tâm"
      description={`${instructor.code} — ${instructor.full_name ?? ''}`}
      className="max-w-md"
    >
      <div className="space-y-3">
        <Field label="Sự kiện" required>
          <Select
            value={direction}
            onChange={(e) => setDirection(e.target.value as 'IN' | 'OUT')}
          >
            <option value="IN">Vào trung tâm (chuyển sang Đang làm)</option>
            <option value="OUT">Ra khỏi trung tâm (chuyển sang Nghỉ)</option>
          </Select>
        </Field>
        <Field label="Ngày sự kiện" required hint="Có thể chọn ngày đã qua để ghi lùi.">
          <Input
            type="date"
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
        </Field>
        <Field label="Ghi chú">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="VD: nghỉ phép, hết hợp đồng..."
          />
        </Field>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={add.isPending || !at}>
            Ghi nhận
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

export default function InstructorsPage() {
  const list = useServerList<{
    status?: string;
    instructor_type?: string;
    license_class?: string;
  }>({ perPage: 10, sort: 'code' });
  const query = useListInstructors(list.params);
  const [form, setForm] = useState<Instructor | 'new' | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<Instructor | null>(null);
  const [deleting, setDeleting] = useState<Instructor | null>(null);
  const del = useDeleteInstructor();
  const permissions = useAuthStore((s) => s.permissions);
  const canVehicleRead = hasPermission(permissions, 'vehicle:read');
  const vehicles = useListVehicles(
    { per_page: 100, sort: 'plate_number' },
    { query: { enabled: canVehicleRead } },
  );
  const vehiclePlate = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of vehicles.data?.data ?? []) if (v.id) m.set(v.id, v.plate_number ?? '');
    return m;
  }, [vehicles.data]);

  const columns: ServerColumn<Instructor>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Mã GV',
        sortKey: 'code',
        cell: (t) => <span className="font-semibold text-slate-800">{t.code}</span>,
      },
      { id: 'name', header: 'Họ tên', sortKey: 'full_name', cell: (t) => t.full_name || '—' },
      {
        id: 'type',
        header: 'Loại',
        sortKey: 'instructor_type',
        cell: (t) => (t.instructor_type ? INSTRUCTOR_TYPE_LABELS[t.instructor_type] : '—'),
      },
      { id: 'class', header: 'Hạng', cell: (t) => t.license_class || '—' },
      {
        id: 'vehicle',
        header: 'Xe phân công',
        cell: (t) =>
          t.vehicle_id
            ? (vehiclePlate.get(t.vehicle_id) || t.vehicle_plate || `${t.vehicle_id.slice(0, 8)}…`)
            : '—',
      },
      // ORM-031 ([D] §8) — cột NĐT giải qua xe phân công từ BE.
      {
        id: 'investor',
        header: 'Nhà đầu tư',
        cell: (t) => [t.investor_code, t.investor_name].filter(Boolean).join(' · ') || '—',
      },
      { id: 'phone', header: 'Điện thoại', cell: (t) => t.phone || '—' },
      {
        id: 'cert',
        header: 'Hạn chứng chỉ',
        sortKey: 'cert_expires_at',
        cell: (t) => fmtDate(t.cert_expires_at),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        sortKey: 'status',
        cell: (t) => instructorStatusBadge(t.status),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (t) => (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Chi tiết"
              aria-label="Chi tiết"
              onClick={() => t.id && setViewingId(t.id)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Can permission="instructor:manage">
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Ghi nhận vào/ra"
                aria-label="Ghi nhận vào/ra"
                onClick={() => setHistoryFor(t)}
              >
                <History className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Chỉnh sửa"
                aria-label="Chỉnh sửa"
                onClick={() => setForm(t)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Xoá"
                aria-label="Xoá"
                onClick={() => setDeleting(t)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </Can>
          </div>
        ),
      },
    ],
    [vehiclePlate],
  );

  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Giáo viên</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Giáo viên lý thuyết/thực hành, xe phân công, chứng chỉ và lịch sử vào/ra.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Can permission="data:import">
            <Button variant="outline" asChild>
              <Link to="/data-hub?kind=instructors">
                <FileSpreadsheet className="h-4 w-4" />
                Import Excel
              </Link>
            </Button>
          </Can>
          <Can permission="instructor:manage">
            <Button onClick={() => setForm('new')}>
              <Plus className="h-4 w-4" />
              Thêm giáo viên
            </Button>
          </Can>
        </div>
      </header>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(t) => t.id ?? t.code ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm theo mã, tên, điện thoại..."
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
        toolbar={
          <>
            <Select
              value={list.filters.instructor_type ?? ''}
              onChange={(e) => list.setFilter('instructor_type', e.target.value || undefined)}
              aria-label="Lọc loại giáo viên"
              className="w-40"
            >
              <option value="">Mọi loại</option>
              {Object.entries(INSTRUCTOR_TYPE_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.license_class ?? ''}
              onChange={(e) => list.setFilter('license_class', e.target.value || undefined)}
              aria-label="Lọc hạng"
              className="w-32"
            >
              <option value="">Mọi hạng</option>
              {LICENSE_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
              aria-label="Lọc trạng thái"
              className="w-40"
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(INSTRUCTOR_STATUS_LABELS).map(([v, m]) => (
                <option key={v} value={v}>
                  {m.label}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {form !== null && <InstructorFormDialog instructor={form} onClose={() => setForm(null)} />}
      {viewingId && (
        <InstructorDetailDialog instructorId={viewingId} onClose={() => setViewingId(null)} />
      )}
      {historyFor && (
        <InstructorHistoryDialog instructor={historyFor} onClose={() => setHistoryFor(null)} />
      )}

      <ConfirmDialog
        confirmLabel="Xóa giáo viên"
        tone="destructive"
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Xoá giáo viên ${deleting?.code ?? ''}?`}
        description="Xoá mềm — không xoá được khi giáo viên đang phụ trách lớp hoặc có dữ liệu liên quan (409)."
        pending={del.isPending}
        onConfirm={() => {
          if (!deleting?.id || del.isPending) return;
          del.mutate(
            { id: deleting.id },
            {
              onSuccess: () => {
                void queryClient.invalidateQueries({ queryKey: getListInstructorsQueryKey() });
                toast.success('Đã xoá giáo viên');
                setDeleting(null);
              },
              onError: (err) => toast.error(getErrorMessage(err)),
            },
          );
        }}
      />
    </section>
  );
}
