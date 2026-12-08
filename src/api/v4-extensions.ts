import { useMutation, useQuery } from '@tanstack/react-query';
import { customInstance } from './mutator/custom-instance';
import type { PageMeta } from './models';

export interface Envelope<T> {
  data: T;
  meta?: PageMeta;
}

// ==================== 1. Thu – Chi vận hành chung ====================

export interface VoucherView {
  id: string;
  tx_type: 'EXPENSE' | 'OTHER_INCOME';
  direction: 'IN' | 'OUT';
  amount: number;
  payment_method?: string;
  paid_by?: string;
  approval_status?: string;
  created_at: string;
  category: string;
  voucher_no?: string;
  voucher_date?: string;
  counterparty?: string;
  description?: string;
  paid_amount: number;
  outstanding: number;
  required_tier?: string;
  tier_configured?: boolean;
  details?: Record<string, unknown>;
}

export interface CreateVoucherInput {
  direction: 'IN' | 'OUT';
  category: string;
  voucher_no?: string;
  voucher_date?: string;
  counterparty?: string;
  amount: number;
  payment_method: string;
  paid_by?: string;
  description: string;
  pay_immediately?: boolean;
}

export function useListVouchers(params: Record<string, unknown>) {
  return useQuery({
    queryKey: ['/api/v1/finance/vouchers', params],
    queryFn: ({ signal }) =>
      customInstance<Envelope<VoucherView[]>>({
        url: '/api/v1/finance/vouchers',
        method: 'GET',
        params,
        signal,
      }),
  });
}

export function useCreateVoucher() {
  return useMutation({
    mutationFn: (data: CreateVoucherInput) =>
      customInstance<Envelope<VoucherView>>({
        url: '/api/v1/finance/vouchers',
        method: 'POST',
        data,
      }),
  });
}

export function useApproveVoucher() {
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<Envelope<VoucherView>>({
        url: `/api/v1/finance/vouchers/${id}/approve`,
        method: 'POST',
      }),
  });
}

export function useRejectVoucher() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      customInstance<Envelope<VoucherView>>({
        url: `/api/v1/finance/vouchers/${id}/reject`,
        method: 'POST',
        data: { reason },
      }),
  });
}

export function usePayVoucher() {
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: {
        amount: number;
        payment_method?: string;
        paid_by?: string;
        reference?: string;
        paid_at?: string;
        note?: string;
      };
    }) =>
      customInstance<Envelope<VoucherView>>({
        url: `/api/v1/finance/vouchers/${id}/payments`,
        method: 'POST',
        data,
      }),
  });
}

export function useRefundSubmission() {
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: {
        amount: number;
        payment_method?: string;
        paid_by?: string;
        reference?: string;
        paid_at?: string;
        note?: string;
      };
    }) =>
      customInstance<Envelope<unknown>>({
        url: `/api/v1/finance/submissions/${id}/refund`,
        method: 'POST',
        data,
      }),
  });
}

// ==================== 2. Lương & Bảo hiểm nhân viên ====================

export interface StaffEmployee {
  id: string;
  code: string;
  full_name: string;
  position: string;
  department?: string;
  monthly_salary: number;
  insurance_salary: number;
  has_insurance: boolean;
  is_active: boolean;
  joined_at?: string;
  note?: string;
}

export interface PayrollRosterResponse {
  employer_insurance_rate: number;
  employee_insurance_rate: number;
  active_count: number;
  insured_count: number;
  total_monthly_salary: number;
  total_employer_insurance: number;
  employees?: StaffEmployee[];
  can_view_individuals: boolean;
}

export interface PayrollMonthSummary {
  month: string;
  salary_tx_id?: string;
  insurance_tx_id?: string;
  employee_count: number;
  salary_amount: number;
  insurance_amount: number;
  total_amount: number;
  paid_amount: number;
  locked: boolean;
  status: string;
  updated_at?: string;
}

export function useGetPayrollRoster() {
  return useQuery({
    queryKey: ['/api/v1/finance/payroll/staff'],
    queryFn: ({ signal }) =>
      customInstance<Envelope<PayrollRosterResponse>>({
        url: '/api/v1/finance/payroll/staff',
        method: 'GET',
        signal,
      }),
  });
}

export function useSavePayrollRoster() {
  return useMutation({
    mutationFn: (data: {
      employer_insurance_rate: number;
      employee_insurance_rate: number;
      employees: StaffEmployee[];
    }) =>
      customInstance<Envelope<PayrollRosterResponse>>({
        url: '/api/v1/finance/payroll/staff',
        method: 'PUT',
        data,
      }),
  });
}

export function useListPayrollMonths(year?: string) {
  return useQuery({
    queryKey: ['/api/v1/finance/payroll/months', year],
    queryFn: ({ signal }) =>
      customInstance<Envelope<PayrollMonthSummary[]>>({
        url: '/api/v1/finance/payroll/months',
        method: 'GET',
        params: year ? { year } : undefined,
        signal,
      }),
  });
}

export function useGeneratePayroll() {
  return useMutation({
    mutationFn: (data: { month: string; note?: string }) =>
      customInstance<Envelope<PayrollMonthSummary>>({
        url: '/api/v1/finance/payroll/generate',
        method: 'POST',
        data,
      }),
  });
}

export function usePayPayrollMonth() {
  return useMutation({
    mutationFn: ({
      month,
      data,
    }: {
      month: string;
      data: { payment_method?: string; paid_by?: string; reference?: string; note?: string };
    }) =>
      customInstance<Envelope<PayrollMonthSummary>>({
        url: `/api/v1/finance/payroll/${month}/pay`,
        method: 'POST',
        data,
      }),
  });
}

// ==================== 3. Ngân sách & Dự toán năm ====================

export interface BudgetLineReport {
  category: string;
  label: string;
  direction: 'IN' | 'OUT';
  planned_amount: number;
  actual_amount: number;
  remaining: number;
  completion_pct: number;
  expected_pct: number;
  status: string;
  status_label: string;
  note?: string;
}

export interface AnnualBudgetReport {
  year: number;
  elapsed_pct: number;
  total_planned_revenue: number;
  total_actual_revenue: number;
  total_planned_expense: number;
  total_actual_expense: number;
  configured: boolean;
  lines: BudgetLineReport[];
}

export function useGetBudgetReport(year: number) {
  return useQuery({
    queryKey: ['/api/v1/finance/budgets', year],
    queryFn: ({ signal }) =>
      customInstance<Envelope<AnnualBudgetReport>>({
        url: '/api/v1/finance/budgets',
        method: 'GET',
        params: { year },
        signal,
      }),
  });
}

export function useSaveBudget() {
  return useMutation({
    mutationFn: ({
      year,
      lines,
    }: {
      year: number;
      lines: {
        category: string;
        label: string;
        direction: 'IN' | 'OUT';
        planned_amount: number;
        note?: string;
      }[];
    }) =>
      customInstance<Envelope<AnnualBudgetReport>>({
        url: `/api/v1/finance/budgets/${year}`,
        method: 'PUT',
        data: { lines },
      }),
  });
}

// ==================== 4. Báo cáo tài chính kỳ & So sánh năm ====================

export interface PeriodBucket {
  label: string;
  revenue: number;
  expense: number;
  net_operating: number;
  pass_through_in: number;
  pass_through_out: number;
  compare_revenue: number;
  compare_expense: number;
  compare_net: number;
}

export interface PeriodFinanceReport {
  year: number;
  compare_year: number;
  granularity: 'month' | 'quarter';
  operating_revenue: number;
  operating_expense: number;
  operating_net: number;
  pass_through_in: number;
  pass_through_out: number;
  pass_through_held: number;
  cash_in_total: number;
  cash_out_total: number;
  cash_balance: number;
  receivable_debt: number;
  payable_unpaid: number;
  pending_approval_sum: number;
  compare_revenue: number;
  compare_expense: number;
  compare_net: number;
  periods: PeriodBucket[];
}

export function usePeriodFinanceReport(
  year: number,
  compareYear: number,
  granularity: 'month' | 'quarter',
) {
  return useQuery({
    queryKey: ['/api/v1/finance/period-report', year, compareYear, granularity],
    queryFn: ({ signal }) =>
      customInstance<Envelope<PeriodFinanceReport>>({
        url: '/api/v1/finance/period-report',
        method: 'GET',
        params: { year, compare_year: compareYear, granularity },
        signal,
      }),
  });
}

// ==================== 5. Import GV, Cabin & Theo dõi GPLX ====================

export type ImportKind = 'vehicles' | 'instructors' | 'theory' | 'cabin' | 'dat' | 'c08';

export interface GenericImportReport {
  importer: string;
  sheet: string;
  file_hash: string;
  preview: boolean;
  total_rows: number;
  valid_count: number;
  invalid_count: number;
  applied?: number;
  inserted?: number;
  updated?: number;
  unchanged?: number;
  skipped_duplicates?: number;
  skipped_returned?: number;
  errors?: { row?: number; column?: string; field?: string; message: string }[];
}

export async function runImportFile(
  kind: ImportKind,
  file: File,
  preview: boolean,
): Promise<GenericImportReport | undefined> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await customInstance<Envelope<GenericImportReport>>({
    url: `/api/v1/import/${kind}/${preview ? 'preview' : 'confirm'}`,
    method: 'POST',
    data: fd,
  });
  return res.data;
}

export async function downloadImportTemplate(kind: string): Promise<void> {
  const blob = await customInstance<Blob>({
    url: `/api/v1/import/template/${kind}`,
    method: 'GET',
    responseType: 'blob',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mau_import_${kind}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export interface GplxIssuanceInfo {
  status?: 'WAITING_ISSUANCE' | 'ISSUED' | 'DELIVERED';
  license_no?: string;
  issued_date?: string;
  delivered_date?: string;
  receiver_name?: string;
  archive_code?: string;
  note?: string;
  updated_at?: string;
}

export interface GplxIssuancePayload {
  status: 'WAITING_ISSUANCE' | 'ISSUED' | 'DELIVERED';
  license_no?: string;
  issued_date?: string;
  delivered_date?: string;
  receiver_name?: string;
  archive_code?: string;
  note?: string;
}

export function useUpdateEnrollmentGplx() {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: GplxIssuancePayload }) =>
      customInstance<Envelope<unknown>>({
        url: `/api/v1/enrollments/${id}/gplx`,
        method: 'PUT',
        data,
      }),
  });
}

export async function downloadCourseDossiersZip(
  courseId: string,
  courseCode?: string,
): Promise<void> {
  const blob = await customInstance<Blob>({
    url: `/api/v1/courses/${courseId}/dossiers/download`,
    method: 'GET',
    responseType: 'blob',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ho-so-khoa-${(courseCode || courseId.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
