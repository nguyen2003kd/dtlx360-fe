// BC-07 §3 — feature completion: các trang vận hành còn mock
// chuyển sang API thật.
//   InspectionsPage — Xét xe hằng tháng (vehicles.inspection_step
//     0–4 + PATCH /vehicles/:id/inspection, quyền vehicle:inspect).
//   ViolationsPage  — Danh sách vi phạm C08 (students.violations
//     JSONB từ import C08; lọc has_violations=true; preview→confirm).
//   AuditLogPage    — Nhật ký audit (GET /audit-logs, audit:read —
//     SYSTEM_ADMIN; bảng append-only, chỉ đọc).
import { useMemo, useRef, useState } from 'react';
import { ClipboardCheck, Eye, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/premium-controls';
import { Field, Input, Select } from '@/components/shared/Field';
import { FileDropzone } from '@/components/shared/FileDropzone';
import { FormDialog } from '@/components/shared/FormDialog';
import { ServerTable, type ServerColumn } from '@/components/shared/ServerTable';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { useServerList } from '@/hooks/use-server-list';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { fetchAllFiltered } from '@/lib/fetch-all';
import {
  getListVehiclesQueryKey,
  listVehicles,
  moveInspectionStep,
  useListVehicles,
} from '@/api/endpoints/vehicles/vehicles';
import { useGetStudent, useListStudents } from '@/api/endpoints/students/students';
import {
  useConfirmC08Import,
  usePreviewC08Import,
} from '@/api/endpoints/imports/imports';
import { useListAuditLogs } from '@/api/endpoints/settings/settings';
import type {
  AuditLogEntry,
  InspectionTransitionRequest,
  ListVehiclesParams,
  Student,
  Vehicle,
} from '@/api/models';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from './common';
import { fmtDate, fmtDateTime } from './format';

const panel = 'rounded-lg border bg-card p-4';

// ==================== Xét xe hằng tháng ====================
// Mirror internal/modules/resource/model.go (InspectionStep*).
const INSPECTION_STEPS: readonly { value: number; label: string }[] = [
  { value: 0, label: 'Còn hạn' },
  { value: 1, label: 'Chờ chủ xe nộp giấy tờ' },
  { value: 2, label: 'Đã nộp đủ – chờ đăng ký Sở' },
  { value: 3, label: 'Đã đăng ký Sở – chờ cấp' },
  { value: 4, label: 'Đã cấp giấy phép' },
];
const stepLabel = (s?: number) =>
  INSPECTION_STEPS.find((x) => x.value === s)?.label ?? `${s ?? 0}/5`;

function TransitionDialog({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState<number | ''>('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const current = vehicle?.inspection_step ?? 0;

  const submit = async () => {
    if (!vehicle?.id || step === '' || pending) return;
    setPending(true);
    try {
      const data: InspectionTransitionRequest = {
        step,
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      await moveInspectionStep(vehicle.id, data);
      void queryClient.invalidateQueries({ queryKey: getListVehiclesQueryKey() });
      toast.success(`Đã chuyển ${vehicle.plate_number}: ${stepLabel(current)} → ${stepLabel(step)}`);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <FormDialog
      open={!!vehicle}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={`Chuyển bước xét xe — ${vehicle?.plate_number ?? ''}`}
      description="Mọi thay đổi trạng thái xét xe đều được lưu vào nhật ký hoạt động."
    >
      <div className="space-y-4">
        <p className="text-sm">
          Trạng thái hiện tại: <strong>{stepLabel(current)}</strong>
        </p>
        <Field label="Chuyển đến" required>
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
        <Field label="Ghi chú">
          <Input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            disabled={pending}
          />
        </Field>
        <div className="ops-dialog-actions">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button
            variant="warning"
            onClick={() => void submit()}
            loading={pending}
            disabled={step === ''}
          >
            {pending ? 'Đang chuyển...' : 'Chuyển bước'}
          </Button>
        </div>
      </div>
    </FormDialog>
  );
}

export function InspectionsPage() {
  const list = useServerList<{
    inspection_step?: number;
    status?: string;
    ownership_type?: string;
    docs_expiring_days?: number;
  }>({
    sort: 'inspection_step',
    // ORM-023 ([D] §7.2) — xét xe mặc định gom xe có giấy tờ hết /
    // sắp hết hạn trong 30 ngày; toggle sang "Mọi xe" nếu cần.
    filters: { docs_expiring_days: 30 },
  });
  const [transition, setTransition] = useState<Vehicle | null>(null);

  const params = useMemo(
    () => ({ ...list.params, per_page: list.perPage }),
    [list.params, list.perPage],
  );
  const q = useListVehicles(params);

  const columns: ServerColumn<Vehicle>[] = useMemo(
    () => [
      {
        id: 'plate',
        header: 'Biển số',
        sortKey: 'plate_number',
        cell: (v) => (
          <div>
            <p className="font-medium">{v.plate_number}</p>
            <p className="text-xs text-muted-foreground">{v.license_class ?? ''}</p>
          </div>
        ),
      },
      {
        id: 'step',
        header: 'Bước xét xe',
        sortKey: 'inspection_step',
        cell: (v) => (
          <StatusBadge
            label={`${v.inspection_step ?? 0} — ${stepLabel(v.inspection_step)}`}
            tone={v.inspection_step === 4 ? 'good' : v.inspection_step === 0 ? 'muted' : 'warn'}
          />
        ),
      },
      {
        id: 'permit',
        header: 'Hạn giấy phép',
        sortKey: 'permit_expires_at',
        cell: (v) => fmtDate(v.permit_expires_at),
      },
      {
        id: 'inspection',
        header: 'Hạn đăng kiểm',
        sortKey: 'inspection_expires_at',
        cell: (v) => fmtDate(v.inspection_expires_at),
      },
      {
        id: 'act',
        header: 'Thao tác',
        cell: (v) => (
          <Can permission="vehicle:inspect">
            <Button variant="outline" size="sm" onClick={() => setTransition(v)}>
              <ClipboardCheck size={14} /> Chuyển bước
            </Button>
          </Can>
        ),
      },
    ],
    [],
  );

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Xét xe hằng tháng</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Theo dõi và cập nhật tiến độ xét giấy tờ xe theo quy trình 5 bước.
          </p>
        </div>
        {/* HDSD §7.2: "Khi đủ hồ sơ bấm Sao chép danh sách xe đủ hồ
            sơ để làm văn bản đề nghị Sở cấp giấy phép." — lấy toàn
            bộ xe dossier=true trong scope, không chỉ trang hiện tại. */}
        <CopyTableButton
          label="Sao chép danh sách xe đủ hồ sơ"
          scope="filtered"
          headers={['Biển số', 'Hạng', 'Hạn giấy phép', 'Hạn đăng kiểm', 'Bước xét xe']}
          rows={async () => {
            const { rows, truncated } = await fetchAllFiltered((p) =>
              listVehicles({
                ...p,
                dossier: true,
                ...(list.filters.status
                  ? { status: list.filters.status as ListVehiclesParams['status'] }
                  : {}),
                ...(list.filters.ownership_type
                  ? {
                      ownership_type:
                        list.filters.ownership_type as ListVehiclesParams['ownership_type'],
                    }
                  : {}),
                sort: 'plate_number',
                order: 'asc',
              }),
            );
            if (truncated) {
              toast.warning('Danh sách vượt 2.000 xe — chỉ sao chép phần đầu, hãy lọc thêm.');
            }
            return rows.map((v) => [
              v.plate_number ?? '',
              v.license_class ?? '',
              fmtDate(v.permit_expires_at),
              fmtDate(v.inspection_expires_at),
              `${v.inspection_step ?? 0} — ${stepLabel(v.inspection_step)}`,
            ]);
          }}
        />
      </header>
      <ServerTable
        data={q.data?.data}
        meta={q.data?.meta}
        columns={columns}
        rowKey={(v) => v.id ?? ''}
        isPending={q.isPending}
        isError={q.isError}
        error={q.error}
        onRetry={() => void q.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm biển số / số GP / IMEI..."
        toolbar={
          <>
            {/* ORM-023 — mặc định 30 ngày theo [D] §7.2; có thể đổi
                sang "Mọi xe" hoặc khoảng khác. */}
            <Select
              aria-label="Hạn giấy tờ"
              className="w-auto"
              value={
                list.filters.docs_expiring_days === undefined
                  ? ''
                  : String(list.filters.docs_expiring_days)
              }
              onChange={(e) =>
                list.setFilter(
                  'docs_expiring_days',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
            >
              <option value="30">Hết/sắp hết hạn ≤30 ngày</option>
              <option value="60">Hết/sắp hết hạn ≤60 ngày</option>
              <option value="90">Hết/sắp hết hạn ≤90 ngày</option>
              <option value="">Mọi xe (không lọc hạn)</option>
            </Select>
            <Select
              aria-label="Bước xét xe"
              className="w-auto"
              value={list.filters.inspection_step === undefined ? '' : String(list.filters.inspection_step)}
              onChange={(e) =>
                list.setFilter(
                  'inspection_step',
                  e.target.value === '' ? undefined : Number(e.target.value),
                )
              }
            >
              <option value="">Tất cả bước</option>
              {INSPECTION_STEPS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.value} — {s.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Trạng thái xe"
              className="w-auto"
              value={list.filters.status ?? ''}
              onChange={(e) =>
                list.setFilter('status', e.target.value || undefined)
              }
            >
              <option value="">Mọi trạng thái</option>
              <option value="ACTIVE">Hoạt động</option>
              <option value="MAINTENANCE">Bảo trì</option>
              <option value="INACTIVE">Ngừng</option>
            </Select>
            <Select
              aria-label="Loại sở hữu"
              className="w-auto"
              value={list.filters.ownership_type ?? ''}
              onChange={(e) =>
                list.setFilter('ownership_type', e.target.value || undefined)
              }
            >
              <option value="">Mọi loại sở hữu</option>
              <option value="CENTER">Xe trung tâm</option>
              <option value="INVESTOR">Xe nhà đầu tư</option>
              <option value="RENTED">Xe thuê</option>
            </Select>
          </>
        }
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      <TransitionDialog vehicle={transition} onClose={() => setTransition(null)} />
    </section>
  );
}

// ==================== Danh sách vi phạm (C08) ====================

const VIOLATION_FIELD_LABELS: Record<string, string> = {
  key: 'Khoá',
  violation_code: 'Mã vi phạm',
  description: 'Nội dung',
  decision_no: 'Số quyết định',
  violated_at: 'Thời gian vi phạm',
  status: 'Trạng thái',
  source: 'Nguồn',
  imported_at: 'Ngày nhập',
};

function StudentViolationDetail({
  studentId,
  onClose,
}: {
  studentId: string;
  onClose: () => void;
}) {
  const q = useGetStudent(studentId);
  const st = q.data?.data;
  const violations = st?.violations ?? [];
  return (
    <FormDialog
      open={!!studentId}
      onOpenChange={(open) => !open && onClose()}
      title={`Vi phạm — ${st?.code ?? ''} ${st?.full_name ?? ''}`}
      description="Bản ghi violations JSONB từ import C08 — chỉ đọc; không sửa/xoá thủ công."
    >
      <div className="space-y-3">
        {q.isPending && <p className="text-sm">Đang tải...</p>}
        {q.isError && (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(q.error)}
          </p>
        )}
        {!q.isPending && violations.length === 0 && (
          <p className="text-sm text-muted-foreground">Không có bản ghi vi phạm.</p>
        )}
        {violations.map((v, i) => (
          <div key={i} className={`${panel} space-y-1`}>
            {Object.entries(VIOLATION_FIELD_LABELS).map(([k, label]) => {
              const raw = v[k];
              if (raw === undefined || raw === null || raw === '') return null;
              return (
                <DetailRow key={k} label={label}>
                  {String(raw)}
                </DetailRow>
              );
            })}
          </div>
        ))}
      </div>
    </FormDialog>
  );
}

function C08ImportCard() {
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const preview = usePreviewC08Import();
  const confirm = useConfirmC08Import();
  const report = preview.data?.data ?? null;
  const busy = useRef(false);
  const importing = preview.isPending || confirm.isPending;

  const onPreview = async () => {
    if (!file || importing || busy.current) return;
    busy.current = true;
    preview.reset();
    setConfirmed(false);
    try {
      await preview.mutateAsync({ data: { file } });
      setConfirmed(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };
  const onConfirm = async () => {
    if (!file || !report || confirmed || importing || busy.current) return;
    busy.current = true;
    try {
      const resp = await confirm.mutateAsync({ data: { file } });
      const r = resp.data;
      toast.success(
        `Đã ghi ${r?.applied ?? 0} dòng, bỏ trùng ${r?.skipped_duplicates ?? 0}`,
      );
      setConfirmed(true);
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/students'] });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className={`${panel} space-y-3`}>
      <div>
        <h3 className="font-semibold">Nhập dữ liệu tra cứu C08</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Tệp Excel (.xlsx) theo biểu mẫu chuẩn; các trường hợp đã có ngày trả lại giấy phép sẽ tự động bỏ qua. Cảnh báo C08 dùng để rà soát hồ sơ và chặn trước khi đăng ký kỳ sát hạch chính thức.
        </p>
      </div>
      <FileDropzone
        file={file}
        onFileChange={(picked) => {
          if (busy.current) return;
          preview.reset();
          setFile(picked);
          setConfirmed(false);
        }}
        accept=".xlsx"
        disabled={importing}
        ariaLabel="Chọn tệp C08 (.xlsx)"
        title="Kéo thả tệp vi phạm C08 vào đây"
        hint="hoặc nhấp để chọn từ máy tính · kiểm tra dòng hợp lệ trước khi ghi"
        formats={['XLSX']}
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant={file && (!report || confirmed) ? 'default' : 'outline'}
          onClick={onPreview}
          loading={preview.isPending}
          disabled={!file || importing}
        >
          {preview.isPending ? 'Đang kiểm...' : 'Kiểm tra tệp'}
        </Button>
        {report && !confirmed && (
          <Button onClick={onConfirm} loading={confirm.isPending} disabled={importing}>
            {confirm.isPending ? 'Đang ghi...' : 'Nhập dữ liệu'}
          </Button>
        )}
      </div>
      {report && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <StatusBadge label={`${report.total_rows ?? 0} dòng`} tone="muted" />
          <StatusBadge label={`${report.valid_count ?? 0} hợp lệ`} tone="good" />
          {(report.invalid_count ?? 0) > 0 && (
            <StatusBadge label={`${report.invalid_count} lỗi`} tone="bad" />
          )}
          <StatusBadge label={`${report.applied ?? 0} áp dụng`} tone="good" />
          {(report.skipped_returned ?? 0) > 0 && (
            <StatusBadge label={`${report.skipped_returned} đã trả`} tone="muted" />
          )}
          {confirmed && <StatusBadge label="Đã ghi vào hệ thống" tone="good" />}
        </div>
      )}
      {!!report?.errors?.length && (
        <div className="mt-2 max-h-36 overflow-auto rounded-md border p-2 text-xs">
          {report.errors.map((e, i) => (
            <p key={i} className="text-destructive">
              Dòng {e.row}
              {e.column ? ` · ${e.column}` : ''}: {e.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function ViolationsPage() {
  const list = useServerList({ sort: 'created_at' });
  const [detailId, setDetailId] = useState('');
  const [tab, setTab] = useState<'list' | 'import'>('list');
  const canImport = hasPermission(useAuthStore((s) => s.permissions), 'data:import');

  const params = useMemo(
    () => ({ ...list.params, has_violations: true, per_page: list.perPage }),
    [list.params, list.perPage],
  );
  const q = useListStudents(params);

  const columns: ServerColumn<Student>[] = useMemo(
    () => [
      {
        id: 'student',
        header: 'Học viên',
        sortKey: 'code',
        cell: (s) => (
          <div>
            <p className="font-medium">
              {s.code} — {s.full_name}
            </p>
            <p className="text-xs text-muted-foreground">CCCD •••{s.cccd_number?.slice(-4)}</p>
          </div>
        ),
      },
      {
        id: 'phone',
        header: 'Điện thoại',
        cell: (s) => s.phone ?? '—',
      },
      {
        id: 'violations',
        header: 'Số bản ghi',
        cell: (s) => (
          <StatusBadge
            label={`${s.violations?.length ?? 0} vi phạm`}
            tone={s.violations?.length ? 'warn' : 'muted'}
          />
        ),
      },
      {
        id: 'act',
        header: 'Thao tác',
        cell: (s) => (
          <Button variant="outline" size="sm" onClick={() => setDetailId(s.id ?? '')}>
            <Eye size={14} /> Chi tiết
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Danh sách vi phạm</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Theo dõi học viên có ghi nhận vi phạm giao thông (C08). Thông tin dùng để cảnh báo và kiểm tra trước khi dự sát hạch.
          </p>
        </div>
      </header>
      {canImport && (
        <Tabs
          label="Phân hệ vi phạm C08"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'list', label: 'Danh sách học viên vi phạm' },
            { value: 'import', label: 'Nhập tệp C08 (.xlsx)' },
          ]}
        />
      )}
      {canImport && tab === 'import' ? (
        <C08ImportCard />
      ) : (
        <ServerTable
          data={q.data?.data}
          meta={q.data?.meta}
          columns={columns}
          rowKey={(s) => s.id ?? ''}
          isPending={q.isPending}
          isError={q.isError}
          error={q.error}
          onRetry={() => void q.refetch()}
          searchInput={list.searchInput}
          onSearchInput={list.setSearchInput}
          searchPlaceholder="Tìm mã / tên / CCCD..."
          sort={list.sort}
          order={list.order}
          onToggleSort={list.toggleSort}
          page={list.page}
          onPage={list.setPage}
          perPage={list.perPage}
          onPerPage={list.setPageSize}
        />
      )}
      <StudentViolationDetail studentId={detailId} onClose={() => setDetailId('')} />
    </section>
  );
}

// ==================== Nhật ký audit ====================

function PayloadDialog({
  entry,
  onClose,
}: {
  entry: AuditLogEntry | null;
  onClose: () => void;
}) {
  return (
    <FormDialog
      open={!!entry}
      onOpenChange={(open) => !open && onClose()}
      title={`${entry?.action ?? ''} — ${entry?.entity_type ?? ''}`}
      description="Chi tiết dữ liệu ghi nhận tại thời điểm phát sinh sự kiện (chỉ đọc)."
    >
      <div className="space-y-2 text-sm">
        <DetailRow label="Thời gian">{fmtDateTime(entry?.created_at)}</DetailRow>
        <DetailRow label="Tác nhân">
          {entry?.actor_name ?? '—'}{' '}
          <span className="text-xs text-muted-foreground">({entry?.actor_id ?? '—'})</span>
        </DetailRow>
        <DetailRow label="Entity">{entry?.entity_id ?? '—'}</DetailRow>
        <DetailRow label="IP">{entry?.ip_address ?? '—'}</DetailRow>
        <DetailRow label="User-Agent">
          <span className="break-all text-xs">{entry?.user_agent || '—'}</span>
        </DetailRow>
        <pre
          className={cn(
            'max-h-72 overflow-auto rounded-md border bg-muted/40 p-3 text-xs',
          )}
        >
          {entry?.payload ? JSON.stringify(entry.payload, null, 2) : '—'}
        </pre>
      </div>
    </FormDialog>
  );
}

export function AuditLogPage() {
  const list = useServerList<{
    entity_type?: string;
    action?: string;
    from?: string;
    to?: string;
  }>({ sort: 'created_at', order: 'desc' });
  const [detail, setDetail] = useState<AuditLogEntry | null>(null);

  const params = useMemo(
    () => ({ ...list.params, per_page: list.perPage }),
    [list.params, list.perPage],
  );
  const q = useListAuditLogs(params);

  const columns: ServerColumn<AuditLogEntry>[] = useMemo(
    () => [
      {
        id: 'time',
        header: 'Thời gian',
        sortKey: 'created_at',
        cell: (a) => (
          <span className="whitespace-nowrap text-sm">{fmtDateTime(a.created_at)}</span>
        ),
      },
      {
        id: 'actor',
        header: 'Tác nhân',
        cell: (a) => (
          <div>
            <p className="text-sm font-medium">{a.actor_name ?? '—'}</p>
            <p className="text-xs text-muted-foreground">{a.actor_id ?? ''}</p>
          </div>
        ),
      },
      {
        id: 'action',
        header: 'Hành động',
        cell: (a) => <StatusBadge label={a.action ?? '—'} tone="muted" />,
      },
      {
        id: 'entity',
        header: 'Đối tượng',
        cell: (a) => (
          <div>
            <p className="text-sm">{a.entity_type}</p>
            <p className="max-w-40 truncate text-xs text-muted-foreground">
              {a.entity_id ?? ''}
            </p>
          </div>
        ),
      },
      {
        id: 'ip',
        header: 'IP',
        cell: (a) => <span className="text-xs">{a.ip_address ?? '—'}</span>,
      },
      {
        id: 'act',
        header: 'Thao tác',
        cell: (a) => (
          <Button variant="outline" size="sm" onClick={() => setDetail(a)}>
            <Search size={14} /> Payload
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Nhật ký hoạt động</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Lịch sử toàn bộ thao tác trên hệ thống (chỉ đọc, không thể sửa/xoá), sắp xếp mới nhất trước.
          </p>
        </div>
      </header>
      <ServerTable
        data={q.data?.data}
        meta={q.data?.meta}
        columns={columns}
        rowKey={(a) => a.id ?? ''}
        isPending={q.isPending}
        isError={q.isError}
        error={q.error}
        onRetry={() => void q.refetch()}
        searchInput={list.searchInput}
        onSearchInput={list.setSearchInput}
        searchPlaceholder="Tìm hành động, đối tượng, tài khoản..."
        toolbar={
          <>
            <Input
              aria-label="Loại đối tượng"
              placeholder="Đối tượng (vd: students)"
              value={list.filters.entity_type ?? ''}
              onChange={(e) =>
                list.setFilter('entity_type', e.target.value || undefined)
              }
              className="w-44"
            />
            <Input
              aria-label="Hành động"
              placeholder="Hành động (vd: LOGIN)"
              value={list.filters.action ?? ''}
              onChange={(e) =>
                list.setFilter('action', e.target.value || undefined)
              }
              className="w-40"
            />
            <Input
              aria-label="Từ ngày"
              type="date"
              className="w-full sm:w-40"
              value={list.filters.from ?? ''}
              onChange={(e) =>
                list.setFilter('from', e.target.value || undefined)
              }
            />
            <Input
              aria-label="Đến ngày"
              type="date"
              className="w-full sm:w-40"
              value={list.filters.to ?? ''}
              onChange={(e) =>
                list.setFilter('to', e.target.value || undefined)
              }
            />
          </>
        }
        sort={list.sort}
        order={list.order}
        onToggleSort={list.toggleSort}
        page={list.page}
        onPage={list.setPage}
        perPage={list.perPage}
        onPerPage={list.setPageSize}
      />
      <PayloadDialog entry={detail} onClose={() => setDetail(null)} />
    </section>
  );
}