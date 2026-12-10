import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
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
  useCreateInvestor,
  useDeleteInvestor,
  useGetInvestor,
  useGetInvestorOverview,
  useListInvestorInstructors,
  useListInvestorVehicles,
  useListInvestors,
  useUpdateInvestor,
} from '@/api/endpoints/investors/investors';
import type { Investor, InvestorCreateRequest, InvestorUpdateRequest } from '@/api/models';
import { cn } from '@/lib/utils';
import { DetailRow, StatusBadge } from './common';
import { fmtDate } from './format';

const formSchema = z.object({
  code: z.string().trim().max(50, 'Tối đa 50 ký tự'),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  phone: z.string().max(20, 'Tối đa 20 ký tự'),
  email: z.string().max(150, 'Tối đa 150 ký tự'),
  id_number: z.string().max(20, 'Tối đa 20 ký tự'),
  address: z.string(),
  joined_at: z.string(),
  note: z.string(),
  is_active: z.boolean(),
});
type FormValues = z.infer<typeof formSchema>;

function InvestorFormDialog({
  investor,
  onClose,
}: {
  investor: Investor | null | 'new';
  onClose: () => void;
}) {
  const isNew = investor === 'new';
  const editing = isNew ? null : investor;
  const create = useCreateInvestor();
  const update = useUpdateInvestor();
  const pending = create.isPending || update.isPending;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: editing?.code ?? '',
      full_name: editing?.full_name ?? '',
      phone: editing?.phone ?? '',
      email: editing?.email ?? '',
      id_number: editing?.id_number ?? '',
      address: editing?.address ?? '',
      joined_at: editing?.joined_at?.slice(0, 10) ?? '',
      note: editing?.note ?? '',
      is_active: editing?.is_active ?? true,
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    const onError = (err: unknown) => {
      const apiErr = toApiError(err);
      if (apiErr.code === 'CONFLICT') {
        setError('code', { type: 'server', message: 'Mã nhà đầu tư đã tồn tại.' });
        return;
      }
      const mapped = applyServerValidation(err, setError);
      if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
    };
    if (isNew) {
      const trimmedCode = values.code.trim();
      const data: InvestorCreateRequest = {
        ...(trimmedCode ? { code: trimmedCode } : {}),
        full_name: values.full_name.trim(),
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.email ? { email: values.email } : {}),
        ...(values.id_number ? { id_number: values.id_number } : {}),
        ...(values.address ? { address: values.address } : {}),
        ...(values.joined_at ? { joined_at: values.joined_at } : {}),
        ...(values.note ? { note: values.note } : {}),
      };
      create.mutate(
        { data },
        {
          onSuccess: (resp) => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/investors'] });
            toast.success(`Đã tạo nhà đầu tư ${resp.data?.code || trimmedCode || values.full_name}`);
            onClose();
          },
          onError,
        },
      );
    } else if (editing?.id) {
      const data: InvestorUpdateRequest = {
        full_name: values.full_name.trim(),
        phone: values.phone || null,
        email: values.email || null,
        id_number: values.id_number || null,
        address: values.address || null,
        joined_at: values.joined_at || null,
        note: values.note || null,
        is_active: values.is_active,
      };
      update.mutate(
        { id: editing.id, data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/investors'] });
            toast.success('Đã cập nhật nhà đầu tư');
            onClose();
          },
          onError,
        },
      );
    }
  });

  return (
    <FormDialog
      open={investor !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={isNew ? 'Thêm nhà đầu tư' : `Sửa nhà đầu tư ${editing?.code ?? ''}`}
      description="Phần lẻ lưu lượng chuyển khóa sau được tính tự động qua phân hệ Phân bổ lưu lượng."
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Mã nhà đầu tư"
            hint={isNew ? 'Bỏ trống để hệ thống tự động sinh mã NDT-001, NDT-002...' : undefined}
            error={errors.code?.message}
          >
            <Input
              disabled={!isNew}
              placeholder={isNew ? 'Bỏ trống để tự sinh (VD: NDT-001)' : 'NDT-001'}
              {...register('code')}
            />
          </Field>
          <Field label="Họ tên" required error={errors.full_name?.message}>
            <Input {...register('full_name')} />
          </Field>
          <Field label="Điện thoại" error={errors.phone?.message}>
            <Input {...register('phone')} />
          </Field>
          <Field label="Email" error={errors.email?.message}>
            <Input type="email" {...register('email')} />
          </Field>
          <Field label="Số định danh (CCCD)" error={errors.id_number?.message}>
            <Input {...register('id_number')} />
          </Field>
          <Field label="Ngày tham gia" error={errors.joined_at?.message}>
            <Input type="date" {...register('joined_at')} />
          </Field>
          <Field label="Địa chỉ" error={errors.address?.message} className="sm:col-span-2">
            <Input {...register('address')} />
          </Field>
          <Field label="Ghi chú" error={errors.note?.message} className="sm:col-span-2">
            <Input {...register('note')} />
          </Field>
        </div>
        {!isNew && (
          <>
            <p className="text-sm">
              <span className="text-muted-foreground">Phần lẻ chuyển khoá sau: </span>
              <strong>{editing?.carryover_quota ?? 0}</strong>
              <span className="ml-2 text-xs text-muted-foreground">(chỉ xem)</span>
            </p>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" {...register('is_active')} />
              Đang hoạt động
            </label>
          </>
        )}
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
            {pending ? 'Đang lưu...' : isNew ? 'Tạo nhà đầu tư' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function NestedVehicles({ investorId }: { investorId: string }) {
  const q = useListInvestorVehicles(investorId, { per_page: 50 });
  if (q.isPending) return <Loading label="Đang tải xe..." />;
  if (q.isError)
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const rows = q.data?.data ?? [];
  if (!rows.length) return <EmptyState title="Chưa có xe nào" />;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <table>
      <thead>
        <tr>
          <th>Biển số</th>
          <th>Hạng</th>
          <th>Hạn GP tập lái</th>
          <th>DAT IMEI</th>
          <th>Trạng thái</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((v) => {
          const exp = v.permit_expires_at?.slice(0, 10);
          const expired = exp ? exp < today : null;
          return (
            <tr key={v.id}>
              <td className="font-semibold">{v.plate_number}</td>
              <td>{v.license_class || '—'}</td>
              <td>
                {exp ? (
                  <StatusBadge
                    label={fmtDate(v.permit_expires_at)}
                    tone={expired ? 'bad' : 'good'}
                  />
                ) : (
                  '—'
                )}
              </td>
              <td>{v.dat_imei || '—'}</td>
              <td>{v.status || '—'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function NestedInstructors({ investorId }: { investorId: string }) {
  const q = useListInvestorInstructors(investorId, { per_page: 50 });
  if (q.isPending) return <Loading label="Đang tải giáo viên..." />;
  if (q.isError)
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  const rows = q.data?.data ?? [];
  if (!rows.length) return <EmptyState title="Chưa có giáo viên liên quan" />;
  const today = new Date().toISOString().slice(0, 10);
  const TYPE_LABELS: Record<string, string> = {
    THEORY: 'Lý thuyết',
    PRACTICE: 'Thực hành',
    BOTH: 'LT + TH',
  };
  return (
    <table>
      <thead>
        <tr>
          <th>Mã GV</th>
          <th>Họ tên</th>
          <th>Loại GV</th>
          <th>Hạn chứng chỉ</th>
          <th>Trạng thái</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((t) => {
          const exp = t.cert_expires_at?.slice(0, 10);
          return (
            <tr key={t.id}>
              <td className="font-semibold">{t.code}</td>
              <td>{t.full_name}</td>
              <td>
                {t.instructor_type ? (TYPE_LABELS[t.instructor_type] ?? t.instructor_type) : '—'}
              </td>
              <td>
                {exp ? (
                  <StatusBadge
                    label={fmtDate(t.cert_expires_at)}
                    tone={exp < today ? 'bad' : 'good'}
                  />
                ) : (
                  '—'
                )}
              </td>
              <td>{t.status || '—'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function InvestorOverviewPanel({ investorId }: { investorId: string }) {
  const q = useGetInvestorOverview(investorId);
  if (q.isPending) return <Loading label="Đang tải tổng hợp..." />;
  if (q.isError) {
    return (
      <p role="alert" className="p-3 text-sm text-destructive">
        {getErrorMessage(q.error)}
      </p>
    );
  }
  const o = q.data?.data;
  if (!o) return <EmptyState title="Không có dữ liệu tổng hợp" />;
  const stats: Array<[string, React.ReactNode]> = [
    ['Tổng số xe', o.vehicles_total ?? 0],
    [
      'Xe còn hạn / hết hạn GP',
      <span key="v">
        <strong className="text-emerald-600">{o.vehicles_permit_valid ?? 0}</strong>
        {' / '}
        <strong className="text-red-600">{o.vehicles_permit_expired ?? 0}</strong>
      </span>,
    ],
    ['Tổng giáo viên', o.instructors_total ?? 0],
    ['GV đang hoạt động', o.instructors_active ?? 0],
    [
      'GV thực hành hợp lệ',
      <span key="pi" title="Số giáo viên thực hành còn hạn chứng chỉ của nhóm">
        {o.practice_instructors_valid ?? 0}
      </span>,
    ],
    ['Điểm lưu lượng (hiện hành)', o.quota_points ?? 0],
    ['Phần lẻ chuyển khoá', o.carryover_quota ?? 0],
    [
      'Cảnh báo giấy tờ',
      `${o.alerts_expiring_vehicles ?? 0} xe · ${o.alerts_expiring_certs ?? 0} chứng chỉ`,
    ],
  ];
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Tổng hợp nguồn lực thuộc phạm vi quản lý của nhóm nhà đầu tư.
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-md border p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function InvestorDetail({ investor: selected }: { investor: Investor }) {
  const detail = useGetInvestor(selected.id ?? '', { query: { enabled: !!selected.id } });
  const [tab, setTab] = useState<'info' | 'vehicles' | 'instructors' | 'overview'>('info');
  const permissions = useAuthStore((s) => s.permissions);
  const canVehicles = hasPermission(permissions, 'vehicle:read');
  const canInstructors = hasPermission(permissions, 'instructor:read');
  const tabs = [
    ['info', 'Thông tin'],
    ['overview', 'Tổng hợp nguồn lực'],
    ['vehicles', 'Xe liên quan'],
    ['instructors', 'Giáo viên liên quan'],
  ] as const;
  if (detail.isPending) return <Loading label="Đang tải nhà đầu tư..." />;
  if (detail.isError || !detail.data?.data) return <div role="alert" className="space-y-2 text-sm text-destructive">
    <p>{getErrorMessage(detail.error ?? new Error('Không có dữ liệu nhà đầu tư.'))}</p>
    <Button variant="outline" onClick={() => void detail.refetch()}>Thử lại</Button>
  </div>;
  const investor = detail.data.data;
  return (
    <div>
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
      {tab === 'info' && (
        <div>
          <DetailRow label="Mã NĐT">{investor.code}</DetailRow>
          <DetailRow label="Họ tên">{investor.full_name}</DetailRow>
          <DetailRow label="Điện thoại">{investor.phone || '—'}</DetailRow>
          <DetailRow label="Email">{investor.email || '—'}</DetailRow>
          <DetailRow label="CCCD">{investor.id_number || '—'}</DetailRow>
          <DetailRow label="Địa chỉ">{investor.address || '—'}</DetailRow>
          <DetailRow label="Ngày tham gia">{fmtDate(investor.joined_at)}</DetailRow>
          <DetailRow label="Phần lẻ chuyển khoá sau">
            {investor.carryover_quota ?? 0}
            <span className="ml-2 text-xs text-muted-foreground">(read-only)</span>
          </DetailRow>
          <DetailRow label="Trạng thái">
            {investor.is_active ? (
              <StatusBadge label="Hoạt động" tone="good" />
            ) : (
              <StatusBadge label="Ngừng" tone="bad" />
            )}
          </DetailRow>
          <DetailRow label="Ghi chú">{investor.note || '—'}</DetailRow>
        </div>
      )}
      {tab === 'overview' && investor.id && <InvestorOverviewPanel investorId={investor.id} />}
      {tab === 'vehicles' && investor.id && (
        <div className="ops-table-scroll">
          {canVehicles ? (
            <NestedVehicles investorId={investor.id} />
          ) : (
            <EmptyState title="Tài khoản chưa được cấp quyền xem danh sách xe liên quan" />
          )}
        </div>
      )}
      {tab === 'instructors' && investor.id && (
        <div className="ops-table-scroll">
          {canInstructors ? (
            <NestedInstructors investorId={investor.id} />
          ) : (
            <EmptyState title="Tài khoản chưa được cấp quyền xem danh sách giáo viên" />
          )}
        </div>
      )}
    </div>
  );
}

export default function InvestorsPage() {
  const list = useServerList<{ is_active?: boolean }>({ perPage: 10, sort: 'code' });
  const query = useListInvestors(list.params);
  const [form, setForm] = useState<Investor | 'new' | null>(null);
  const [viewing, setViewing] = useState<Investor | null>(null);
  const [deleting, setDeleting] = useState<Investor | null>(null);
  const del = useDeleteInvestor();

  const columns: ServerColumn<Investor>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Mã NĐT',
        sortKey: 'code',
        cell: (i) => <span className="font-semibold text-slate-800">{i.code}</span>,
      },
      { id: 'name', header: 'Họ tên', sortKey: 'full_name', cell: (i) => i.full_name || '—' },
      {
        id: 'phone',
        header: 'Điện thoại',
        cell: (i) => <span className="whitespace-nowrap">{i.phone || '—'}</span>,
      },
      // ORM-017 — bảng NĐT tự cập nhật ([D] §6): số xe, xe hết hạn,
      // số GV, điểm lưu lượng, phần lẻ — BE enrich per page.
      {
        id: 'vehicles',
        header: 'Số xe',
        cell: (i) => i.vehicles_total ?? 0,
      },
      {
        id: 'vehicles_exp',
        header: 'Xe hết hạn',
        cell: (i) => (
          <span className={(i.vehicles_permit_expired ?? 0) > 0 ? 'font-semibold text-red-700' : ''}>
            {i.vehicles_permit_expired ?? 0}
          </span>
        ),
      },
      {
        id: 'instructors',
        header: 'Số GV',
        cell: (i) => i.instructors_active ?? 0,
      },
      {
        id: 'points',
        header: 'Điểm lưu lượng',
        cell: (i) => i.quota_points ?? 0,
      },
      {
        id: 'carry',
        header: 'Phần lẻ chuyển khoá',
        sortKey: 'carryover_quota',
        cell: (i) => i.carryover_quota ?? 0,
      },
      {
        id: 'joined',
        header: 'Ngày tham gia',
        sortKey: 'joined_at',
        cell: (i) => fmtDate(i.joined_at),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        cell: (i) =>
          i.is_active ? (
            <StatusBadge label="Hoạt động" tone="good" />
          ) : (
            <StatusBadge label="Ngừng" tone="bad" />
          ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: (i) => (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="ops-row-action"
              title="Chi tiết"
              aria-label="Chi tiết"
              onClick={() => setViewing(i)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Can permission="investor:manage">
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Chỉnh sửa"
                aria-label="Chỉnh sửa"
                onClick={() => setForm(i)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                className="ops-row-action"
                title="Xoá"
                aria-label="Xoá"
                onClick={() => setDeleting(i)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </Can>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <section>
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Nhà đầu tư</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Nhà đầu tư góp xe và giáo viên; phần lẻ lưu lượng chỉ đổi qua quota flow.
          </p>
        </div>
        <Can permission="investor:manage">
          <Button onClick={() => setForm('new')}>
            <Plus className="h-4 w-4" />
            Thêm nhà đầu tư
          </Button>
        </Can>
      </header>
      <ServerTable
        data={query.data?.data}
        meta={query.data?.meta}
        columns={columns}
        rowKey={(i) => i.id ?? i.code ?? ''}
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
          <Select
            value={list.filters.is_active === undefined ? '' : String(list.filters.is_active)}
            onChange={(e) =>
              list.setFilter(
                'is_active',
                e.target.value === '' ? undefined : e.target.value === 'true',
              )
            }
            aria-label="Lọc trạng thái"
            className="w-40"
          >
            <option value="">Mọi trạng thái</option>
            <option value="true">Đang hoạt động</option>
            <option value="false">Ngừng</option>
          </Select>
        }
      />

      {form !== null && <InvestorFormDialog investor={form} onClose={() => setForm(null)} />}

      <FormDialog
        open={!!viewing}
        onOpenChange={(open) => !open && setViewing(null)}
        title={`Nhà đầu tư ${viewing?.code ?? ''}`}
      >
        {viewing && <InvestorDetail investor={viewing} />}
      </FormDialog>

      <ConfirmDialog
        confirmLabel="Xóa nhà đầu tư"
        tone="destructive"
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Xoá nhà đầu tư ${deleting?.code ?? ''}?`}
        description="Xoá mềm — không xoá được khi còn xe, giáo viên hoặc giao dịch liên quan (409)."
        pending={del.isPending}
        onConfirm={() => {
          if (!deleting?.id || del.isPending) return;
          del.mutate(
            { id: deleting.id },
            {
              onSuccess: () => {
                void queryClient.invalidateQueries({ queryKey: ['/api/v1/investors'] });
                toast.success('Đã xoá nhà đầu tư');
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