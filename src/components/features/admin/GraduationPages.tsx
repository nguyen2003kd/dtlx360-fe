import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Eye, FileSpreadsheet, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Can } from '@/auth/PermissionGuard';
import { hasPermission } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { StatusBadge, DetailRow } from './common';
import { WORKFLOW_STEP_LABELS } from '@/lib/workflow-steps';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useCourseGraduationEligibility } from '@/api/endpoints/graduation/graduation';
import {
  certPreview,
  printCertificate,
  usePreviewReport2,
  useSubmitReport2,
  useListCertificates,
  useCertPreview,
  usePrintCertificate,
} from '@/api/endpoints/report2/report2';
import {
  downloadEnrollmentDocument,
  downloadEnrollmentDossier,
  useGetEnrollmentDossierStatus,
  useListEnrollments,
  useUpdateEnrollmentGplx,
} from '@/api/endpoints/enrollments/enrollments';
import { downloadCourseDossiersZip } from '@/api/v4-extensions';
import type { GplxIssuanceInfo } from '@/api/models';
import { fmtDate } from './format';
import {
  downloadStudentCardPng,
  printPages,
  printTableHtml,
  escapeHtml as escapeHtmlShared,
  studentCardPageHtml,
} from '@/lib/print';
import { CopyTableButton } from '@/components/shared/CopyTableButton';
import type { CertificateView, CertPrintView } from '@/api/models';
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
const STEP_LABELS: Record<number, string> = Object.fromEntries(
  WORKFLOW_STEP_LABELS.map((l, i) => [i + 1, l]),
);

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
            Đánh giá 5 chỉ số đào tạo (lý thuyết, cabin, km DAT, DAT ban đêm, đường trường số tự
            động) theo định mức của khoá cùng hồ sơ giấy tờ và sức khỏe học viên.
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
            Chọn kỳ xét tốt nghiệp để nhập điểm từng môn kiểm tra, tổng hợp kết quả và chốt kỳ.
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
        <ExamSessionsPage type="GRADUATION" onPick={setSession} hideHeader />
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
  // ORM-085/§14: lập BC2 theo HV được chọn — tick từng HV hoặc cả khoá.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    setSelected(new Set());
  }, [courseId]);
  const d = q.data?.data;
  const eligibleIds = (d?.entries ?? [])
    .filter((e) => e.eligible && e.enrollment_id)
    .map((e) => e.enrollment_id as string);
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  const selectedCount = [...selected].filter((id) =>
    eligibleIds.includes(id),
  ).length;
  const permissions = useAuthStore((s) => s.permissions);
  const user = useAuthStore((s) => s.user);
  // [BUG-06] "Ghi nhận đã lập BC2" = việc nhân sự trung tâm — route
  // chấp enrollment:write hoặc report:approve, BE chặn tài khoản
  // scoped (SubmitReport2). Nút ẩn với INVESTOR/GV/HV/OWNER.
  const SCOPED = new Set(['INVESTOR', 'TEACHER', 'STUDENT', 'OWNER']);
  const canMarkReport2 =
    (hasPermission(permissions, 'enrollment:write') ||
      hasPermission(permissions, 'report:approve')) &&
    !SCOPED.has(user?.role ?? '');

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Báo cáo 2 — danh sách tốt nghiệp</h1>
          <p>
            Rà soát điều kiện sức khỏe, định danh và hồ sơ học viên trước khi lập danh sách đề nghị
            sát hạch. Bản xuất dùng cho đối chiếu nội bộ.
          </p>
        </div>
      </header>
      <div className={panel}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-72">{picker}</div>
          {d && canMarkReport2 && eligibleIds.length > 0 && (
            <Button
              variant="outline"
              onClick={() =>
                setSelected(
                  selectedCount === eligibleIds.length
                    ? new Set()
                    : new Set(eligibleIds),
                )
              }
            >
              {selectedCount === eligibleIds.length
                ? 'Bỏ chọn tất cả'
                : 'Chọn cả khoá'}
            </Button>
          )}
          {d && canMarkReport2 && (
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(true)}
              disabled={submit.isPending || selectedCount === 0}
            >
              <FileSpreadsheet size={15} />
              {`Ghi nhận đã lập BC2 (${selectedCount})`}
            </Button>
          )}
          {d && (
            <>
              {/* HDSD §15.2/§20.2 — In + Sao chép BC2; bản in nội bộ,
              không phải biểu mẫu pháp lý của Sở. */}
              <CopyTableButton
                label="Sao chép bảng BC2"
                scope="filtered"
                headers={[
                  'Học viên',
                  'Số CC',
                  'Đã TN',
                  'Sức khoẻ',
                  'eKYC',
                  'Hồ sơ thiếu',
                  'Đã gửi',
                  'ĐK đưa BC2',
                ]}
                rows={() =>
                  (d.entries ?? []).map((e) => [
                    `${e.student_code ?? ''} ${e.full_name ?? ''}`.trim(),
                    e.cert_no ?? '',
                    e.graduated ? 'Đã TN' : 'Chưa',
                    e.health_expired ? 'Hết hạn' : 'Còn hạn',
                    e.ekyc_missing ? 'Thiếu' : 'Đủ',
                    (e.missing ?? []).join(', '),
                    e.sent ? 'Đã gửi' : 'Chưa gửi',
                    e.eligible ? 'Đưa vào' : 'Không',
                  ])
                }
              />
              <Button
                variant="outline"
                onClick={() =>
                  void printPages(
                    printTableHtml({
                      title: 'Báo cáo 2 — danh sách tốt nghiệp',
                      subtitle: `Khoá ${courseId.slice(0, 8)} · ${d.total ?? 0} học viên · ${d.sent_count ?? 0} đã gửi`,
                      headers: [
                        'Học viên',
                        'Số CC',
                        'Đã TN',
                        'Sức khoẻ',
                        'eKYC',
                        'Hồ sơ thiếu',
                        'Đã gửi',
                      ],
                      rows: (d.entries ?? []).map((e) => [
                        `${e.student_code ?? ''} ${e.full_name ?? ''}`.trim(),
                        e.cert_no ?? '',
                        e.graduated ? 'Đã TN' : 'Chưa',
                        e.health_expired ? 'Hết hạn' : 'Còn hạn',
                        e.ekyc_missing ? 'Thiếu' : 'Đủ',
                        (e.missing ?? []).join(', '),
                        e.sent ? 'Đã gửi' : 'Chưa gửi',
                      ]),
                      draftNote: 'Bản in nội bộ — không phải biểu mẫu pháp lý của Sở.',
                    }),
                  )
                }
              >
                <Printer size={15} />
                In
              </Button>
            </>
          )}
        </div>
        {d && (
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge label={`${d.total ?? 0} học viên`} tone="muted" />
            <StatusBadge label={`${d.eligible_count ?? 0} đưa vào BC2`} tone="good" />
            <StatusBadge label={`${selectedCount} đã chọn`} tone="muted" />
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
                    ...(canMarkReport2 ? ['Chọn'] : []),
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
                    {canMarkReport2 && (
                      <td className="p-3">
                        {e.eligible && e.enrollment_id ? (
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${e.student_code}`}
                            checked={selected.has(e.enrollment_id)}
                            onChange={(ev) =>
                              toggle(e.enrollment_id as string, ev.target.checked)
                            }
                          />
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td className="p-3">
                      <p className="font-medium">{e.student_code}</p>
                      <p className="text-xs text-muted-foreground">{e.full_name}</p>
                    </td>
                    <td className="p-3 font-mono text-xs">{e.cert_no || '—'}</td>
                    <td className="p-3">
                      <StatusBadge
                        label={e.graduated ? 'Đã TN' : 'Chưa'}
                        tone={e.graduated ? 'good' : 'muted'}
                      />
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
                      {(e.missing ?? []).length
                        ? (e.missing ?? [])
                            .map(
                              (k) =>
                                ({
                                  health_check_date: 'Ngày khám sức khỏe',
                                  instructor_id: 'Giáo viên phụ trách',
                                  cccd_number: 'Số CCCD',
                                  documents: 'Giấy tờ hồ sơ',
                                })[k] ?? k,
                            )
                            .join(', ')
                        : '—'}
                    </td>
                    <td className="p-3">
                      <StatusBadge
                        label={e.sent ? 'Đã gửi' : 'Chưa gửi'}
                        tone={e.sent ? 'warn' : 'muted'}
                      />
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
                    <td colSpan={9} className="p-6 text-center text-muted-foreground">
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
        confirmLabel="Ghi nhận đã lập BC2"
        tone="success"
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Ghi nhận đã lập Báo cáo 2?"
        description={`Đánh dấu ${selectedCount} học viên đã chọn là đã lập BC2 (sent). Không tự gửi Sở — việc nộp hồ sơ theo quy trình riêng.`}
        pending={submit.isPending}
        onConfirm={async () => {
          try {
            await submit.mutateAsync({
              id: courseId,
              data: {
                enrollment_ids: [...selected].filter((id) =>
                  eligibleIds.includes(id),
                ),
              },
            });
            toast.success('Đã ghi nhận Báo cáo 2');
            setConfirmOpen(false);
            setSelected(new Set());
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

function CertPrintDialog({ cert, onClose }: { cert: CertificateView | null; onClose: () => void }) {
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

// ===================== §15: in hàng loạt / thẻ / hồ sơ học =====================

// printPages/escapeHtml — shared lib (src/lib/print.ts); mỗi
// `.print-page` = 1 học viên — "mỗi trang một học viên" (§15.3).
const escapeHtml = (v: string | undefined | null) => escapeHtmlShared(v ?? '');

function certPageHtml(d: CertPrintView): string {
  return `<div class="print-page">
  <h2 style="margin:0 0 4px">CHỨNG CHỈ HOÀN THÀNH KHOÁ ĐÀO TẠO</h2>
  <p style="margin:0 0 16px;color:#666">Bản in nội bộ — chưa phải phôi chứng chỉ chính thức</p>
  <table style="font-size:14px;line-height:1.8">
    <tr><td style="padding-right:24px;color:#666">Học viên</td><td><b>${escapeHtml(d.student_code)} — ${escapeHtml(d.full_name)}</b></td></tr>
    <tr><td style="padding-right:24px;color:#666">CCCD</td><td>${escapeHtml(d.cccd_number ?? '—')}</td></tr>
    <tr><td style="padding-right:24px;color:#666">Hạng đào tạo</td><td>${escapeHtml(d.license_class ?? '—')}</td></tr>
    <tr><td style="padding-right:24px;color:#666">Số chứng chỉ</td><td><b>${escapeHtml(d.cert_no ?? 'Chưa cấp')}</b></td></tr>
  </table>
</div>`;
}



// BatchCertDialog — "Đánh dấu học viên → In chứng chỉ đã chọn"
// (§15.3). Mỗi HV một tx riêng qua printCertificate: đã cấp → in
// lại số cũ; chưa cấp → nhập số từng HV (không tự sinh quy tắc số).
function BatchCertDialog({
  certs,
  onClose,
}: {
  certs: CertificateView[];
  onClose: () => void;
}) {
  const ids = certs.map((c) => c.enrollment_id ?? '').filter(Boolean);
  const previews = useQuery({
    queryKey: ['cert-previews', ...ids],
    queryFn: () => Promise.all(ids.map((id) => certPreview(id))),
    enabled: ids.length > 0,
  });
  const [certNos, setCertNos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const rows = previews.data?.map((r) => r.data) ?? [];
  const allReady =
    rows.length > 0 &&
    rows.every(
      (d) =>
        d?.graduated &&
        (d.cert_no || (certNos[d.enrollment_id ?? ''] ?? '').trim()),
    );

  const run = async () => {
    setBusy(true);
    const errs: Record<string, string> = {};
    const printed: CertPrintView[] = [];
    for (const d of rows) {
      if (!d?.enrollment_id) continue;
      try {
        const resp = await printCertificate(d.enrollment_id, {
          cert_no: d.cert_no ? undefined : certNos[d.enrollment_id],
        });
        if (resp.data) printed.push(resp.data);
      } catch (err) {
        errs[d.enrollment_id] = getErrorMessage(err);
      }
    }
    setErrors(errs);
    setBusy(false);
    void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
    if (printed.length) {
      await printPages(printed.map(certPageHtml).join('\n'));
    }
    if (!Object.keys(errs).length) {
      toast.success(`Đã in ${printed.length} chứng chỉ`);
      onClose();
    } else {
      toast.error(`${Object.keys(errs).length} học viên lỗi — xem chi tiết`);
    }
  };

  return (
    <FormDialog
      open={certs.length > 0}
      onOpenChange={(o) => !o && onClose()}
      title={`In chứng chỉ đã chọn (${certs.length} học viên)`}
      className="max-w-3xl"
    >
      {previews.isPending ? (
        <Loading label="Đang tải dữ liệu in..." />
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Số chứng chỉ cấp khi in lần đầu — nhập số cho từng học viên chưa cấp; in lại dùng số
            cũ. Mỗi học viên một trang.
          </p>
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {['Học viên', 'Hạng', 'Số chứng chỉ', ''].map((c) => (
                  <th key={c} className="whitespace-nowrap p-2">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d?.enrollment_id} className="border-t">
                  <td className="p-2">
                    {d?.student_code} · {d?.full_name}
                  </td>
                  <td className="p-2 text-xs">{d?.license_class || '—'}</td>
                  <td className="p-2">
                    {d?.cert_no ? (
                      <span className="font-mono text-xs">{d.cert_no}</span>
                    ) : (
                      <Input
                        value={certNos[d?.enrollment_id ?? ''] ?? ''}
                        onChange={(e) =>
                          setCertNos((prev) => ({
                            ...prev,
                            [d?.enrollment_id ?? '']: e.target.value,
                          }))
                        }
                        placeholder="Nhập số cấp lần đầu"
                      />
                    )}
                  </td>
                  <td className="p-2 text-xs text-destructive">
                    {errors[d?.enrollment_id ?? ''] ?? ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Đóng
            </Button>
            <Button onClick={run} disabled={busy || !allReady}>
              <Printer size={15} />
              {busy ? 'Đang in...' : 'In chứng chỉ đã chọn'}
            </Button>
          </div>
        </div>
      )}
    </FormDialog>
  );
}

// CardPrintDialog — tab 2: thẻ học viên đi đường trường (preview
// nội bộ — chưa có phôi chính thức; không cấp số, không audit
// phát hành).
function CardPrintDialog({
  certs,
  onClose,
}: {
  certs: CertificateView[];
  onClose: () => void;
}) {
  const ids = certs.map((c) => c.enrollment_id ?? '').filter(Boolean);
  const previews = useQuery({
    queryKey: ['card-previews', ...ids],
    queryFn: () =>
      Promise.all(
        ids.map(async (id) => {
          const pv = await certPreview(id);
          let photo: string | undefined;
          try {
            const u = await downloadEnrollmentDocument(id, 'portrait');
            photo = u.data?.url;
          } catch {
            photo = undefined;
          }
          return { view: pv.data, photo };
        }),
      ),
    enabled: ids.length > 0,
  });
  const [busy, setBusy] = useState(false);
  const rows = previews.data ?? [];

  const run = async () => {
    setBusy(true);
    await printPages(
      rows
        .filter((r) => r.view)
        .map((r) => studentCardPageHtml(r.view as CertPrintView, r.photo))
        .join('\n'),
    );
    setBusy(false);
    onClose();
  };

  return (
    <FormDialog
      open={certs.length > 0}
      onOpenChange={(o) => !o && onClose()}
      title={`Thẻ học viên đi đường trường (${certs.length})`}
      className="max-w-3xl"
    >
      {previews.isPending ? (
        <Loading label="Đang tải dữ liệu thẻ..." />
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Bản xem trước nội bộ — chưa phải mẫu thẻ chính thức. Ảnh chân dung lấy từ giấy tờ
            "portrait" đã upload.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.view?.enrollment_id} className="flex gap-3 rounded border p-3">
                {r.photo ? (
                  <img src={r.photo} alt="" className="h-24 w-[72px] rounded object-cover" />
                ) : (
                  <div className="flex h-24 w-[72px] items-center justify-center rounded border border-dashed text-[10px] text-muted-foreground">
                    Chưa có ảnh
                  </div>
                )}
                <div className="flex-1 text-sm">
                  <p className="font-medium">{r.view?.full_name}</p>
                  <p className="text-xs text-muted-foreground">{r.view?.student_code}</p>
                  <p className="text-xs">Hạng: {r.view?.license_class || '—'}</p>
                  <p className="text-xs">CCCD: {r.view?.cccd_number || '—'}</p>
                  {r.view && (
                    <Button
                      variant="outline"
                      className="mt-2 h-7 px-2 text-xs"
                      onClick={() =>
                        void downloadStudentCardPng(r.view as CertPrintView, r.photo).catch((err) =>
                          toast.error(getErrorMessage(err)),
                        )
                      }
                    >
                      <Download size={12} />
                      Tải ảnh PNG
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Đóng
            </Button>
            <Button onClick={run} disabled={busy || !rows.length}>
              <Printer size={15} />
              {busy ? 'Đang in...' : 'In thẻ đã chọn'}
            </Button>
          </div>
        </div>
      )}
    </FormDialog>
  );
}

// DossierDialog — tab 3: danh sách giấy tờ + tải từng file + tải
// bộ hồ sơ (zip — BE scope-check + audit DOSSIER_DOWNLOAD).
function DossierDialog({
  cert,
  onClose,
}: {
  cert: CertificateView | null;
  onClose: () => void;
}) {
  const eid = cert?.enrollment_id ?? '';
  const q = useGetEnrollmentDossierStatus(eid, { query: { enabled: !!eid } });
  const [busyKey, setBusyKey] = useState('');

  const downloadOne = async (docType: string) => {
    if (!eid) return;
    setBusyKey(docType);
    try {
      const r = await downloadEnrollmentDocument(eid, docType);
      if (r.data?.url) window.open(r.data.url, '_blank', 'noopener');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const downloadAll = async () => {
    if (!eid) return;
    setBusyKey('all');
    try {
      const blob = await downloadEnrollmentDossier(eid);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ho-so-${cert?.student_code ?? eid}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyKey('');
    }
  };

  const items = q.data?.data?.items ?? [];
  const fileCount = items.filter((i) => i.has_file).length;
  return (
    <FormDialog
      open={!!cert}
      onOpenChange={(o) => !o && onClose()}
      title={`Hồ sơ học — ${cert?.student_code ?? ''} ${cert?.full_name ?? ''}`}
      className="max-w-2xl"
    >
      {q.isPending ? (
        <Loading label="Đang tải hồ sơ..." />
      ) : q.isError ? (
        <p role="alert" className="text-sm text-destructive">{getErrorMessage(q.error)}</p>
      ) : (
        <div className="space-y-3">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                <th>Giấy tờ</th>
                <th>File</th>
                <th>Bản giấy</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.doc_type} className="border-t">
                  <td className="p-2">
                    {i.label}
                    {i.required ? <span className="text-destructive"> *</span> : null}
                  </td>
                  <td className="p-2">
                    <StatusBadge
                      label={i.has_file ? 'Có file' : 'Chưa có'}
                      tone={i.has_file ? 'good' : 'muted'}
                    />
                  </td>
                  <td className="p-2">
                    <StatusBadge
                      label={i.has_paper ? 'Có giấy' : '—'}
                      tone={i.has_paper ? 'good' : 'muted'}
                    />
                  </td>
                  <td className="p-2 text-right">
                    {i.has_file && i.doc_type && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => downloadOne(i.doc_type as string)}
                        disabled={busyKey === i.doc_type}
                      >
                        <Download size={14} />
                        Tải
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {fileCount} file · quyền tải kiểm tra theo phạm vi từng hồ sơ.
            </p>
            <Button
              variant="outline"
              onClick={downloadAll}
              disabled={busyKey === 'all' || fileCount === 0}
            >
              <Download size={14} />
              {busyKey === 'all' ? 'Đang đóng gói...' : 'Tải bộ hồ sơ (.zip)'}
            </Button>
          </div>
        </div>
      )}
    </FormDialog>
  );
}

const GPLX_STATUS_META: Record<
  string,
  { label: string; tone: 'good' | 'warn' | 'muted' }
> = {
  WAITING_ISSUANCE: { label: 'Chờ cấp GPLX', tone: 'warn' },
  ISSUED: { label: 'Đã có số GPLX', tone: 'good' },
  DELIVERED: { label: 'Đã trả bằng & lưu trữ', tone: 'good' },
};

function GplxIssuanceDialog({
  target,
  initial,
  onClose,
  courseId,
}: {
  target: { enrollment_id: string; student_code?: string; full_name?: string } | null;
  initial?: GplxIssuanceInfo;
  onClose: () => void;
  courseId: string;
}) {
  const [status, setStatus] = useState<
    'WAITING_ISSUANCE' | 'ISSUED' | 'DELIVERED'
  >(initial?.status ?? 'ISSUED');
  const [licenseNo, setLicenseNo] = useState(initial?.license_no ?? '');
  const [issuedDate, setIssuedDate] = useState(initial?.issued_date ?? '');
  const [deliveredDate, setDeliveredDate] = useState(initial?.delivered_date ?? '');
  const [receiverName, setReceiverName] = useState(
    initial?.receiver_name ?? target?.full_name ?? '',
  );
  const [archiveCode, setArchiveCode] = useState(initial?.archive_code ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const update = useUpdateEnrollmentGplx();

  if (!target) return null;

  const submit = async () => {
    try {
      await update.mutateAsync({
        id: target.enrollment_id,
        data: {
          status,
          license_no: licenseNo || undefined,
          issued_date: issuedDate || undefined,
          delivered_date: deliveredDate || undefined,
          receiver_name: receiverName || undefined,
          archive_code: archiveCode || undefined,
          note: note || undefined,
        },
      });
      toast.success('Đã cập nhật trạng thái cấp phát GPLX & lưu trữ');
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/enrollments'] });
      void queryClient.invalidateQueries({
        queryKey: [`/api/v1/courses/${courseId}/certificates`],
      });
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      open={!!target}
      onOpenChange={(o) => !o && onClose()}
      title={`Cấp phát GPLX & lưu trữ — ${target.student_code ?? ''} ${target.full_name ?? ''}`}
      description="Theo dõi giai đoạn sau khi học viên Đạt sát hạch: nhận số GPLX từ Sở, bàn giao bằng cho học viên/NĐT và đóng gói lưu trữ hồ sơ gốc."
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Trạng thái" required>
          <Select
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as 'WAITING_ISSUANCE' | 'ISSUED' | 'DELIVERED')
            }
          >
            <option value="WAITING_ISSUANCE">Chờ cấp GPLX</option>
            <option value="ISSUED">Đã có số GPLX (chờ trả bằng)</option>
            <option value="DELIVERED">Đã trả bằng & lưu trữ hồ sơ</option>
          </Select>
        </Field>
        <Field
          label="Số GPLX"
          required={status !== 'WAITING_ISSUANCE'}
          hint="Bắt buộc khi Đã cấp / Đã trả bằng"
        >
          <Input
            value={licenseNo}
            maxLength={50}
            onChange={(e) => setLicenseNo(e.target.value)}
            placeholder="VD: 790249182736"
          />
        </Field>
        <Field label="Ngày cấp GPLX">
          <Input
            type="date"
            value={issuedDate}
            onChange={(e) => setIssuedDate(e.target.value)}
          />
        </Field>
        <Field label="Ngày bàn giao bằng">
          <Input
            type="date"
            value={deliveredDate}
            onChange={(e) => setDeliveredDate(e.target.value)}
          />
        </Field>
        <Field label="Người nhận bằng">
          <Input
            value={receiverName}
            maxLength={150}
            onChange={(e) => setReceiverName(e.target.value)}
            placeholder="Học viên hoặc đại diện NĐT"
          />
        </Field>
        <Field label="Mã hộp / tủ lưu trữ hồ sơ">
          <Input
            value={archiveCode}
            maxLength={80}
            onChange={(e) => setArchiveCode(e.target.value)}
            placeholder="VD: TU-B2-2026-H04"
          />
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Ghi chú bàn giao">
          <Input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú biên bản trả bằng / đối chiếu CCCD..."
          />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Đóng
        </Button>
        <Button onClick={() => void submit()} disabled={update.isPending}>
          {update.isPending ? 'Đang lưu...' : 'Lưu cập nhật'}
        </Button>
      </div>
    </FormDialog>
  );
}

export function CertificatesPage() {
  const { courseId, picker, courses } = useCoursePicker();
  const [tab, setTab] = useState<'certs' | 'cards' | 'dossier' | 'gplx'>('certs');
  const [issued, setIssued] = useState<string>('');
  const q = useListCertificates(
    courseId,
    tab === 'certs' && issued !== '' ? { issued: issued === 'yes' } : {},
    { query: { enabled: !!courseId } },
  );
  const enrollmentsQ = useListEnrollments(
    { course_id: courseId, per_page: 200 },
    { query: { enabled: !!courseId && tab === 'gplx' } },
  );
  const [viewing, setViewing] = useState<CertificateView | null>(null);
  const [batch, setBatch] = useState<CertificateView[]>([]);
  const [cardBatch, setCardBatch] = useState<CertificateView[]>([]);
  const [dossierFor, setDossierFor] = useState<CertificateView | null>(null);
  const [gplxTarget, setGplxTarget] = useState<{
    enrollment_id: string;
    student_code?: string;
    full_name?: string;
    info?: GplxIssuanceInfo;
  } | null>(null);
  const [zippingCourse, setZippingCourse] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const permissions = useAuthStore((s) => s.permissions);
  const user = useAuthStore((s) => s.user);
  const canWriteGplx =
    hasPermission(permissions, 'enrollment:write') &&
    !['INVESTOR', 'TEACHER', 'STUDENT', 'OWNER'].includes(user?.role ?? '');

  useEffect(() => {
    setSelected(new Set());
  }, [courseId, tab]);

  const rows = q.data?.data ?? [];
  const gplxMap = useMemo(() => {
    const m = new Map<string, GplxIssuanceInfo>();
    for (const e of enrollmentsQ.data?.data ?? []) {
      const raw = (e.progress as Record<string, unknown> | undefined)?.gplx_issuance;
      if (e.id && raw && typeof raw === 'object') {
        m.set(e.id, raw as GplxIssuanceInfo);
      }
    }
    return m;
  }, [enrollmentsQ.data]);
  const passedRows = useMemo(
    () => rows.filter((c) => c.workflow_step === 9),
    [rows],
  );
  const selectedCourseCode =
    (courses.data?.data ?? []).find((c) => c.id === courseId)?.code ?? '';

  const onDownloadCourseZip = async () => {
    if (!courseId) return;
    setZippingCourse(true);
    try {
      await downloadCourseDossiersZip(courseId, selectedCourseCode || undefined);
      toast.success('Đã tải gói hồ sơ ZIP toàn khóa');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setZippingCourse(false);
    }
  };
  const selectable = (c: CertificateView) =>
    tab === 'certs' ? !!c.graduated : tab === 'cards';
  const selectedCerts = rows.filter(
    (c) => c.enrollment_id && selected.has(c.enrollment_id),
  );

  const toggleAll = () => {
    const ids = rows
      .filter(selectable)
      .map((c) => c.enrollment_id as string);
    setSelected(
      selected.size === ids.length && ids.length > 0 ? new Set() : new Set(ids),
    );
  };

  return (
    <div className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1>Chứng chỉ & thẻ học viên</h1>
          <p>
            Cấp số chứng chỉ khi in (số do người dùng nhập, duy nhất toàn hệ thống); in lại dùng
            số cũ. Thẻ học viên và chứng chỉ là bản in nội bộ — chưa phải phôi chính thức.
          </p>
        </div>
      </header>
      <div className={panel}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-72">{picker}</div>
          <div className="flex flex-wrap gap-1 border-b">
            {(
              [
                ['certs', 'Chứng chỉ'],
                ['cards', 'Thẻ học viên đi đường trường'],
                ['dossier', 'Tải hồ sơ học'],
                ['gplx', 'Cấp phát GPLX & Lưu trữ'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-3 py-1.5 text-sm ${
                  tab === k ? 'border-b-2 border-primary font-medium' : 'text-muted-foreground'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          {tab === 'dossier' && courseId && (
            <Button
              variant="outline"
              onClick={() => void onDownloadCourseZip()}
              disabled={zippingCourse}
            >
              <Download size={14} />
              {zippingCourse ? 'Đang đóng gói ZIP khóa...' : 'Tải ZIP cả khoá'}
            </Button>
          )}
          {tab === 'certs' && (
            <Field label="Trạng thái cấp" className="w-44">
              <Select value={issued} onChange={(e) => setIssued(e.target.value)}>
                <option value="">Tất cả</option>
                <option value="yes">Đã cấp số</option>
                <option value="no">Chưa cấp</option>
              </Select>
            </Field>
          )}
          {tab !== 'dossier' && tab !== 'gplx' && selected.size > 0 && (
            <>
              <Button variant="outline" onClick={toggleAll}>
                Bỏ chọn ({selected.size})
              </Button>
              <Can permission="exam:manage">
                <Button
                  variant="outline"
                  onClick={() =>
                    tab === 'certs' ? setBatch(selectedCerts) : setCardBatch(selectedCerts)
                  }
                >
                  <Printer size={15} />
                  {tab === 'certs'
                    ? `In chứng chỉ đã chọn (${selected.size})`
                    : `In thẻ đã chọn (${selected.size})`}
                </Button>
              </Can>
            </>
          )}
        </div>
      </div>
      {courseId &&
        (q.isPending ? (
          <Loading label="Đang tải danh sách..." />
        ) : q.isError ? (
          <div role="alert" className={panel}>
            <p>Không tải được danh sách.</p>
            <Button className="mt-2" onClick={() => q.refetch()}>
              Thử lại
            </Button>
          </div>
        ) : tab === 'gplx' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <StatusBadge
                label={`${passedRows.length} HV đạt sát hạch (bước 9)`}
                tone="muted"
              />
              <StatusBadge
                label={`${passedRows.filter((r) => (gplxMap.get(r.enrollment_id ?? '')?.status ?? 'WAITING_ISSUANCE') === 'WAITING_ISSUANCE').length} chờ cấp GPLX`}
                tone="warn"
              />
              <StatusBadge
                label={`${passedRows.filter((r) => gplxMap.get(r.enrollment_id ?? '')?.status === 'ISSUED').length} đã có số GPLX`}
                tone="good"
              />
              <StatusBadge
                label={`${passedRows.filter((r) => gplxMap.get(r.enrollment_id ?? '')?.status === 'DELIVERED').length} đã trả bằng & lưu trữ`}
                tone="good"
              />
            </div>
            <div className="overflow-x-auto rounded-lg border bg-card">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted">
                  <tr>
                    {[
                      'Học viên',
                      'Trạng thái GPLX',
                      'Số GPLX / Ngày cấp',
                      'Ngày trả / Người nhận',
                      'Mã lưu trữ',
                      '',
                    ].map((h) => (
                      <th key={h} className="whitespace-nowrap p-3">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {passedRows.map((c) => {
                    const info = gplxMap.get(c.enrollment_id ?? '');
                    const st = info?.status ?? 'WAITING_ISSUANCE';
                    const meta = GPLX_STATUS_META[st] ?? GPLX_STATUS_META.WAITING_ISSUANCE;
                    return (
                      <tr key={c.enrollment_id} className="border-t">
                        <td className="p-3">
                          <p className="font-medium">{c.student_code}</p>
                          <p className="text-xs text-muted-foreground">{c.full_name}</p>
                        </td>
                        <td className="p-3">
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </td>
                        <td className="p-3 text-xs">
                          <p className="font-mono font-medium">{info?.license_no || '—'}</p>
                          <p className="text-muted-foreground">
                            {info?.issued_date ? `Cấp: ${fmtDate(info.issued_date)}` : ''}
                          </p>
                        </td>
                        <td className="p-3 text-xs">
                          <p>{info?.delivered_date ? fmtDate(info.delivered_date) : '—'}</p>
                          <p className="text-muted-foreground">{info?.receiver_name || ''}</p>
                        </td>
                        <td className="p-3 font-mono text-xs">{info?.archive_code || '—'}</td>
                        <td className="p-3 text-right">
                          {canWriteGplx && c.enrollment_id && (
                            <Button
                              variant="outline"
                              onClick={() =>
                                setGplxTarget({
                                  enrollment_id: c.enrollment_id as string,
                                  student_code: c.student_code,
                                  full_name: c.full_name,
                                  info,
                                })
                              }
                            >
                              Cập nhật GPLX
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {!passedRows.length && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-muted-foreground">
                        Chưa có học viên đạt sát hạch (bước 9) trong khóa này.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {[
                    ...(tab !== 'dossier' ? ['Chọn'] : []),
                    'Học viên',
                    'Số chứng chỉ',
                    'Đã TN',
                    'BC2 gửi',
                    'Bước',
                    '',
                  ].map((c) => (
                    <th key={c} className="whitespace-nowrap p-3">
                      {c === 'Chọn' ? (
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả"
                          onChange={toggleAll}
                          checked={selected.size > 0}
                        />
                      ) : (
                        c
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.enrollment_id} className="border-t">
                    {tab !== 'dossier' && (
                      <td className="p-3">
                        {selectable(c) && c.enrollment_id ? (
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${c.student_code}`}
                            checked={selected.has(c.enrollment_id)}
                            onChange={(e) =>
                              setSelected((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) {
                                  next.add(c.enrollment_id as string);
                                } else {
                                  next.delete(c.enrollment_id as string);
                                }
                                return next;
                              })
                            }
                          />
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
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
                      {tab === 'dossier' ? (
                        <Button variant="outline" onClick={() => setDossierFor(c)}>
                          <Download size={14} />
                          Hồ sơ
                        </Button>
                      ) : (
                        <Button variant="outline" onClick={() => setViewing(c)}>
                          <Eye size={14} />
                          Xem / in
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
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
      <BatchCertDialog certs={batch} onClose={() => setBatch([])} />
      <CardPrintDialog certs={cardBatch} onClose={() => setCardBatch([])} />
      <DossierDialog cert={dossierFor} onClose={() => setDossierFor(null)} />
      {gplxTarget && (
        <GplxIssuanceDialog
          target={gplxTarget}
          initial={gplxTarget.info}
          courseId={courseId}
          onClose={() => setGplxTarget(null)}
        />
      )}
    </div>
  );
}