import { PORTAL_VEHICLE_STATUS_LABELS, PORTAL_INSTRUCTOR_STATUS_LABELS } from '../portal-labels';
import { EXAM_RESULT_LABELS } from '../student/exam-labels';
import { useMemo, useState } from 'react';
import { Tabs } from '@/components/ui/premium-controls';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';
import { useAuthStore } from '@/stores/auth';
import { useGetInvestorOverview, useListInvestorInstructors, useListInvestorVehicles } from '@/api/endpoints/investors/investors';
import { useDashboardMe } from '@/api/endpoints/dashboard/dashboard';
import { useListExamSessions, useListExamCandidates } from '@/api/endpoints/examination/examination';
import { useListQuotaAllocations } from '@/api/endpoints/quota/quota';
import type { ExamCandidateView, InvestorDashboard } from '@/api/models';
import { fmtDate, fmtMoney } from '@/components/features/admin/format';
import { PortalCard } from '@/components/features/admin/PortalPresentation';
import { ScopedStudents, ScopedSubmissions } from '@/components/features/admin/PortalScopedLists';
import { Tile, Section, SimpleTable } from '@/components/features/admin/portals/portal-components';
import { daysUntil, fmtExamParts } from '@/components/features/admin/portals/portal-format';

function QuotaRemainderCell({ courseId }: { courseId?: string }) {
  const allocs = useListQuotaAllocations(courseId ?? '', {
    query: { enabled: !!courseId },
  });
  if (!courseId) return <>—</>;
  if (allocs.isPending) return <span className="text-muted-foreground">…</span>;
  if (allocs.isError) return <>—</>;
  const sum = (allocs.data?.data ?? []).reduce((a, r) => a + (r.next_remainder ?? 0), 0);
  return <>{sum}</>;
}

interface VehicleAlert {
  plate?: string;
  kind: string;
  detail: string;
}

/** Cảnh báo xe của nhóm — hết hạn / sắp hết hạn (≤30 ngày) giấy phép tập lái,
 * đăng kiểm, bảo hiểm hoặc hợp đồng thuê. Tính từ danh sách xe đã scope. */
function vehicleAlerts(
  vehicles: {
    plate_number?: string;
    permit_expires_at?: string | null;
    inspection_expires_at?: string | null;
    insurance_expires_at?: string | null;
    rental_expires_at?: string | null;
  }[],
): VehicleAlert[] {
  const out: VehicleAlert[] = [];
  for (const v of vehicles) {
    for (const [kind, iso] of [
      ['Giấy phép tập lái', v.permit_expires_at],
      ['Đăng kiểm', v.inspection_expires_at],
      ['Bảo hiểm', v.insurance_expires_at],
      ['Hợp đồng thuê', v.rental_expires_at],
    ] as const) {
      const d = daysUntil(iso);
      if (d === null) continue;
      if (d < 0)
        out.push({ plate: v.plate_number, kind, detail: `đã hết hạn (${fmtDate(iso)})` });
      else if (d <= 30)
        out.push({ plate: v.plate_number, kind, detail: `còn ${d} ngày (${fmtDate(iso)})` });
    }
  }
  return out;
}

/** HV của nhóm ở kỳ sát hạch gần nhất (HDSD §19.2) — sessions/
 * candidates đã scope-filter theo investor_id ở BE. */

function MyGroupLatestExam() {
  const sessions = useListExamSessions({
    session_type: 'OFFICIAL_EXAM',
    per_page: 50,
    sort: 'exam_date',
    order: 'desc',
  });
  // Kỳ gần nhất = kỳ có ngày thi muộn nhất đã/đang diễn ra; nếu chỉ
  // có kỳ sắp tới thì lấy kỳ sớm nhất trong tương lai.
  const session = useMemo(() => {
    const list = sessions.data?.data ?? [];
    if (!list.length) return undefined;
    const today = new Date().toISOString().slice(0, 10);
    const past = list.filter((s) => (s.exam_date ?? '') <= today);
    return past[0] ?? list[list.length - 1];
  }, [sessions.data]);
  const candidates = useListExamCandidates(session?.id ?? '', {
    query: { enabled: !!session?.id },
  });

  if (sessions.isPending) return <Loading />;
  if (sessions.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {getErrorMessage(sessions.error)}
      </p>
    );
  if (!session) return <EmptyState title="Chưa có kỳ sát hạch" />;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        Kỳ gần nhất: <b>{session.code ?? session.name ?? ''}</b> —{' '}
        {fmtDate(session.exam_date)}
        {session.location ? ` · ${session.location}` : ''}
      </p>
      <SimpleTable
        rowKey={(c: ExamCandidateView) => c.id ?? ''}
        rows={(candidates.data?.data ?? []) as ExamCandidateView[]}
        cols={
          [
            { h: 'SBD', c: (c: ExamCandidateView) => c.sbd ?? '—' },
            { h: 'Học viên', c: (c: ExamCandidateView) => `${c.student_code ?? ''} ${c.full_name ?? ''}` },
            { h: 'Phần thi', c: (c: ExamCandidateView) => fmtExamParts(c.exam_parts) || '—' },
            {
              h: 'Kết quả',
              c: (c: ExamCandidateView) =>
                c.result_status
                  ? (EXAM_RESULT_LABELS[c.result_status] ?? c.result_status)
                  : 'Chờ kết quả',
            },
            {
              h: 'Lệ phí',
              c: (c: ExamCandidateView) =>
                `${fmtMoney(c.fee_paid)}/${fmtMoney(c.fee_amount)}`,
            },
          ] as never
        }
      />
    </div>
  );
}

export function MyGroupPage() {
  const user = useAuthStore((s) => s.user);
  const invId = user?.linked_entity_id ?? '';
  const overview = useGetInvestorOverview(invId, { query: { enabled: !!invId } });
  const vehicles = useListInvestorVehicles(invId, undefined, { query: { enabled: !!invId } });
  const instructors = useListInvestorInstructors(invId, undefined, { query: { enabled: !!invId } });
  const me = useDashboardMe();
  const dash = me.data?.data as InvestorDashboard | undefined;
  const o = overview.data?.data;
  const alerts = useMemo(() => vehicleAlerts(vehicles.data?.data ?? []), [vehicles.data]);
  const [tab, setTab] = useState<'overview' | 'submissions' | 'students' | 'resources'>('overview');

  if (!invId) {
    return <EmptyState title="Tài khoản chưa liên kết nhà đầu tư" />;
  }
  return (
    <div className="space-y-5">
      <header className="ops-page-heading">
        <div>
          <h1>Nhóm của tôi</h1>
          <p>
            {o?.code ?? ''} {o?.full_name ?? ''} · chỉ thấy dữ liệu của nhóm mình
          </p>
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          label="Xe"
          value={String(o?.vehicles_total ?? dash?.vehicles?.vehicles_total ?? '—')}
          sub={`Còn hạn giấy phép ${o?.vehicles_permit_valid ?? '—'} · hết hạn ${o?.vehicles_permit_expired ?? '—'}`}
        />
        <Tile
          label="Giáo viên đang dạy"
          value={String(o?.instructors_active ?? '—')}
          sub={`Tổng giáo viên ${o?.instructors_total ?? '—'}`}
        />
        <Tile
          label="Điểm lưu lượng"
          value={String(o?.quota_points ?? '—')}
          sub={`Phần lẻ chuyển khóa ${o?.carryover_quota ?? '—'}`}
        />
        <Tile
          label="Công nợ phiếu nộp"
          value={fmtMoney(dash?.submissions_outstanding)}
        />
      </div>

      <Tabs
        label="Phân hệ nhóm nhà đầu tư"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'overview', label: 'Lưu lượng & Sát hạch' },
          { value: 'submissions', label: `Phiếu nộp hồ sơ${dash?.submissions != null ? ` (${dash.submissions})` : ''}` },
          { value: 'students', label: `Học viên của nhóm${dash?.students != null ? ` (${dash.students})` : ''}` },
          { value: 'resources', label: 'Xe & Giáo viên' },
        ]}
      />

      {tab === 'overview' && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Lưu lượng các khoá">
              <SimpleTable
                rowKey={(r: { course_id?: string }) => r.course_id ?? ''}
                rows={dash?.quota ?? []}
                cols={
                  [
                    { h: 'Khóa', c: (r: { course_code?: string }) => r.course_code },
                    {
                      h: 'Được nộp',
                      c: (r: { allocated_slots?: number }) => r.allocated_slots ?? 0,
                    },
                    { h: 'Đã nộp', c: (r: { submitted_slots?: number }) => r.submitted_slots ?? 0 },
                    {
                      h: 'Còn lại',
                      c: (r: { allocated_slots?: number; submitted_slots?: number }) =>
                        Math.max(0, (r.allocated_slots ?? 0) - (r.submitted_slots ?? 0)),
                    },
                    { h: 'Phần lẻ chuyển khóa sau', c: (r: { course_id?: string }) => <QuotaRemainderCell courseId={r.course_id} /> },
                  ] as never
                }
              />
            </Section>

            <PortalCard title="Cảnh báo">
              <div className="grid grid-cols-2 gap-3">
                <Tile label="Xe sắp hết hạn" value={String(o?.alerts_expiring_vehicles ?? '—')} />
                <Tile
                  label="Chứng chỉ GV sắp hết hạn"
                  value={String(o?.alerts_expiring_certs ?? '—')}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Theo dõi hạn giấy phép tập lái, đăng kiểm, bảo hiểm xe và chứng chỉ giáo viên thuộc nhóm.
              </p>
            </PortalCard>
          </div>
          {alerts.length > 0 && (
            <Section title="Cảnh báo xe">
              <ul className="space-y-2">
                {alerts.map((a, i) => (
                  <li key={i} role="alert" className="rounded border bg-card p-2.5 text-sm">
                    Xe {a.plate} — {a.kind} {a.detail}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Học viên thuộc nhóm ở kỳ sát hạch gần nhất">
            <MyGroupLatestExam />
          </Section>
        </>
      )}

      {tab === 'submissions' && (
        <Section title="Phiếu nộp hồ sơ">
          <p className="text-sm text-muted-foreground">
            Số phiếu {dash?.submissions ?? '—'} · Còn phải thu{' '}
            {fmtMoney(dash?.submissions_outstanding)}
          </p>
          <ScopedSubmissions key={invId} investorId={invId} quota={dash?.quota ?? []} />
        </Section>
      )}

      {tab === 'students' && (
        <Section title="Học viên của nhóm">
          <p className="text-sm text-muted-foreground">
            Học viên {dash?.students ?? '—'} · Ghi danh {dash?.enrollments ?? '—'}
          </p>
          <ScopedStudents key={invId} scope={{ role: 'INVESTOR', entityId: invId }} />
        </Section>
      )}

      {tab === 'resources' && (
        <div className="space-y-5">
          <Section title="Xe thuộc nhóm">
            <SimpleTable
              rowKey={(v: { id?: string }) => v.id ?? ''}
              rows={vehicles.data?.data ?? []}
              cols={
                [
                  { h: 'Biển số', c: (v: { plate_number?: string }) => v.plate_number },
                  { h: 'Hạng', c: (v: { license_class?: string }) => v.license_class },
                  {
                    h: 'Hạn giấy phép',
                    c: (v: { permit_expires_at?: string }) => fmtDate(v.permit_expires_at),
                  },
                  {
                    h: 'Hạn đăng kiểm',
                    c: (v: { inspection_expires_at?: string }) => fmtDate(v.inspection_expires_at),
                  },
                  {
                    h: 'Hạn hợp đồng',
                    c: (v: { rental_expires_at?: string }) => fmtDate(v.rental_expires_at),
                  },
                  {
                    h: 'Hạn bảo hiểm',
                    c: (v: { insurance_expires_at?: string }) => fmtDate(v.insurance_expires_at),
                  },
                  {
                    h: 'Trạng thái',
                    c: (v: { status?: string }) =>
                      v.status ? (PORTAL_VEHICLE_STATUS_LABELS[v.status] ?? v.status) : '—',
                  },
                ] as never
              }
            />
          </Section>

          <Section title="Giáo viên thuộc nhóm">
            <SimpleTable
              rowKey={(i: { id?: string }) => i.id ?? ''}
              rows={instructors.data?.data ?? []}
              cols={
                [
                  { h: 'Mã', c: (i: { code?: string }) => i.code },
                  { h: 'Họ tên', c: (i: { full_name?: string }) => i.full_name },
                  {
                    h: 'Hạn chứng chỉ',
                    c: (i: { cert_expires_at?: string }) => fmtDate(i.cert_expires_at),
                  },
                  {
                    h: 'Trạng thái',
                    c: (i: { status?: string }) =>
                      i.status ? (PORTAL_INSTRUCTOR_STATUS_LABELS[i.status] ?? i.status) : '—',
                  },
                ] as never
              }
            />
          </Section>
        </div>
      )}

      {!!overview.isError && (
        <div role="alert" className="rounded-md border p-4 text-sm text-destructive">
          {getErrorMessage(overview.error)}
        </div>
      )}
    </div>
  );
}

/* ================= TEACHER — Cổng giáo viên ================= */