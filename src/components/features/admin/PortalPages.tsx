import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { EmptyState, Loading } from '@/components/shared/Feedback';
import { Can } from '@/auth/PermissionGuard';
import { getErrorMessage } from '@/utils/error';
import { useAuthStore } from '@/stores/auth';
import {
  useGetInvestorOverview,
  useListInvestorInstructors,
  useListInvestorVehicles,
} from '@/api/endpoints/investors/investors';
import { useDashboardMe } from '@/api/endpoints/dashboard/dashboard';
import { useListSchedules } from '@/api/endpoints/schedules/schedules';
import { useListDocuments, downloadDocument } from '@/api/endpoints/documents/documents';
import { useListEnrollments, useSetSatisfaction } from '@/api/endpoints/enrollments/enrollments';
import { useExamHistory } from '@/api/endpoints/examination/examination';
import { useListCourses } from '@/api/endpoints/courses/courses';
import { useCreateYardBooking, useListYardBookings } from '@/api/endpoints/finance/finance';
import { hasPermission } from '@/auth/permissions';
import type {
  Document,
  Enrollment,
  InvestorDashboard,
  Schedule,
  StudentDashboard,
  TeacherDashboard,
} from '@/api/models';
import { fmtDate, fmtDateTime, fmtMoney } from './format';
import { CATEGORY_LABELS } from './format';
import { LegalStatusBadge } from './common';

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold uppercase text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function SimpleTable({
  cols,
  rows,
  rowKey,
}: {
  cols: { h: string; c: (r: never) => React.ReactNode }[];
  rows: unknown[];
  rowKey: (r: never) => string;
}) {
  if (!rows.length) return <EmptyState title="Chưa có dữ liệu" />;
  return (
    <div className="ops-data-table">
      <div className="ops-table-scroll">
        <table>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i}>{c.h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r as never)}>
                {cols.map((c, i) => (
                  <td key={i}>{c.c(r as never)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ================= INVESTOR — Nhóm của tôi ================= */

export function MyGroupPage() {
  const user = useAuthStore((s) => s.session?.user);
  const invId = user?.linkedEntityId ?? '';
  const overview = useGetInvestorOverview(invId, { query: { enabled: !!invId } });
  const vehicles = useListInvestorVehicles(invId, undefined, { query: { enabled: !!invId } });
  const instructors = useListInvestorInstructors(invId, undefined, { query: { enabled: !!invId } });
  const me = useDashboardMe();
  const dash = me.data?.data as InvestorDashboard | undefined;
  const o = overview.data?.data;

  if (!invId) {
    return <EmptyState title="Tài khoản chưa liên kết nhà đầu tư" />;
  }
  if (overview.isPending || vehicles.isPending || instructors.isPending || me.isPending)
    return <Loading />;
  const failed = [overview, vehicles, instructors, me].find((query) => query.isError);
  if (failed)
    return (
      <p role="alert" className="text-sm text-destructive">
        {getErrorMessage(failed.error)}
      </p>
    );
  return (
    <div className="space-y-5">
      <Section title={`Nhóm của tôi — ${o?.code ?? ''} ${o?.full_name ?? ''}`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Tile
            label="Xe trong nhóm"
            value={String(o?.vehicles_total ?? dash?.vehicles?.vehicles_total ?? 0)}
            sub={`Còn hạn đăng kiểm ${o?.vehicles_permit_valid ?? '—'} · hết hạn ${o?.vehicles_permit_expired ?? '—'}`}
          />
          <Tile
            label="Giáo viên"
            value={String(o?.instructors_total ?? 0)}
            sub={`Đang hoạt động ${o?.instructors_active ?? '—'}`}
          />
          <Tile
            label="Học viên / Enrollment"
            value={`${dash?.students ?? 0} / ${dash?.enrollments ?? 0}`}
          />
          <Tile
            label="Phiếu nộp hồ sơ"
            value={String(dash?.submissions ?? 0)}
            sub={`Còn phải thu ${fmtMoney(dash?.submissions_outstanding)}`}
          />
        </div>
      </Section>

      <Section title="Chỉ tiêu theo khóa">
        <SimpleTable
          rowKey={(r: { course_id?: string }) => r.course_id ?? ''}
          rows={dash?.quota ?? []}
          cols={
            [
              { h: 'Khóa', c: (r: { course_code?: string }) => r.course_code },
              {
                h: 'Được phân bổ',
                c: (r: { allocated_slots?: number }) => r.allocated_slots ?? 0,
              },
              { h: 'Đã sử dụng', c: (r: { submitted_slots?: number }) => r.submitted_slots ?? 0 },
              {
                h: 'Còn lại',
                c: (r: { allocated_slots?: number; submitted_slots?: number }) =>
                  (r.allocated_slots ?? 0) - (r.submitted_slots ?? 0),
              },
            ] as never
          }
        />
      </Section>

      <Section title="Xe thuộc nhóm">
        <SimpleTable
          rowKey={(v: { id?: string }) => v.id ?? ''}
          rows={vehicles.data?.data ?? []}
          cols={
            [
              { h: 'Biển số', c: (v: { plate_number?: string }) => v.plate_number },
              { h: 'Hạng', c: (v: { license_class?: string }) => v.license_class },
              {
                h: 'Hạn đăng kiểm',
                c: (v: { permit_expires_at?: string }) => fmtDate(v.permit_expires_at),
              },
              {
                h: 'Hạn bảo hiểm',
                c: (v: { insurance_expires_at?: string }) => fmtDate(v.insurance_expires_at),
              },
              { h: 'Trạng thái', c: (v: { status?: string }) => v.status },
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
              { h: 'Trạng thái', c: (i: { status?: string }) => i.status },
            ] as never
          }
        />
      </Section>

      {!!overview.isError && (
        <div role="alert" className="rounded-md border p-4 text-sm text-destructive">
          {getErrorMessage(overview.error)}
        </div>
      )}
    </div>
  );
}

/* ================= TEACHER — Cổng giáo viên ================= */

const SCHEDULE_TYPE_LABEL: Record<string, string> = {
  THEORY: 'Lý thuyết',
  CABIN: 'Cabin',
  DAT: 'DAT',
  PRACTICE_YARD: 'Tập sân',
  OTHER: 'Khác',
};

function ScheduleRows({ items }: { items: Schedule[] }) {
  return (
    <SimpleTable
      rowKey={(s: Schedule) => s.id ?? ''}
      rows={items}
      cols={
        [
          {
            h: 'Thời gian',
            c: (s: Schedule) =>
              `${fmtDateTime(s.start_at)}${s.end_at ? ` → ${fmtDateTime(s.end_at)}` : ''}`,
          },
          {
            h: 'Loại',
            c: (s: Schedule) => SCHEDULE_TYPE_LABEL[s.schedule_type ?? ''] ?? s.schedule_type,
          },
          { h: 'HV', c: (s: Schedule) => s.participants?.length ?? '—' },
        ] as never
      }
    />
  );
}

function DocRows({ docs }: { docs: Document[] }) {
  return (
    <SimpleTable
      rowKey={(d: Document) => d.id ?? ''}
      rows={docs}
      cols={
        [
          { h: 'Tài liệu', c: (d: Document) => d.title },
          { h: 'Loại', c: (d: Document) => CATEGORY_LABELS[d.category ?? ''] ?? d.category },
          { h: 'Khóa', c: (d: Document) => d.course_code ?? 'Dùng chung' },
          {
            h: '',
            c: (d: Document) => (
              <Button
                variant="ghost"
                aria-label={`Tải ${d.title}`}
                onClick={async () => {
                  const res = await downloadDocument(d.id!);
                  if (res.data?.url) window.open(res.data.url, '_blank', 'noopener');
                }}
              >
                <Download size={15} />
              </Button>
            ),
          },
        ] as never
      }
    />
  );
}

/** Đăng ký giờ tập sân trong phạm vi GV — instructor_id = chính mình,
 * khóa lấy từ lịch dạy (GV không có course:read), HV theo scope. */
function TeacherYardSection() {
  const user = useAuthStore((s) => s.session?.user);
  const schedules = useListSchedules({ per_page: 100 });
  const bookings = useListYardBookings({ per_page: 10 });
  const create = useCreateYardBooking();
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [date, setDate] = useState('');
  const [shift, setShift] = useState('SANG');
  const [hours, setHours] = useState('1');
  const [enrollIds, setEnrollIds] = useState<Set<string>>(new Set());
  const enrollments = useListEnrollments(
    { per_page: 100, ...(courseId ? { course_id: courseId } : {}) },
    { query: { enabled: !!courseId } },
  );
  const courseIds = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of schedules.data?.data ?? [])
      if (s.course_id) m.set(s.course_id, s.course_id.slice(0, 8));
    return [...m.entries()];
  }, [schedules.data]);
  const toggle = (id: string) =>
    setEnrollIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const submit = async () => {
    const h = Number(hours);
    if (!courseId || !date || !enrollIds.size || !user?.linkedEntityId) {
      toast.error('Chọn khóa, ngày và ít nhất 1 học viên');
      return;
    }
    try {
      await create.mutateAsync({
        data: {
          course_id: courseId,
          instructor_id: user.linkedEntityId,
          date,
          shift: shift as 'SANG',
          hours: h,
          enrollment_ids: [...enrollIds],
        },
      });
      toast.success('Đã đăng ký giờ tập sân');
      setOpen(false);
      setEnrollIds(new Set());
      bookings.refetch();
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };
  return (
    <Section title="Giờ tập sân">
      <div className="flex justify-end">
        <Can permission="yard:book">
          <Button onClick={() => setOpen(true)}>Đăng ký giờ tập sân</Button>
        </Can>
      </div>
      {bookings.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(bookings.error)}
        </p>
      ) : (
        <SimpleTable
          rowKey={(b: { id?: string }) => b.id ?? ''}
          rows={bookings.data?.data ?? []}
          cols={
            [
              { h: 'Ngày', c: (b: { date?: string }) => fmtDate(b.date) },
              { h: 'Ca', c: (b: { shift?: string }) => b.shift },
              { h: 'Giờ', c: (b: { hours?: number }) => b.hours },
              {
                h: 'HV',
                c: (b: { participants?: unknown[] }) => b.participants?.length ?? 0,
              },
              { h: 'Trạng thái', c: (b: { status?: string }) => b.status ?? '—' },
            ] as never
          }
        />
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Đăng ký giờ tập sân"
        description="Đăng ký cho chính mình — đơn giá từ biểu phí cấu hình; thiếu cấu hình hệ thống báo lỗi, không tự đặt giá."
      >
        <div className="grid gap-3 p-1 sm:grid-cols-2">
          <Field label="Khóa học" required>
            <Select
              aria-label="Khóa học"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setEnrollIds(new Set());
              }}
            >
              <option value="">— Chọn khóa —</option>
              {courseIds.map(([id, code]) => (
                <option key={id} value={id}>
                  {code}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ngày" required>
            <input
              type="date"
              aria-label="Ngày tập"
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Ca" required>
            <Select aria-label="Ca" value={shift} onChange={(e) => setShift(e.target.value)}>
              <option value="SANG">Sáng</option>
              <option value="CHIEU">Chiều</option>
              <option value="TOI">Tối</option>
            </Select>
          </Field>
          <Field label="Số giờ" required>
            <input
              type="number"
              aria-label="Số giờ"
              min={0.5}
              max={24}
              step={0.5}
              className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-medium">Học viên tham gia</p>
            <div className="max-h-44 space-y-1 overflow-y-auto rounded border p-2">
              {(enrollments.data?.data ?? []).map((e) => (
                <label key={e.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={enrollIds.has(e.id!)}
                    onChange={() => toggle(e.id!)}
                  />
                  {e.id?.slice(0, 8)} — bước {e.workflow_step}
                </label>
              ))}
              {courseId && !enrollments.isPending && !enrollments.data?.data?.length && (
                <p className="text-xs text-muted-foreground">
                  Không có học viên trong phạm vi phụ trách.
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Huỷ
          </Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending ? 'Đang gửi…' : 'Đăng ký'}
          </Button>
        </div>
      </FormDialog>
    </Section>
  );
}

export function MyTeachingPage() {
  const me = useDashboardMe();
  const dash = me.data?.data as TeacherDashboard | undefined;
  const today = new Date().toISOString().slice(0, 10);
  const schedules = useListSchedules({ per_page: 20, sort: 'start_at', from: today });
  const docs = useListDocuments({ per_page: 10, sort: 'updated_at', order: 'desc' });

  return (
    <div className="space-y-5">
      <Section title="Công việc của tôi">
        <div className="grid gap-3 sm:grid-cols-3">
          <Tile label="HV được phân công" value={String(dash?.assigned_students ?? 0)} />
          <Tile label="Buổi dạy 7 ngày tới" value={String(dash?.upcoming_sessions_7d ?? 0)} />
          <Tile
            label="Theo bước quy trình"
            value={String(
              Object.values(dash?.by_workflow_step ?? {}).reduce((a, b) => a + (b ?? 0), 0),
            )}
            sub="HV đang ở các bước 1–9"
          />
        </div>
      </Section>

      <Section title="Lịch dạy sắp tới">
        {schedules.isPending ? (
          <Loading />
        ) : schedules.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(schedules.error)}
          </p>
        ) : (
          <ScheduleRows items={schedules.data?.data ?? []} />
        )}
      </Section>

      <TeacherYardSection />

      <Section title="Tài liệu đào tạo">
        {docs.isPending ? (
          <Loading />
        ) : docs.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(docs.error)}
          </p>
        ) : (
          <DocRows docs={docs.data?.data ?? []} />
        )}
      </Section>
    </div>
  );
}

/* ================= STUDENT — Cổng học viên ================= */

const STEP_LABELS = [
  'Đăng ký',
  'Hồ sơ',
  'Học phí',
  'Đào tạo LT',
  'Đào tạo TH',
  'Đủ ĐK thi',
  'Sát hạch',
  'Tốt nghiệp',
  'Cấp bằng',
];

function StepProgress({ step }: { step?: number }) {
  const cur = step ?? 0;
  return (
    <ol className="grid grid-cols-9 gap-1" aria-label="Tiến độ 9 bước">
      {STEP_LABELS.map((l, i) => (
        <li
          key={l}
          title={`${i + 1}. ${l}`}
          className={`rounded px-1 py-1.5 text-center text-[10px] leading-tight ${
            i + 1 <= cur ? 'bg-emerald-600 text-white' : 'bg-muted text-muted-foreground'
          }`}
        >
          {i + 1}
          <span className="hidden sm:block">{l}</span>
        </li>
      ))}
    </ol>
  );
}

function EnrollmentCard({ e, courseName }: { e: Enrollment; courseName?: string }) {
  const history = useExamHistory(e.id!, { query: { enabled: !!e.id } });
  const sat = useSetSatisfaction();
  const qc = useQueryClient();
  const [scoreOpen, setScoreOpen] = useState(false);
  const [score, setScore] = useState(e.satisfaction_score ?? 5);
  const attempts = history.data?.data ?? [];
  return (
    <article className="space-y-3 rounded-lg border bg-card p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{courseName ?? e.course_id?.slice(0, 8)}</h3>
        <span className="text-xs text-muted-foreground">Bước {e.workflow_step ?? '—'}/9</span>
      </header>
      <StepProgress step={e.workflow_step} />

      <div className="space-y-1 text-sm">
        <p className="font-medium">Lịch sử sát hạch</p>
        {!attempts.length && <p className="text-muted-foreground">Chưa có lượt thi.</p>}
        {attempts.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 rounded border p-2 text-xs">
            <span>SBD {a.sbd ?? '—'}</span>
            <span>{a.session_type === 'GRADUATION' ? 'Xét TN' : 'Sát hạch'}</span>
            <span>
              {a.result_status ?? '—'}
              {a.exam_parts ? ` · phần: ${a.exam_parts}` : ''}
            </span>
            <span>
              Lệ phí {fmtMoney(a.fee_amount)} · còn{' '}
              {fmtMoney((a.fee_amount ?? 0) - (a.fee_paid ?? 0))}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t pt-3 text-sm">
        <span>
          Đánh giá mức độ hài lòng:{' '}
          <strong>
            {e.satisfaction_score != null ? `${e.satisfaction_score}/5` : 'chưa đánh giá'}
          </strong>
        </span>
        <Button
          variant="outline"
          onClick={() => {
            setScore(e.satisfaction_score ?? 5);
            setScoreOpen(true);
          }}
        >
          {e.satisfaction_score != null ? 'Cập nhật đánh giá' : 'Đánh giá'}
        </Button>
        <Button asChild variant="outline">
          <Link to="/practice">Luyện thi thử</Link>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Luyện thi trên trang công cộng — kết quả làm đề không cộng vào giờ học lý thuyết chính thức.
      </p>

      <FormDialog
        open={scoreOpen}
        onOpenChange={setScoreOpen}
        title="Đánh giá mức độ hài lòng"
        description="Điểm 1–5 cho khóa học này — chỉ đánh giá enrollment của bạn."
      >
        <div className="space-y-3 p-1">
          <Field label="Điểm hài lòng" required>
            <Select
              aria-label="Điểm hài lòng"
              value={score}
              onChange={(ev) => setScore(Number(ev.target.value))}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setScoreOpen(false)}>
              Huỷ
            </Button>
            <Button
              disabled={sat.isPending}
              onClick={async () => {
                try {
                  await sat.mutateAsync({ id: e.id!, data: { score } });
                  toast.success('Đã gửi đánh giá');
                  setScoreOpen(false);
                  await qc.invalidateQueries();
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
            >
              Gửi đánh giá
            </Button>
          </div>
        </div>
      </FormDialog>
    </article>
  );
}

export function MyLearningPage() {
  const user = useAuthStore((s) => s.session?.user);
  const me = useDashboardMe();
  const dash = me.data?.data as StudentDashboard | undefined;
  const enrollments = useListEnrollments({ per_page: 20, sort: 'created_at' });
  const schedules = useListSchedules({ per_page: 10, sort: 'start_at' });
  const docs = useListDocuments({ per_page: 10, sort: 'updated_at', order: 'desc' });
  const canCourseRead = useAuthStore((s) => hasPermission(s.permissions, 'course:read'));
  const courses = useListCourses({ per_page: 100 }, { query: { enabled: canCourseRead } });
  const courseName = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of courses.data?.data ?? []) if (c.id) m.set(c.id, c.code ?? c.name ?? '');
    return m;
  }, [courses.data]);

  return (
    <div className="space-y-5">
      <Section title={`Học viên — ${user?.name ?? user?.username ?? ''}`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Tile label="Khóa đang học" value={String(dash?.enrollments ?? 0)} />
          <Tile
            label="Tiến độ (bước)"
            value={`${dash?.step_min ?? '—'}–${dash?.step_max ?? '—'}`}
          />
          <Tile label="Lượt thi" value={String(dash?.candidates ?? 0)} />
          <Tile label="Lệ phí" value={fmtMoney(dash?.fee_amount)} />
          <Tile
            label="Còn phải nộp"
            value={fmtMoney(dash?.fee_debt)}
            sub={`Đã nộp ${fmtMoney(dash?.fee_paid)}`}
          />
        </div>
      </Section>

      <Section title="Khóa học của tôi">
        {enrollments.isPending ? (
          <Loading />
        ) : enrollments.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(enrollments.error)}
          </p>
        ) : (enrollments.data?.data ?? []).length ? (
          <div className="space-y-4">
            {(enrollments.data?.data ?? []).map((e) => (
              <EnrollmentCard
                key={e.id}
                e={e}
                courseName={e.course_id ? courseName.get(e.course_id) : undefined}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="Chưa có khóa học" />
        )}
      </Section>

      <Section title="Lịch học sắp tới">
        {schedules.isPending ? (
          <Loading />
        ) : schedules.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(schedules.error)}
          </p>
        ) : (
          <ScheduleRows items={schedules.data?.data ?? []} />
        )}
      </Section>

      <Section title="Tài liệu khóa học">
        {docs.isPending ? (
          <Loading />
        ) : docs.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(docs.error)}
          </p>
        ) : (
          <DocRows docs={docs.data?.data ?? []} />
        )}
      </Section>
      {docs.data?.data?.some((d) => d.category === 'REGULATION') && (
        <p className="text-xs text-muted-foreground">
          <LegalStatusBadge status="UNVERIFIED" /> Văn bản chưa xác nhận chỉ mang tính tham khảo.
        </p>
      )}
    </div>
  );
}
