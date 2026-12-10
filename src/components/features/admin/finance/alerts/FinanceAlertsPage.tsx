import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Loading } from '@/components/shared/Feedback';
import { useListFinancialAlerts } from '@/api/endpoints/finance/finance';
import type { FinancialAlert } from '@/api/models';
import { StatusBadge } from '@/components/features/admin/common';
import { fmtDate, fmtInlineMoney, fmtMoney } from '@/components/features/admin/format';
import { panel } from '@/components/features/admin/finance/finance-panel';

const ALERT_TYPES: Record<string, { label: string; action: string }> = {
  cash_over_threshold: {
    label: 'Hóa đơn tiền mặt vượt ngưỡng',
    action: 'Kiểm tra chứng từ và hạn mức tiền mặt cấu hình.',
  },
  pending_approval: {
    label: 'Hóa đơn chờ duyệt',
    action: 'Duyệt theo tầng (GĐ/CSH) tại Hóa đơn.',
  },
  exam_fee_debt: { label: 'Công nợ lệ phí sát hạch', action: 'Thu lệ phí tại Thí sinh, lệ phí.' },
  submission_outstanding: {
    label: 'Phiếu nộp chưa thu đủ',
    action: 'Ghi nhận thanh toán tại Phiếu nộp.',
  },
  invoice_missing_no: { label: 'Thiếu số hóa đơn', action: 'Bổ sung số HĐ tại Hóa đơn.' },
  invoice_missing_file: { label: 'Thiếu ảnh/file hóa đơn', action: 'Tải chứng từ tại Hóa đơn.' },
  approved_unpaid: {
    label: 'Đã duyệt chưa thực chi',
    action: 'Ghi thực chi tại Hóa đơn (duyệt ≠ đã trả).',
  },
  yard_unremitted: {
    label: 'GV giữ tiền tập sân chưa nộp',
    action: 'Theo dõi khoản thu hộ tại Giờ tập sân.',
  },
  yard_remit_pending: {
    label: 'Khoản nộp chờ xác nhận',
    action: 'Kế toán xác nhận hoặc từ chối tại Sổ cái giao dịch.',
  },
  budget_exceeded: {
    label: 'Chi vượt dự toán ngân sách',
    action: 'Kiểm tra thực tế so với kế hoạch tại Ngân sách & dự toán.',
  },
};

export function FinanceAlertsPage({ path }: { path: (p: string) => string }) {
  const query = useListFinancialAlerts();
  const alerts = useMemo(
    () => (query.data?.data ?? []) as FinancialAlert[],
    [query.data],
  );
  const grouped = useMemo(() => {
    const m = new Map<string, FinancialAlert[]>();
    for (const a of alerts) {
      const k = a.type ?? 'unknown';
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return [...m.entries()];
  }, [alerts]);
  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <div role="alert" className={panel}>
        <p className="text-sm">Không tải được cảnh báo tài chính.</p>
        <Button className="mt-3" onClick={() => query.refetch()}>
          Thử lại
        </Button>
      </div>
    );
  return (
    <div className={panel}>
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Cảnh báo tài chính ({alerts.length})</h2>
        <p className="text-xs text-muted-foreground">
          Tổng hợp tự động từ dữ liệu thu chi thực tế theo hạn mức cấu hình trong Cài đặt hệ thống.
        </p>
      </div>
      {!alerts.length && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Info size={15} /> Không có cảnh báo nào cần xử lý.
        </p>
      )}
      <div className="space-y-4">
        {grouped.map(([type, items]) => {
          const meta = ALERT_TYPES[type] ?? { label: type, action: '' };
          return (
            <div key={type} className="rounded-md border">
              <div className="flex items-center justify-between border-b bg-slate-50 px-3 py-2">
                <p className="text-sm font-medium">
                  {meta.label} <span className="text-muted-foreground">({items.length})</span>
                </p>
                <p className="text-xs text-muted-foreground">{meta.action}</p>
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {items.map((a, i) => (
                    <tr key={i} className="border-b last:border-none">
                      <td className="p-2">
                        <StatusBadge
                          label={a.severity === 'warning' ? 'Cần xử lý' : 'Thông tin'}
                          tone={a.severity === 'warning' ? 'warn' : 'muted'}
                        />
                      </td>
                      <td className="p-2">{fmtInlineMoney(a.message ?? a.ref_code ?? a.entity_id)}</td>
                      <td className="whitespace-nowrap p-2 text-right tabular-nums">
                        {a.amount != null && fmtMoney(a.amount)}
                        {a.threshold != null && (
                          <span className="block text-xs text-muted-foreground">
                            ngưỡng {fmtMoney(a.threshold)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-2 text-right text-xs text-muted-foreground tabular-nums">
                        {fmtDate(a.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex gap-3 text-sm">
        <Link className="text-primary underline" to={path('expenses')}>
          Hóa đơn phương tiện
        </Link>
        <Link className="text-primary underline" to={path('submissions')}>
          Phiếu nộp hồ sơ
        </Link>
        <Link className="text-primary underline" to={path('reconcile')}>
          Đối soát
        </Link>
      </div>
    </div>
  );
}

// ============================ Tổng quan điều hành ============================
