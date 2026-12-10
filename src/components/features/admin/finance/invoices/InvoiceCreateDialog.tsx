import { hasPermission } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { getListInvoicesQueryKey, useCreateInvoice } from '@/api/endpoints/finance/finance';
import { useListInvestors } from '@/api/endpoints/investors/investors';
import { useListVehicles } from '@/api/endpoints/vehicles/vehicles';
import type { CreateInvoiceRequestKind } from '@/api/models';
import { PAYMENT_METHODS } from '@/components/features/admin/format';
import { INVOICE_KINDS, PAYERS } from '@/components/features/admin/finance/invoices/invoice-meta';

export function InvoiceCreateDialog({
  onClose,
  vehicleId,
}: {
  onClose: () => void;
  /** ORM-025 — prefill xe khi mở từ tab Bảo dưỡng trên trang Giấy tờ xe. */
  vehicleId?: string;
}) {
  const [form, setForm] = useState({
    vehicle_id: vehicleId ?? '',
    kind: 'FUEL' as CreateInvoiceRequestKind,
    invoice_no: '',
    supplier: '',
    invoice_date: '',
    amount: '',
    payment_method: 'CASH',
    paid_by: '',
    payer: 'CENTER',
    liters: '',
    tax_amount: '',
    description: '',
  });
  const perms = useAuthStore((s) => s.permissions);
  const vehicles = useListVehicles(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'vehicle:read') } },
  );
  const investors = useListInvestors(
    { per_page: 100 },
    { query: { enabled: hasPermission(perms, 'investor:read') } },
  );
  const create = useCreateInvoice();
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const investorName = (vid?: string) =>
    (investors.data?.data ?? []).find(
      (i) => i.id === (vehicles.data?.data ?? []).find((v) => v.id === vid)?.investor_id,
    )?.full_name;

  const submit = async () => {
    const amount = Math.round(Number(form.amount));
    if (!form.vehicle_id || !form.invoice_no.trim() || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Nhập xe, số hóa đơn và số tiền hợp lệ');
      return;
    }
    try {
      await create.mutateAsync({
        data: {
          vehicle_id: form.vehicle_id,
          kind: form.kind,
          invoice_no: form.invoice_no.trim(),
          supplier: form.supplier || undefined,
          invoice_date: form.invoice_date || undefined,
          amount,
          payment_method: form.payment_method as 'CASH',
          paid_by: form.paid_by || undefined,
          payer: form.payer as 'CENTER',
          liters:
            form.kind === 'FUEL' && form.liters !== '' ? Number(form.liters) : undefined,
          tax_amount: form.tax_amount !== '' ? Math.round(Number(form.tax_amount)) : undefined,
          description: form.description || undefined,
        },
      });
      toast.success('Đã ghi nhận hóa đơn');
      void queryClient.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      pending={create.isPending}
      title="Ghi nhận hóa đơn phương tiện"
      description="Không cho phép trùng số hóa đơn của cùng nhà cung cấp; khoản vượt hạn mức sẽ chuyển sang trạng thái chờ duyệt. Sau khi duyệt, kế toán ghi nhận thực chi riêng."
      className="max-w-3xl"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Xe" required>
          <Select
            value={form.vehicle_id}
            onChange={(e) => set('vehicle_id', e.target.value)}
            disabled={!!vehicleId}
          >
            <option value="">— Chọn xe —</option>
            {(vehicles.data?.data ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_number}
                {v.investor_id ? ` · ${investorName(v.id) ?? ''}` : ''}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Loại chi phí" required>
          <Select
            value={form.kind}
            onChange={(e) => set('kind', e.target.value as CreateInvoiceRequestKind)}
          >
            {Object.entries(INVOICE_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Người chi" required>
          <Select value={form.payer} onChange={(e) => set('payer', e.target.value)}>
            {Object.entries(PAYERS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Số hóa đơn" required>
          <Input
            value={form.invoice_no}
            maxLength={50}
            onChange={(e) => set('invoice_no', e.target.value)}
          />
        </Field>
        <Field label="Ngày hóa đơn">
          <Input
            type="date"
            value={form.invoice_date}
            onChange={(e) => set('invoice_date', e.target.value)}
          />
        </Field>
        <Field label="Nhà cung cấp">
          <Input
            value={form.supplier}
            maxLength={150}
            onChange={(e) => set('supplier', e.target.value)}
          />
        </Field>
        <Field label="Số tiền (VNĐ)" required>
          <Input
            type="number"
            min={1}
            step={1}
            value={form.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        </Field>
        <Field label="Thuế theo chứng từ">
          <Input
            type="number"
            min={0}
            step={1}
            value={form.tax_amount}
            onChange={(e) => set('tax_amount', e.target.value)}
          />
        </Field>
        {form.kind === 'FUEL' && (
          <Field label="Số lít nhiên liệu">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.liters}
              onChange={(e) => set('liters', e.target.value)}
            />
          </Field>
        )}
        <Field label="Phương thức thanh toán" required>
          <Select
            value={form.payment_method}
            onChange={(e) => set('payment_method', e.target.value)}
          >
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Người chi trực tiếp">
          <Input
            value={form.paid_by}
            maxLength={150}
            onChange={(e) => set('paid_by', e.target.value)}
          />
        </Field>
        <Field label="Nội dung" className="col-span-2 sm:col-span-3">
          <Input
            value={form.description}
            maxLength={500}
            onChange={(e) => set('description', e.target.value)}
          />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={create.isPending}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} loading={create.isPending}>
          {create.isPending ? 'Đang lưu...' : 'Ghi nhận'}
        </Button>
      </div>
    </FormDialog>
  );
}