import { useMemo, useState } from 'react';
import { Eye, FileSpreadsheet, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Can } from '@/auth/PermissionGuard';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { StatusBadge, DetailRow } from './common';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useCourseGraduationEligibility } from '@/api/endpoints/graduation/graduation';
import {
  usePreviewReport2,
  useSubmitReport2,
  useListCertificates,
  useCertPreview,
  usePrintCertificate,
} from '@/api/endpoints/report2/report2';
import type { CertificateView } from '@/api/models';
import { ExamSessionsPage, SessionDetail } from './ExamsPages';
import type { ExamSession } from '@/api/models';

const panel = 'rounded-lg border bg-card p-4 sm:p-5';

const ELIGIBILITY_LABELS: Record<string, string> = {
  ELIGIBLE: 'Đủ điều kiện',
  INELIGIBLE: 'Chưa đủ điều kiện',
  UNDETERMINED: 'Chưa xác định',
};
const ELIGIBILITY_TONE: Record<string, 'good' | 'bad' | 'warn' | 'muted'> = {
  ELIGIBLE: 'good',
  INELIGIBLE: 'bad',
  UNDETERMINED: 'warn',
};
const STEP_LABELS: Record<number, string> = {
  1: 'Tiếp nhận',
  2: 'Hồ sơ',
  3: 'Lý thuyết',
  4: 'Thực hành',
  5: 'Xét tốt nghiệp',
  6: 'Chờ sát hạch',
  7: 'Sát hạch',
  8: 'Thi lại',
  9: 'Hoàn thành',
};

function useCoursePicker() {
  const courses = useListCourses({ per_page: 100 });
  const [courseId, setCourseId] = useState('');
  const picker = (
    <Field label="Khoá học" required>
      <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
        <option value="">— Chọn khoá —</option>
        {(courses.data?.data ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.code} · {c.license_class}
          </option>
        ))}
      </Select>
    </Field>
  );
  return { courseId, picker, courses };
}

// ============================ Điều kiện tốt nghiệp ====================

export function GraduationEligibilityPage() {
  const { courseId, picker } = useCoursePicker();
  const q = useCourseGraduationEligibility(courseId, { query: { enabled: !!courseId } });
  const rows = useMemo(() => q.data?.data?.rows ?? [], [q.data]);
  const counts = useMemo(() => {
    const c = { ELIGIBLE: 0, INELIGIBLE: 0, UNDETERMINED: 0 };
    for (const r of rows)
      c[r.eligibility?.status as keyof typeof c] =
        (c[r.eligibility?.status as keyof typeof c] ?? 0) + 1;
    return c;
  }, [rows]);

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Điều kiện tốt nghiệp</h1>
          <p>
            Đánh giá 5 chỉ số (lý thuyết, cabin, km DAT, DAT ban đêm, đường trường số tự động)
            theo program_snapshot của khoá + hồ sơ giấy tờ + sức khỏe. Cùng một bộ đánh giá với
            kỳ xét — thiếu định mức/dữ liệu → Chưa xác định, không coi là đủ.
          </p>
        </div>
      </header>
      <div className={panel}>
        <div className="max-w-md">{picker}</div>
      </div>
      {courseId &&
        (q.isPending ? (
          <Loading label="Đang đánh giá điều kiện..." />
        ) : q.isError ? (
          <div role="alert" className={panel}>
            <p>Không đánh giá được.</p>
            <Button className="mt-2" onClick={() => q.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <StatusBadge label={`${counts.ELIGIBLE} đủ điều kiện`} tone="good" />
              <StatusBadge label={`${counts.INELIGIBLE} chưa đủ`} tone="bad" />
              <StatusBadge label={`${counts.UNDETERMINED} chưa xác định`} tone="warn" />
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted">
                  <tr>
                    {['Học viên', 'Bước', 'Điều kiện', 'Lý do'].map((c) => (
                      <th key={c} className="whitespace-nowrap p-3">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.enrollment_id} className="border-t">
                      <td className="p-3">
                        <p className="font-medium">{r.student_code}</p>
                        <p className="text-xs text-muted-foreground">{r.full_name}</p>
                      </td>
                      <td className="p-3 text-xs">
                        {r.workflow_step} · {STEP_LABELS[r.workflow_step ?? 0] ?? ''}
                      </td>
                      <td className="p-3">
                        <StatusBadge
                          label={
                            ELIGIBILITY_LABELS[r.eligibility?.status ?? ''] ??
                            r.eligibility?.status ??
                            '—'
                          }
                          tone={ELIGIBILITY_TONE[r.eligibility?.status ?? ''] ?? 'muted'}
                        />
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        <ul className="list-inside list-disc">
                          {(r.eligibility?.reasons ?? []).map((x, i) => (
                            <li key={i}>{x}</li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-muted-foreground">
                        Khoá chưa có học viên.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ))}
      {!courseId && <EmptyState title="Chọn khoá để xem điều kiện tốt nghiệp" />}
    </div>
  );
}

// ============================ Kết quả tốt nghiệp ======================

export function GraduationResultsPage() {
  const [session, setSession] = useState<ExamSession | null>(null);
  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Kết quả tốt nghiệp</h1>
          <p>
            Nhập điểm/kết quả từng phần kiểm tra (catalog theo exam.config của kỳ), tổng hợp
            kết quả, chốt kỳ. Kỳ đã chốt là bất biến.
          </p>
        </div>
      </header>
      {session ? (
        <div className="space-y-3">
          <Button variant="outline" onClick={() => setSession(null)}>
            ← Chọn kỳ khác
          </Button>
          <SessionDetail session={session} />
        </div>
      ) : (
        <ExamSessionsPage type="GRADUATION" onPick={setSession} />
      )}
    </div>
  );
}

// ============================ Báo cáo 2 ================================

export function Report2Page() {
  const { courseId, picker } = useCoursePicker();
  const q = usePreviewReport2(courseId, { query: { enabled: !!courseId } });
  const submit = useSubmitReport2();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const d = q.data?.data;

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Báo cáo 2 — danh sách tốt nghiệp</h1>
          <p>
            Kiểm tra lại sức khỏe tại thời điểm lập báo cáo; rà soát định danh/hồ sơ. Export là
            nội bộ — không phải biểu mẫu pháp lý và không đồng nghĩa đã gửi Sở (template chính
            thức: NOT VERIFIED).
          </p>
        </div>
      </header>
      <div className={panel}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-72">{picker}</div>
          {d && (
            <Can permission="exam:manage">
              <Button
                variant="outline"
                onClick={() => setConfirmOpen(true)}
                disabled={submit.isPending || !(d.eligible_count ?? 0)}
              >
                <FileSpreadsheet size={15} />
                Ghi nhận đã lập BC2
              </Button>
            </Can>
          )}
        </div>
        {d && (
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge label={`${d.total ?? 0} học viên`} tone="muted" />
            <StatusBadge label={`${d.eligible_count ?? 0} đưa vào BC2`} tone="good" />
            <StatusBadge label={`${d.sent_count ?? 0} đã gửi`} tone="warn" />
          </div>
        )}
      </div>
      {courseId &&
        (q.isPending ? (
          <Loading label="Đang lập báo cáo..." />
        ) : q.isError ? (
          <div role="alert" className={panel}>
            <p>Không lập được báo cáo.</p>
            <Button className="mt-2" onClick={() => q.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {[
                    'Học viên',
                    'Số CC',
                    'Đã TN',
                    'Sức khoẻ',
                    'eKYC',
                    'Hồ sơ thiếu',
                    'Đã gửi',
                    'ĐK đưa BC2',
                  ].map((c) => (
                    <th key={c} className="whitespace-nowrap p-3">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(d?.entries ?? []).map((e) => (
                  <tr key={e.enrollment_id} className="border-t">
                    <td className="p-3">
                      <p className="font-medium">{e.student_code}</p>
                      <p className="text-xs text-muted-foreground">{e.full_name}</p>
                    </td>
                    <td className="p-3 font-mono text-xs">{e.cert_no || '—'}</td>
                    <td className="p-3">
                      <StatusBadge label={e.graduated ? 'Đã TN' : 'Chưa'} tone={e.graduated ? 'good' : 'muted'} />
                    </td>
                    <td className="p-3">
                      {e.health_expired ? (
                        <StatusBadge label="Hết hạn" tone="bad" />
                      ) : (
                        <StatusBadge label="Còn hạn" tone="good" />
                      )}
                    </td>
                    <td className="p-3">
                      {e.ekyc_missing ? (
                        <StatusBadge label="Thiếu eKYC" tone="warn" />
                      ) : (
                        <StatusBadge label="Đã có" tone="muted" />
                      )}
                    </td>
                    <td className="p-3 text-xs">
                      {(e.missing ?? []).length ? (e.missing ?? []).join(', ') : '—'}
                    </td>
                    <td className="p-3">
                      <StatusBadge label={e.sent ? 'Đã gửi' : 'Chưa gửi'} tone={e.sent ? 'warn' : 'muted'} />
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        label={e.eligible ? 'Đưa vào BC2' : 'Không'}
                        tone={e.eligible ? 'good' : 'muted'}
                      />
                    </td>
                  </tr>
                ))}
                {!d?.entries?.length && (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      Khoá chưa có học viên.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ))}
      {!courseId && <EmptyState title="Chọn khoá để xem Báo cáo 2" />}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ghi nhận đã lập Báo cáo 2?"
        description="Đánh dấu các học viên đủ điều kiện của khoá là đã lập BC2 (sent). Không tự gửi Sở — việc nộp hồ sơ theo quy trình riêng."
        pending={submit.isPending}
        onConfirm={async () => {
          try {
            await submit.mutateAsync({ id: courseId });
            toast.success('Đã ghi nhận Báo cáo 2');
            setConfirmOpen(false);
            void q.refetch();
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

// ============================ Chứng chỉ & thẻ HV =======================

function CertPrintDialog({
  cert,
  onClose,
}: {
  cert: CertificateView | null;
  onClose: () => void;
}) {
  const eid = cert?.enrollment_id ?? '';
  const preview = useCertPreview(eid, { query: { enabled: !!eid } });
  const print = usePrintCertificate();
  const [certNo, setCertNo] = useState('');
  const d = preview.data?.data;

  const onPrint = async (reprint: boolean) => {
    if (!eid) return;
    try {
      const resp = await print.mutateAsync({
        id: eid,
        data: reprint || d?.cert_no ? {} : { cert_no: certNo },
      });
      const r = resp.data;
      toast.success(
        r?.reprint ? `In lại số ${r.cert_no}` : `Đã cấp số chứng chỉ ${r?.cert_no ?? ''}`,
      );
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
      void preview.refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!cert}
      onOpenChange={(o) => !o && onClose()}
      title={`Chứng chỉ — ${cert?.student_code ?? ''} ${cert?.full_name ?? ''}`}
      className="max-w-2xl"
    >
      {preview.isPending ? (
        <Loading label="Đang tải dữ liệu in..." />
      ) : preview.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Không tải được dữ liệu chứng chỉ.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <DetailRow label="Học viên">
              {d?.student_code} · {d?.full_name}
            </DetailRow>
            <DetailRow label="CCCD">{d?.cccd_number || '—'}</DetailRow>
            <DetailRow label="Hạng">{d?.license_class || '—'}</DetailRow>
            <DetailRow label="Đã tốt nghiệp">{d?.graduated ? 'Có' : 'Chưa'}</DetailRow>
            <DetailRow label="Bước">
              {d?.workflow_step} · {STEP_LABELS[d?.workflow_step ?? 0] ?? ''}
            </DetailRow>
            <DetailRow label="Số chứng chỉ">
              {d?.cert_no ? <b className="font-mono">{d.cert_no}</b> : 'Chưa cấp'}
            </DetailRow>
          </div>
          <p className="text-xs text-muted-foreground">
            Số chứng chỉ cấp KHI IN lần đầu — in lại dùng lại số cũ, không sinh số mới. Biểu mẫu
            pháp lý (phôi) chưa có — chỉ là dữ liệu preview/in nội bộ.
          </p>
          {d?.cert_no || d?.issued ? (
            <div className="flex gap-2">
              <Can permission="exam:manage">
                <Button onClick={() => onPrint(true)} disabled={print.isPending}>
                  <Printer size={15} />
                  In lại số {d?.cert_no}
                </Button>
              </Can>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <Field label="Số chứng chỉ (cấp lần đầu)" required className="flex-1">
                <Input
                  value={certNo}
                  onChange={(e) => setCertNo(e.target.value)}
                  placeholder="Nhập số chứng chỉ"
                />
              </Field>
              <Can permission="exam:manage">
                <Button
                  onClick={() => onPrint(false)}
                  disabled={print.isPending || !certNo.trim() || !d?.graduated}
                >
                  <Printer size={15} />
                  Cấp số & in
                </Button>
              </Can>
            </div>
          )}
          {!d?.graduated && (
            <p className="text-sm text-amber-700">
              Học viên chưa đạt tốt nghiệp — không thể cấp số chứng chỉ.
            </p>
          )}
        </div>
      )}
    </FormDialog>
  );
}

export function CertificatesPage() {
  const { courseId, picker } = useCoursePicker();
  const [issued, setIssued] = useState<string>('');
  const q = useListCertificates(
    courseId,
    issued === '' ? {} : { issued: issued === 'yes' },
    { query: { enabled: !!courseId } },
  );
  const [viewing, setViewing] = useState<CertificateView | null>(null);

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Chứng chỉ & thẻ học viên</h1>
          <p>
            Cấp số chứng chỉ khi in (số do người dùng nhập, duy nhất toàn hệ thống); in lại dùng
            số cũ. Giấy xác nhận hoàn thành khoá / thẻ học viên đi đường trường dùng chung dữ
            liệu preview.
          </p>
        </div>
      </header>
      <div className={panel}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-72">{picker}</div>
          <Field label="Trạng thái cấp">
            <Select value={issued} onChange={(e) => setIssued(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="yes">Đã cấp số</option>
              <option value="no">Chưa cấp</option>
            </Select>
          </Field>
        </div>
      </div>
      {courseId &&
        (q.isPending ? (
          <Loading label="Đang tải danh sách chứng chỉ..." />
        ) : q.isError ? (
          <div role="alert" className={panel}>
            <p>Không tải được danh sách.</p>
            <Button className="mt-2" onClick={() => q.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {['Học viên', 'Số chứng chỉ', 'Đã TN', 'BC2 gửi', 'Bước', ''].map((c) => (
                    <th key={c} className="whitespace-nowrap p-3">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(q.data?.data ?? []).map((c) => (
                  <tr key={c.enrollment_id} className="border-t">
                    <td className="p-3">
                      <p className="font-medium">{c.student_code}</p>
                      <p className="text-xs text-muted-foreground">{c.full_name}</p>
                    </td>
                    <td className="p-3 font-mono">{c.cert_no || '—'}</td>
                    <td className="p-3">
                      <StatusBadge
                        label={c.graduated ? 'Đã TN' : 'Chưa'}
                        tone={c.graduated ? 'good' : 'muted'}
                      />
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        label={c.report2_sent ? 'Đã gửi' : 'Chưa'}
                        tone={c.report2_sent ? 'warn' : 'muted'}
                      />
                    </td>
                    <td className="p-3 text-xs">
                      {c.workflow_step} · {STEP_LABELS[c.workflow_step ?? 0] ?? ''}
                    </td>
                    <td className="p-3 text-right">
                      <Button variant="outline" onClick={() => setViewing(c)}>
                        <Eye size={14} />
                        Xem / in
                      </Button>
                    </td>
                  </tr>
                ))}
                {!q.data?.data?.length && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      Không có học viên phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ))}
      {!courseId && <EmptyState title="Chọn khoá để xem chứng chỉ" />}
      <CertPrintDialog cert={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
