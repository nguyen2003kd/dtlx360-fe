import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InvoiceCreateDialog } from '@/components/features/admin/finance/invoices/InvoiceCreateDialog';
import { Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import { getGetVehicleMaintenanceQueryKey, useGetVehicleMaintenance } from '@/api/endpoints/vehicles/vehicles';
import { fmtDate } from '@/components/features/admin/format';

// ---------- Maintenance history ----------

const KIND_LABELS: Record<string, string> = {
  FUEL: 'Nhiên liệu',
  REPAIR: 'Sửa chữa',
  MAINTENANCE: 'Bảo dưỡng',
  PARTS: 'Phụ tùng',
  OTHER: 'Khác',
};

export function MaintenancePanel({ vehicleId }: { vehicleId: string }) {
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