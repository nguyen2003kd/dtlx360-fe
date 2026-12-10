import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Eye, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { InvoiceCreateDialog } from './BillingPages';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useServerList } from '@/hooks/use-server-list';
import { applyServerValidation } from '@/lib/api-validation';
import { toApiError } from '@/lib/api-error';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import {
  downloadVehicleDocument,
  exportVehicles,
  getListVehiclesQueryKey,
  getGetVehicleMaintenanceQueryKey,
  getGetVehicleQueryKey,
  listVehicles,
  moveInspectionStep,
  updateVehicle,
  useCreateVehicle,
  useDeleteVehicle,
  useGetVehicle,
  useGetVehicleMaintenance,
  useListVehicles,
  useUpdateVehicle,
  useUploadVehicleDocument,
} from '@/api/endpoints/vehicles/vehicles';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { DatStatus } from '@/api/models';
import type {
  InspectionTransitionRequest,
  Vehicle,
  VehicleCreateRequest,
  VehicleUpdateRequest,
} from '@/api/models';
import { cn } from '@/lib/utils';
import { fetchAllFiltered } from '@/lib/fetch-all';
import { printPages, printTableHtml } from '@/lib/print';
import { DetailRow, StatusBadge } from './common';
import { fmtDate } from './format';
import { DocumentsPanel } from './DocumentsPanel';
import { VehicleImportDialog } from './VehicleImportDialog';

const OWNERSHIP_LABELS: Record<string, string> = {
  CENTER: 'Xe trung tâm',
  INVESTOR: 'Xe nhà đầu tư',
  RENTED: 'Xe thuê',
};
const VEHICLE_STATUS_LABELS: Record<
  string,
  { label: string; tone: 'good' | 'warn' | 'bad' | 'muted' }
> = {
  ACTIVE: { label: 'Hoạt động', tone: 'good' },
  MAINTENANCE: { label: 'Bảo trì', tone: 'warn' },
  INACTIVE: { label: 'Ngừng', tone: 'bad' },
};
const LICENSE_CLASSES = ['B', 'B1', 'C', 'C1', 'CE', 'D', 'D1', 'D2', 'DE', 'E', 'F'];
// Typed DAT vocabulary (BC-01 §6) — mirror DatStatus enum; giá trị
// legacy free-text đọc nguyên trạng (không ép về enum).
const DAT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  MOUNTED_UNCHECKED: 'Đã gắn chưa kiểm tra',
  NOT_MOUNTED: 'Chưa gắn',
  NOT_TRANSMITTING: 'Chưa truyền',
  LOCKED: 'Đã khóa',
};
const datStatusLabel = (s?: string | null) => (s ? (DAT_STATUS_LABELS[s] ?? s) : '—');

const vehicleStatusBadge = (s?: string) => {
  const meta = (s && VEHICLE_STATUS_LABELS[s]) || { label: s || '—', tone: 'muted' as const };
  return <StatusBadge label={meta.label} tone={meta.tone} />;
};

const formSchema = z.object({
  plate_number: z.string().trim().min(1, 'Vui lòng nhập biển số').max(20),
  license_class: z.string().trim().min(1, 'Chọn hạng đào tạo').max(10),
  ownership_type: z.string().min(1, 'Chọn loại sở hữu'),
  investor_id: z.string(),
  permit_no: z.string().max(50),
  permit_expires_at: z.string(),
  inspection_expires_at: z.string(),
  insurance_expires_at: z.string(),
  rental_expires_at: z.string(),
  dat_imei: z.string().max(30),
  dat_status: z.string().max(20),
  brand: z.string().max(50),
  permit_issued_at: z.string(),
  status: z.string(),
  note: z.string(),
});
type FormValues = z.infer<typeof formSchema>;

function InvestorPicker({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const canRead = hasPermission(
    useAuthStore((s) => s.permissions),
    'investor:read',
  );
  const investors = useListInvestors(
    { per_page: 100, is_active: true, sort: 'code' },
    { query: { enabled: canRead } },
  );
  if (!canRead) {
    return (
      <Field
        label="Mã nhà đầu tư"
        error={error}
        hint="Không tải được danh sách chọn — nhập trực tiếp mã định danh nhà đầu tư"
      >
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder="uuid"
        />
      </Field>
    );
  }
  return (
    <Field label="Nhà đầu tư" required error={error}>
      <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">-- Chọn nhà đầu tư --</option>
        {(investors.data?.data ?? []).map((i) => (
          <option key={i.id} value={i.id}>
            {i.code} — {i.full_name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function VehicleFormDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle | null | 'new';
  onClose: () => void;
}) {
  const isNew = vehicle === 'new';
  const editing = isNew ? null : vehicle;
  const create = useCreateVehicle();
  const update = useUpdateVehicle();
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
      plate_number: editing?.plate_number ?? '',
      license_class: editing?.license_class ?? '',
      ownership_type: editing?.ownership_type ?? '',
      investor_id: editing?.investor_id ?? '',
      permit_no: editing?.permit_no ?? '',
      permit_expires_at: editing?.permit_expires_at?.slice(0, 10) ?? '',
      inspection_expires_at: editing?.inspection_expires_at?.slice(0, 10) ?? '',
      insurance_expires_at: editing?.insurance_expires_at?.slice(0, 10) ?? '',
      rental_expires_at: editing?.rental_expires_at?.slice(0, 10) ?? '',
      dat_imei: editing?.dat_imei ?? '',
      dat_status: editing?.dat_status ?? '',
      brand:
        editing?.compliance && typeof editing.compliance.brand === 'string'
          ? editing.compliance.brand
          : '',
      permit_issued_at:
        editing?.compliance && typeof editing.compliance.permit_issued_at === 'string'
          ? editing.compliance.permit_issued_at.slice(0, 10)
          : '',
      status: editing?.status ?? 'ACTIVE',
      note: editing?.note ?? '',
    },
  });
  const ownership = watch('ownership_type');

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    if (values.ownership_type === 'INVESTOR' && !values.investor_id.trim()) {
      setError('investor_id', {
        type: 'server',
        message: 'Xe nhà đầu tư bắt buộc chọn nhà đầu tư.',
      });
      return;
    }
    const dateOr = (v: string) => (v ? v : undefined);
    const strOr = (v: string) => (v.trim() ? v.trim() : undefined);
    const onError = (err: unknown) => {
      const apiErr = toApiError(err);
      if (apiErr.code === 'CONFLICT') {
        setError('plate_number', { type: 'server', message: 'Biển số đã tồn tại.' });
        return;
      }
      const mapped = applyServerValidation(err, setError);
      if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
    };
    const done = (msg: string) => () => {
      void queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      if (editing?.id)
        void queryClient.invalidateQueries({ queryKey: getGetVehicleQueryKey(editing.id) });
      toast.success(msg);
      onClose();
    };
    if (isNew) {
      const data: VehicleCreateRequest = {
        plate_number: values.plate_number.trim(),
        license_class: values.license_class,
        ownership_type: values.ownership_type as VehicleCreateRequest['ownership_type'],
        ...(values.investor_id ? { investor_id: values.investor_id } : {}),
        ...(strOr(values.permit_no) ? { permit_no: values.permit_no } : {}),
        ...(dateOr(values.permit_expires_at)
          ? { permit_expires_at: values.permit_expires_at }
          : {}),
        ...(dateOr(values.inspection_expires_at)
          ? { inspection_expires_at: values.inspection_expires_at }
          : {}),
        ...(dateOr(values.insurance_expires_at)
          ? { insurance_expires_at: values.insurance_expires_at }
          : {}),
        ...(dateOr(values.rental_expires_at)
          ? { rental_expires_at: values.rental_expires_at }
          : {}),
        ...(strOr(values.dat_imei) ? { dat_imei: values.dat_imei } : {}),
        ...(strOr(values.dat_status) ? { dat_status: values.dat_status as DatStatus } : {}),
        ...(strOr(values.brand) ? { brand: values.brand } : {}),
        ...(dateOr(values.permit_issued_at) ? { permit_issued_at: values.permit_issued_at } : {}),
        ...(values.status ? { status: values.status as VehicleCreateRequest['status'] } : {}),
        ...(strOr(values.note) ? { note: values.note } : {}),
      };
      create.mutate({ data }, { onSuccess: done(`Đã tạo xe ${values.plate_number}`), onError });
    } else if (editing?.id) {
      const data: VehicleUpdateRequest = {
        plate_number: values.plate_number.trim(),
        license_class: values.license_class,
        ownership_type: values.ownership_type as VehicleUpdateRequest['ownership_type'],
        ...(values.ownership_type === 'INVESTOR' && values.investor_id
          ? { investor_id: values.investor_id }
          : { clear_investor: true }),
        permit_no: values.permit_no || null,
        ...(values.permit_expires_at ? { permit_expires_at: values.permit_expires_at } : {}),
        ...(values.inspection_expires_at
          ? { inspection_expires_at: values.inspection_expires_at }
          : {}),
        ...(values.insurance_expires_at
          ? { insurance_expires_at: values.insurance_expires_at }
          : {}),
        ...(values.rental_expires_at ? { rental_expires_at: values.rental_expires_at } : {}),
        dat_imei: values.dat_imei || null,
        dat_status: (values.dat_status || null) as DatStatus,
        brand: values.brand || null,
        ...(values.permit_issued_at ? { permit_issued_at: values.permit_issued_at } : {}),
        status: values.status as VehicleUpdateRequest['status'],
        note: values.note || null,
      };
      update.mutate({ id: editing.id, data }, { onSuccess: done('Đã cập nhật xe'), onError });
    }
  });

  return (
    <FormDialog
      open={vehicle !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={isNew ? 'Thêm xe tập lái' : `Sửa xe ${editing?.plate_number ?? ''}`}
      description="Bước xét xe định kỳ được cập nhật tại phân hệ Xét xe – giấy phép tập lái."
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Biển số" required error={errors.plate_number?.message}>
            <Input placeholder="51H-123.45" {...register('plate_number')} />
          </Field>
          <Field label="Hạng đào tạo" required error={errors.license_class?.message}>
            <Select {...register('license_class')}>
              <option value="">-- Hạng --</option>
              {LICENSE_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Loại sở hữu" required error={errors.ownership_type?.message}>
            <Select {...register('ownership_type')}>
              <option value="">-- Loại sở hữu --</option>
              {Object.entries(OWNERSHIP_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          {ownership === 'INVESTOR' && (
            <InvestorPicker
              value={watch('investor_id')}
              onChange={(v) => setValue('investor_id', v, { shouldValidate: true })}
              error={errors.investor_id?.message}
            />
          )}
          <Field label="Trạng thái" error={errors.status?.message}>
            <Select {...register('status')}>
              {Object.entries(VEHICLE_STATUS_LABELS).map(([v, m]) => (
                <option key={v} value={v}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hiệu xe" error={errors.brand?.message}>
            <Input placeholder="KIA Morning..." {...register('brand')} />
          </Field>
          <Field label="Số giấy phép tập lái" error={errors.permit_no?.message}>
            <Input {...register('permit_no')} />
          </Field>
          <Field label="Ngày cấp giấy phép" error={errors.permit_issued_at?.message}>
            <Input type="date" {...register('permit_issued_at')} />
          </Field>
          <Field label="Hạn giấy phép" error={errors.permit_expires_at?.message}>
            <Input type="date" {...register('permit_expires_at')} />
          </Field>
          <Field label="Hạn đăng kiểm" error={errors.inspection_expires_at?.message}>
            <Input type="date" {...register('inspection_expires_at')} />
          </Field>
          <Field label="Hạn bảo hiểm" error={errors.insurance_expires_at?.message}>
            <Input type="date" {...register('insurance_expires_at')} />
          </Field>
          {ownership === 'RENTED' && (
            <Field label="Hạn hợp đồng thuê" error={errors.rental_expires_at?.message}>
              <Input type="date" {...register('rental_expires_at')} />
            </Field>
          )}
          <Field label="DAT IMEI" error={errors.dat_imei?.message}>
            <Input {...register('dat_imei')} />
          </Field>
          <Field label="Trạng thái DAT" error={errors.dat_status?.message}>
            <Select {...register('dat_status')}>
              <option value="">-- Chưa gắn/không rõ --</option>
              {Object.entries(DAT_STATUS_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ghi chú" error={errors.note?.message} className="sm:col-span-3">
            <Input {...register('note')} />
          </Field>
        </div>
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
            {pending ? 'Đang lưu...' : isNew ? 'Tạo xe' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

// ---------- Inspection ----------
// 5 trạng thái theo tài liệu hướng dẫn [D] tr.15, mirror
// internal/modules/resource/model.go (InspectionStepConHan…DaCap).
// Step 5 hợp lệ trong DB nhưng chưa có tên nghiệp vụ — không hiển thị.

const INSPECTION_STEPS: readonly { value: number; label: string }[] = [
  { value: 0, label: 'Còn hạn' },
  { value: 1, label: 'Chờ chủ xe nộp giấy tờ' },
  { value: 2, label: 'Đã nộp đủ – chờ đăng ký Sở' },
  { value: 3, label: 'Đã đăng ký Sở – chờ cấp' },
  { value: 4, label: 'Đã cấp giấy phép' },
];

function inspectionStepLabel(step: number | undefined): string {
  const found = INSPECTION_STEPS.find((s) => s.value === step);
  return found ? `${step} — ${found.label}` : `${step ?? 0}/5`;
}

function InspectionPanel({ vehicle }: { vehicle: Vehicle }) {
  const canInspect = hasPermission(
    useAuthStore((s) => s.permissions),
    'vehicle:inspect',
  );
  const [step, setStep] = useState<number | ''>('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const current = vehicle.inspection_step ?? 0;

  const submit = async () => {
    if (step === '' || !vehicle.id || pending) return;
    setPending(true);
    try {
      const data: InspectionTransitionRequest = { step, ...(note ? { note } : {}) };
      await moveInspectionStep(vehicle.id, data);
      void queryClient.invalidateQueries({ queryKey: getGetVehicleQueryKey(vehicle.id) });
      void queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      toast.success(
        `Đã chuyển bước xét xe: ${inspectionStepLabel(current)} → ${inspectionStepLabel(step)}`,
      );
      setStep('');
      setNote('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1">
        {INSPECTION_STEPS.map((s, i) => (
          <div key={s.value} className="flex flex-1 items-center gap-1">
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                s.value < current
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : s.value === current
                    ? 'border-primary bg-primary text-white'
                    : 'border-slate-300 bg-white text-slate-400',
              )}
            >
              {s.value}
            </div>
            {i < INSPECTION_STEPS.length - 1 && (
              <div
                className={cn(
                  'h-0.5 flex-1',
                  s.value < current ? 'bg-emerald-500' : 'bg-slate-200',
                )}
              />
            )}
          </div>
        ))}
      </div>
      <p className="text-sm">
        Trạng thái hiện tại: <strong>{inspectionStepLabel(current)}</strong>
      </p>
      {canInspect ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Chuyển đến trạng thái" className="w-full sm:w-64">
            <Select
              value={step === '' ? '' : String(step)}
              onChange={(e) => setStep(e.target.value === '' ? '' : Number(e.target.value))}
              disabled={pending}
            >
              <option value="">-- Chọn trạng thái --</option>
              {INSPECTION_STEPS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.value} — {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ghi chú (tối đa 500 ký tự)" className="min-w-56 flex-1">
            <Input
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              disabled={pending}
            />
          </Field>
          <Button onClick={() => void submit()} disabled={pending || step === ''}>
            {pending ? 'Đang chuyển...' : 'Chuyển bước'}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Chỉ bộ phận Kỹ thuật hoặc Ban Giám đốc mới có quyền chuyển bước xét xe.
        </p>
      )}
    </div>
  );
}

// ---------- Dossier checklist ----------
// Checklist hồ sơ phương tiện theo Khoản 2 Điều 9 Nghị định 94/2025/NĐ-CP (HDSD §7.3);
// lưu map[hạng mục]bool trong compliance.dossier_checklist; BE suy ra dossier_complete.

const DEFAULT_VEHICLE_CHECKLIST_ITEMS: readonly string[] = [
  'Giấy đăng ký xe và biển số hợp lệ',
  'Giấy chứng nhận kiểm định ATKT & BVMT còn hạn',
  'Bảo hiểm trách nhiệm dân sự bắt buộc còn hạn',
  'Hệ thống phanh phụ bên ghế giáo viên bảo đảm hiệu quả',
  'Biển "TẬP LÁI" và thiết bị DAT hoạt động đúng quy chuẩn',
];

function DossierChecklist({ vehicle }: { vehicle: Vehicle }) {
  const permissions = useAuthStore((s) => s.permissions);
  const canManage = hasPermission(permissions, 'vehicle:manage');
  const [pending, setPending] = useState(false);
  const [newItem, setNewItem] = useState('');
  const raw = vehicle.compliance?.dossier_checklist;
  const saved: Record<string, boolean> =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, boolean>) : {};
  const checklist: Record<string, boolean> = {
    ...Object.fromEntries(DEFAULT_VEHICLE_CHECKLIST_ITEMS.map((k) => [k, false])),
    ...saved,
  };
  const defaultSet = new Set<string>(DEFAULT_VEHICLE_CHECKLIST_ITEMS);
  const allChecked = Object.values(checklist).length > 0 && Object.values(checklist).every(Boolean);
  const complete = vehicle.compliance?.dossier_complete === true && allChecked;

  const save = async (next: Record<string, boolean>) => {
    if (!vehicle.id || pending) return;
    setPending(true);
    try {
      await updateVehicle(vehicle.id, { dossier_checklist: next });
      void queryClient.invalidateQueries({ queryKey: getGetVehicleQueryKey(vehicle.id) });
      void queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      toast.success('Đã cập nhật checklist hồ sơ');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">
          Checklist điều kiện xe tập lái (Khoản 2 Điều 9 NĐ 94)
        </h3>
        {complete ? (
          <StatusBadge label="Đủ điều kiện" tone="good" />
        ) : (
          <StatusBadge label="Chưa đủ" tone="warn" />
        )}
      </div>
      <ul className="space-y-1.5">
        {Object.entries(checklist).map(([item, done]) => (
          <li key={item} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={done}
              disabled={!canManage || pending}
              onChange={(e) => void save({ ...checklist, [item]: e.target.checked })}
              className="h-4 w-4 accent-emerald-700"
              aria-label={item}
            />
            <span className={done ? 'text-slate-500 line-through' : ''}>{item}</span>
            {canManage && !defaultSet.has(item) && (
              <button
                type="button"
                aria-label={`Xoá ${item}`}
                disabled={pending}
                onClick={() => {
                  const next = { ...checklist };
                  delete next[item];
                  void save(next);
                }}
                className="ml-auto text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canManage && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = newItem.trim();
            if (!name) return;
            void save({ ...checklist, [name]: false });
            setNewItem('');
          }}
        >
          <Input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="Tên hạng mục giấy tờ..."
            className="flex-1"
            disabled={pending}
          />
          <Button type="submit" variant="outline" disabled={pending || !newItem.trim()}>
            <Plus className="h-4 w-4" /> Thêm
          </Button>
        </form>
      )}
      {!canManage && Object.keys(checklist).length > 0 && (
        <p className="text-xs text-muted-foreground">Chế độ chỉ xem — cần quyền quản lý phương tiện.</p>
      )}
    </div>
  );
}

// ---------- Maintenance history ----------

const KIND_LABELS: Record<string, string> = {
  FUEL: 'Nhiên liệu',
  REPAIR: 'Sửa chữa',
  MAINTENANCE: 'Bảo dưỡng',
  PARTS: 'Phụ tùng',
  OTHER: 'Khác',
};

function MaintenancePanel({ vehicleId }: { vehicleId: string }) {
  const permissions = useAuthStore((s) => s.permissions);
  const canRead =
    hasPermission(permissions, 'vehicle:read') && hasPermission(permissions, 'finance:read');
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const q = useGetVehicleMaintenance(vehicleId, { query: { enabled: canRead } });
  const rows = q.data?.data ?? [];

  if (!canRead) {
    return (
      <p className="text-xs text-muted-foreground">
        Tài khoản cần quyền xem phương tiện và tài chính để tra cứu lịch sử bảo dưỡng.
      </p>
    );
  }
  if (q.isPending) return <Loading label="Đang tải lịch sử bảo dưỡng..." />;
  if (q.isError) {
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  }
  const total = rows.reduce((s, r) => s + (r.amount ?? 0), 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Nguồn: sổ tài chính (hóa đơn xe) — chi phí ghi một lần, không trùng lặp.
        </p>
        {/* ORM-025 — ghi sửa chữa/bảo dưỡng ngay trên trang xe (HDSD
            §7.2); cùng dialog với trang Tài chính, prefill xe này. */}
        <Can permission="finance:write">
          <Button variant="outline" onClick={() => setInvoiceOpen(true)}>
            <Plus size={15} />
            Ghi chi sửa chữa/bảo dưỡng
          </Button>
        </Can>
      </div>
      {invoiceOpen && (
        <InvoiceCreateDialog
          vehicleId={vehicleId}
          onClose={() => {
            setInvoiceOpen(false);
            void queryClient.invalidateQueries({
              queryKey: getGetVehicleMaintenanceQueryKey(vehicleId),
            });
          }}
        />
      )}
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
          Chưa có hạng mục bảo dưỡng/sửa chữa nào.
        </p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-2 font-medium">Ngày</th>
                <th className="py-2 pr-2 font-medium">Hạng mục</th>
                <th className="py-2 pr-2 font-medium">Số HĐ / Nhà cung cấp</th>
                <th className="py-2 pr-2 font-medium">Mô tả</th>
                <th className="py-2 text-right font-medium">Chi phí</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <td className="py-2 pr-2">{fmtDate(r.invoice_date)}</td>
                  <td className="py-2 pr-2">{r.kind ? (KIND_LABELS[r.kind] ?? r.kind) : '—'}</td>
                  <td className="py-2 pr-2">
                    {[r.invoice_no, r.supplier].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="py-2 pr-2 text-muted-foreground">{r.description || '—'}</td>
                  <td className="py-2 text-right font-medium">
                    {(r.amount ?? 0).toLocaleString('vi-VN')}đ
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-right text-sm font-semibold">Tổng: {total.toLocaleString('vi-VN')}đ</p>
        </>
      )}
    </div>
  );
}

// ---------- Documents ----------

function VehicleDocuments({
  vehicleId,
  documents,
}: {
  vehicleId: string;
  documents: Vehicle['documents'];
}) {
  const permissions = useAuthStore((s) => s.permissions);
  const canUpload =
    hasPermission(permissions, 'vehicle:manage') || hasPermission(permissions, 'document:write');
  const upload = useUploadVehicleDocument();
  const [downloading, setDownloading] = useState<string | null>(null);

  const onUpload = (file: File, docType: string) => {
    if (upload.isPending) return;
    upload.mutate(
      { id: vehicleId, data: { file, doc_type: docType } },
      {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: getGetVehicleQueryKey(vehicleId) });
          toast.success(`Đã tải lên giấy tờ "${docType}"`);
        },
        onError: (err) => toast.error(getErrorMessage(err)),
      },
    );
  };

  const onDownload = async (docType: string) => {
    setDownloading(docType);
    try {
      // Presigned URL 900s — xin mới mỗi lần, không lưu lại.
      const res = await downloadVehicleDocument(vehicleId, docType);
      const url = res.data?.url;
      if (url) window.open(url, '_blank', 'noopener');
      else toast.error('Không nhận được URL tải xuống.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <DocumentsPanel
      documents={documents}
      canUpload={canUpload}
      canDownload
      uploading={upload.isPending}
      downloading={downloading}
      onUpload={onUpload}
      onDownload={(t) => void onDownload(t)}
    />
  );
}

// ---------- Detail dialog ----------

function VehicleDetailDialog({ vehicleId, onClose }: { vehicleId: string; onClose: () => void }) {
  const [tab, setTab] = useState<'info' | 'inspection' | 'documents' | 'maintenance'>('info');
  const detail = useGetVehicle(vehicleId);
  const v = detail.data?.data;
  const tabs = [
    ['info', 'Thông tin'],
    ['inspection', 'Xét xe (5 trạng thái)'],
    ['documents', 'Hồ sơ'],
    ['maintenance', 'Bảo dưỡng'],
  ] as const;

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Xe ${v?.plate_number ?? ''}`}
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
      {detail.isPending && <Loading label="Đang tải chi tiết xe..." />}
      {detail.isError && (
        <p role="alert" className="p-3 text-sm text-destructive">
          {getErrorMessage(detail.error)}
        </p>
      )}
      {v && tab === 'info' && (
        <div className="space-y-4">
          <div>
            <DetailRow label="Biển số">{v.plate_number}</DetailRow>
            <DetailRow label="Hiệu xe">
              {typeof v.compliance?.brand === 'string' && v.compliance.brand
                ? v.compliance.brand
                : 'Chưa cấu hình'}
            </DetailRow>
            <DetailRow label="Hạng đào tạo">{v.license_class || '—'}</DetailRow>
            <DetailRow label="Loại sở hữu">
              {v.ownership_type ? OWNERSHIP_LABELS[v.ownership_type] : '—'}
            </DetailRow>
            <DetailRow label="Nhà đầu tư">
              {[v.investor_code, v.investor_name].filter(Boolean).join(' · ') ||
                v.investor_id ||
                '—'}
            </DetailRow>
            <DetailRow label="Số GPHĐ tập lái">{v.permit_no || '—'}</DetailRow>
            <DetailRow label="Ngày cấp GP">
              {typeof v.compliance?.permit_issued_at === 'string'
                ? fmtDate(v.compliance.permit_issued_at)
                : 'Chưa cấu hình'}
            </DetailRow>
            <DetailRow label="Hạn giấy phép">{fmtDate(v.permit_expires_at)}</DetailRow>
            <DetailRow label="Hạn đăng kiểm">{fmtDate(v.inspection_expires_at)}</DetailRow>
            <DetailRow label="Hạn bảo hiểm">{fmtDate(v.insurance_expires_at)}</DetailRow>
            <DetailRow label="Hạn HĐ thuê">{fmtDate(v.rental_expires_at)}</DetailRow>
            <DetailRow label="DAT IMEI">{v.dat_imei || '—'}</DetailRow>
            <DetailRow label="Trạng thái DAT">{datStatusLabel(v.dat_status)}</DetailRow>
            <DetailRow label="Trạng thái">{vehicleStatusBadge(v.status)}</DetailRow>
            <DetailRow label="Bước xét xe">{inspectionStepLabel(v.inspection_step)}</DetailRow>
            <DetailRow label="Ghi chú">{v.note || '—'}</DetailRow>
          </div>
          <DossierChecklist vehicle={v} />
        </div>
      )}
      {v && tab === 'inspection' && <InspectionPanel vehicle={v} />}
      {v && tab === 'documents' && v.id && (
        <VehicleDocuments vehicleId={v.id} documents={v.documents} />
      )}
      {v && tab === 'maintenance' && v.id && <MaintenancePanel vehicleId={v.id} />}
    </FormDialog>
  );
}

// ---------- List page ----------

export default function VehiclesPage() {
  const list = useServerList<{
    status?: string;
    ownership_type?: string;
    license_class?: string;
    investor_id?: string;
    dat_status?: string;
    dossier?: string;
  }>({ perPage: 10, sort: 'plate_number' });
  const query = useListVehicles(list.params);
  const [form, setForm] = useState<Vehicle | 'new' | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Vehicle | null>(null);
  const del = useDeleteVehicle();
  const permissions = useAuthStore((s) => s.permissions);
  const canInvestorRead = hasPermission(permissions, 'investor:read');
  const investors = useListInvestors(
    { per_page: 100, is_active: true, sort: 'code' },
    { query: { enabled: canInvestorRead } },
  );
  const investorName = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of investors.data?.data ?? []) if (i.id) m.set(i.id, `${i.code}`);
    return m;
  }, [investors.data]);

  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  // HDSD §7.1: "In danh sách xe đã cấp giấy phép ở cuối trang" —
  // bản in nội bộ, toàn bộ xe inspection_step=4 trong scope.
  const onPrintLicensed = async () => {
    if (printing) return;
    setPrinting(true);
    try {
      const { rows, truncated } = await fetchAllFiltered((p) =>
        listVehicles({ ...p, inspection_step: 4, sort: 'plate_number', order: 'asc' }),
      );
      if (!rows.length) {
        toast.info('Chưa có xe nào ở bước "Đã cấp giấy phép".');
        return;
      }
      if (truncated) {
        toast.warning('Danh sách vượt 2.000 xe — chỉ in phần đầu.');
      }
      await printPages(
        printTableHtml({
          title: 'Danh sách xe đã cấp giấy phép xe tập lái',
          subtitle: `In lúc ${new Date().toLocaleString('vi-VN')} · ${rows.length} xe`,
          headers: ['Biển số', 'Hạng', 'Sở hữu', 'Số giấy phép', 'Hạn giấy phép'],
          rows: rows.map((v) => [
            v.plate_number ?? '',
            v.license_class ?? '',
            v.ownership_type ? OWNERSHIP_LABELS[v.ownership_type] : '',
            v.permit_no ?? '',
            fmtDate(v.permit_expires_at),
          ]),
          draftNote: 'Bản in nội bộ — không phải biểu mẫu chính thức của Sở.',
        }),
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPrinting(false);
    }
  };
  const onExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const csv = await exportVehicles({
        status: list.filters.status || undefined,
        ownership_type: list.filters.ownership_type || undefined,
        license_class: list.filters.license_class || undefined,
        investor_id: list.filters.investor_id || undefined,
        dat_status: (list.filters.dat_status || undefined) as DatStatus | undefined,
        dossier: list.filters.dossier === 'true' ? true : undefined,
      });
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `danh-sach-xe-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất danh sách xe (CSV)');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const columns: ServerColumn<Vehicle>[] = useMemo(
    () => [
      {
        id: 'plate',
        header: 'Biển số',
        sortKey: 'plate_number',
        cell: (v) => <span className="font-semibold text-slate-800">{v.plate_number}</span>,
      },
      {
        id: 'class',
        header: 'Hạng',
        sortKey: 'license_class',
        cell: (v) => v.license_class || '—',
      },
      {
        id: 'ownership',
        header: 'Sở hữu',
        sortKey: 'ownership_type',
        cell: (v) => (v.ownership_type ? OWNERSHIP_LABELS[v.ownership_type] : '—'),
      },
      {
        id: 'investor',
        header: 'Nhà đầu tư',
        cell: (v) =>
          v.investor_id
            ? (investorName.get(v.investor_id) ??
              ([v.investor_code, v.investor_name].filter(Boolean).join(' · ') ||
                `${v.investor_id.slice(0, 8)}…`))
            : '—',
      },
      {
        id: 'step',
        header: 'Xét xe',
        sortKey: 'inspection_step',
        cell: (v) => <StatusBadge label={inspectionStepLabel(v.inspection_step)} tone="muted" />,
      },
      // ORM-021 ([D] §7.1) — xe hết hạn giấy phép hiện chữ đỏ ngay
      // trong danh sách chính.
      {
        id: 'permit',
        header: 'Hạn giấy phép',
        sortKey: 'permit_expires_at',
        cell: (v) => {
          const expired =
            !!v.permit_expires_at &&
            v.permit_expires_at.slice(0, 10) < new Date().toISOString().slice(0, 10);
          return (
            <span className={expired ? 'font-semibold text-red-700' : ''}>
              {fmtDate(v.permit_expires_at)}
            </span>
          );
        },
      },
      {
        id: 'inspection',
        header: 'Hạn đăng kiểm',
        sortKey: 'inspection_expires_at',
        cell: (v) => fmtDate(v.inspection_expires_at),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        sortKey: 'status',
        cell: (v) => vehicleStatusBadge(v.status),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (v) => (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Chi tiết"
              aria-label="Chi tiết"
              onClick={() => v.id && setViewingId(v.id)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Can permission="vehicle:manage">
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Chỉnh sửa"
                aria-label="Chỉnh sửa"
                onClick={() => setForm(v)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Xoá"
                aria-label="Xoá"
                onClick={() => setDeleting(v)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </Can>
          </div>
        ),
      },
    ],
    [investorName],
  );

  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Xe tập lái</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý danh sách xe tập lái, quy trình xét xe 5 bước và hồ sơ giấy tờ đính kèm.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={printing}
            onClick={() => void onPrintLicensed()}
            title="In danh sách xe đã cấp giấy phép — bản in nội bộ"
          >
            <Printer className="h-4 w-4" />
            {printing ? 'Đang in...' : 'In danh sách xe đã cấp GP'}
          </Button>
          <Button
            variant="outline"
            disabled={exporting}
            onClick={() => void onExport()}
            title="Xuất danh sách xe theo bộ lọc hiện tại (CSV)"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </Button>
          <Can permission="data:import">
            <Button variant="outline" onClick={() => setImporting(true)}>
              Nhập danh sách xe
            </Button>
          </Can>
          <Can permission="vehicle:manage">
            <Button onClick={() => setForm('new')}>
              <Plus className="h-4 w-4" />
              Thêm xe
            </Button>
          </Can>
        </div>
      </header>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(v) => v.id ?? v.plate_number ?? ''}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => query.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm biển số, IMEI DAT..."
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
              value={list.filters.status ?? ''}
              onChange={(e) => list.setFilter('status', e.target.value || undefined)}
              aria-label="Lọc trạng thái"
              className="w-40"
            >
              <option value="">Mọi trạng thái</option>
              {Object.entries(VEHICLE_STATUS_LABELS).map(([v, m]) => (
                <option key={v} value={v}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.ownership_type ?? ''}
              onChange={(e) => list.setFilter('ownership_type', e.target.value || undefined)}
              aria-label="Lọc loại sở hữu"
              className="w-44"
            >
              <option value="">Mọi loại sở hữu</option>
              {Object.entries(OWNERSHIP_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.license_class ?? ''}
              onChange={(e) => list.setFilter('license_class', e.target.value || undefined)}
              aria-label="Lọc hạng đào tạo"
              className="w-32"
            >
              <option value="">Mọi hạng</option>
              {LICENSE_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            {canInvestorRead && (
              <Select
                value={list.filters.investor_id ?? ''}
                onChange={(e) => list.setFilter('investor_id', e.target.value || undefined)}
                aria-label="Lọc nhà đầu tư"
                className="w-44"
              >
                <option value="">Mọi nhà đầu tư</option>
                {(investors.data?.data ?? []).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code}
                  </option>
                ))}
              </Select>
            )}
            <Select
              value={list.filters.dat_status ?? ''}
              onChange={(e) => list.setFilter('dat_status', e.target.value || undefined)}
              aria-label="Lọc trạng thái DAT"
              className="w-44"
            >
              <option value="">Mọi trạng thái DAT</option>
              {Object.entries(DAT_STATUS_LABELS).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              value={list.filters.dossier ?? ''}
              onChange={(e) => list.setFilter('dossier', e.target.value || undefined)}
              aria-label="Lọc hồ sơ"
              className="w-40"
            >
              <option value="">Mọi hồ sơ</option>
              <option value="true">Đủ hồ sơ</option>
            </Select>
          </>
        }
      />

      {importing && <VehicleImportDialog onClose={() => setImporting(false)} />}
      {form !== null && <VehicleFormDialog vehicle={form} onClose={() => setForm(null)} />}
      {viewingId && (
        <VehicleDetailDialog vehicleId={viewingId} onClose={() => setViewingId(null)} />
      )}

      <ConfirmDialog
        confirmLabel="Xóa xe"
        tone="destructive"
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Xoá xe ${deleting?.plate_number ?? ''}?`}
        description="Không thể xoá xe khi đang được phân công giảng dạy hoặc còn dữ liệu liên quan."
        pending={del.isPending}
        onConfirm={() => {
          if (!deleting?.id || del.isPending) return;
          del.mutate(
            { id: deleting.id },
            {
              onSuccess: () => {
                void queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
                toast.success('Đã xoá xe');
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
