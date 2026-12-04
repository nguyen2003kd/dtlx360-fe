export const HANG = ['B', 'B tự động', 'C1'] as const;
export type LicenseClass = (typeof HANG)[number];
export const STAGES = [
  'Tiếp nhận hồ sơ',
  'Báo cáo 1 – chờ khai giảng',
  'Học lý thuyết trực tuyến',
  'Học cabin và DAT',
  'Xét tốt nghiệp',
  'Đăng ký sát hạch',
  'Chờ sát hạch',
  'Thi lại',
  'Đạt – chờ cấp GPLX',
] as const;
export const REQUIRED_DOCS = [
  'Ảnh chân dung',
  'Căn cước công dân',
  'Giấy khám sức khoẻ',
  'Đơn đề nghị học lái xe',
  'Bản cam kết',
  'Hợp đồng đào tạo',
] as const;
export type RecordRow = { id: string; values: Record<string, string> };
export type EntityKey =
  | 'investors'
  | 'vehicles'
  | 'teachers'
  | 'courses'
  | 'students'
  | 'inspections'
  | 'cabins'
  | 'dat'
  | 'expenses'
  | 'exams'
  | 'accounts'
  | 'report1'
  | 'graduationSessions'
  | 'graduationResults'
  | 'report2'
  | 'certificates'
  | 'candidates'
  | 'submissions'
  | 'documents'
  | 'regulations'
  | 'evaluations'
  | 'violations'
  | 'yardBookings';
export type Records = Record<EntityKey, RecordRow[]>;
export const EMPTY_RECORDS: Records = {
  investors: [],
  vehicles: [],
  teachers: [],
  courses: [],
  students: [],
  inspections: [],
  cabins: [],
  dat: [],
  expenses: [],
  exams: [],
  accounts: [],
  report1: [],
  graduationSessions: [],
  graduationResults: [],
  report2: [],
  certificates: [],
  candidates: [],
  submissions: [],
  documents: [],
  regulations: [],
  evaluations: [],
  violations: [],
  yardBookings: [],
};
export const DEFAULT_PROGRAM = {
  B: { lt: 152, cabin: 2, km: 810, night: 3, automatic: 4 },
  'B tự động': { lt: 136, cabin: 2, km: 710, night: 3, automatic: 0 },
  C1: { lt: 152, cabin: 2, km: 825, night: 3, automatic: 0 },
} satisfies Record<LicenseClass, Record<string, number>>;
export function localDate(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
export function daysLeft(date: string, today = localDate()): number | null {
  if (!date) return null;
  const a = Date.parse(date + 'T00:00:00Z'),
    b = Date.parse(today + 'T00:00:00Z');
  return Number.isFinite(a - b) ? Math.round((a - b) / 86400000) : null;
}
export function addMonths(date: string, months: number) {
  const parts = date.split('-').map(Number);
  if (parts.length !== 3 || daysLeft(date) === null) return '';
  const [y, m, d] = parts;
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}
export function normalPlate(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
export function trainingReady(student: RecordRow, course?: RecordRow) {
  const p = DEFAULT_PROGRAM[course?.values.hang as LicenseClass];
  if (!p) return false;
  return Object.entries(p).every(([key, target]) => Number(student.values[key] || 0) >= target);
}
export function investorPoints(
  records: Records,
  investorId: string,
  today = localDate(),
  factors: Record<LicenseClass, number> = { B: 5, 'B tự động': 5, C1: 5 },
) {
  const vehicles = new Set(
    records.vehicles
      .filter(
        (v) =>
          v.values.investor === investorId && (daysLeft(v.values.permitExpiry, today) ?? -1) >= 0,
      )
      .map((v) => v.id),
  );
  return records.teachers
    .filter(
      (t) =>
        vehicles.has(t.values.vehicle) &&
        t.values.status === 'Đang dạy' &&
        t.values.kind !== 'Lý thuyết',
    )
    .reduce((sum, t) => sum + (factors[t.values.hang as LicenseClass] ?? 0), 0);
}
export function allocate(
  records: Records,
  course: RecordRow,
  today = localDate(),
  factors?: Record<LicenseClass, number>,
) {
  const capacity = Math.max(0, Math.floor(Number(course.values.capacity) || 0));
  const rows = records.investors.map((i) => ({
    id: i.id,
    name: i.values.name,
    points: investorPoints(records, i.id, today, factors),
    carry: Number(i.values.carry || 0),
    submitted: records.students.filter(
      (s) => s.values.investor === i.id && s.values.course === course.id,
    ).length,
  }));
  const total = rows.reduce((sum, r) => sum + r.points, 0);
  const result = rows.map((r) => {
    const adjusted = total && r.points > 0 ? (capacity * r.points) / total + r.carry : 0;
    return { ...r, adjusted, granted: Math.max(0, Math.floor(adjusted)), nextCarry: 0 };
  });
  if (total > 0) {
    let remaining = capacity - result.reduce((sum, r) => sum + r.granted, 0);
    const order = [...result]
      .filter((r) => r.points > 0)
      .sort(
        (a, b) =>
          b.adjusted - Math.floor(b.adjusted) - (a.adjusted - Math.floor(a.adjusted)) ||
          a.id.localeCompare(b.id),
      );
    for (let i = 0; remaining > 0 && order.length; i++, remaining--)
      order[i % order.length].granted++;
    while (remaining < 0) {
      const row = [...result]
        .filter((r) => r.granted > 0)
        .sort((a, b) => a.adjusted - a.granted - (b.adjusted - b.granted))[0];
      if (!row) break;
      row.granted--;
      remaining++;
    }
    result.forEach((r) => {
      r.nextCarry = r.points ? r.adjusted - r.granted : r.carry;
    });
  }
  return result;
}
export type AlertItem = { label: string; detail: string; level: 'bad' | 'warn'; page: string };
export function getAlerts(records: Records, today = localDate(), threshold = 30): AlertItem[] {
  const out: AlertItem[] = [];
  const check = (name: string, field: string, date: string, page: string) => {
    const remaining = daysLeft(date, today);
    if (remaining === null)
      out.push({ label: name, detail: 'Chưa nhập ' + field, level: 'warn', page });
    else if (remaining <= threshold)
      out.push({
        label: name,
        detail:
          field +
          (remaining < 0 ? ' đã hết hạn ' + -remaining + ' ngày' : ' còn ' + remaining + ' ngày'),
        level: remaining < 0 ? 'bad' : 'warn',
        page,
      });
  };
  records.vehicles.forEach((v) => {
    check(v.values.plate, 'giấy phép xe tập lái', v.values.permitExpiry, 'vehicles');
    check(v.values.plate, 'đăng kiểm', v.values.inspectionExpiry, 'vehicles');
    check(v.values.plate, 'bảo hiểm', v.values.insuranceExpiry, 'vehicles');
    if (v.values.source === 'Hợp đồng')
      check(v.values.plate, 'hợp đồng thuê xe', v.values.contractExpiry, 'vehicles');
  });
  records.teachers.forEach((t) =>
    check(t.values.name, 'giấy chứng nhận giáo viên', t.values.certificateExpiry, 'teachers'),
  );
  records.students.forEach((s) => {
    if (s.values.licenseIssued === 'Có') return;
    check(
      s.values.name,
      'giấy khám sức khoẻ',
      addMonths(s.values.healthDate || '', 12),
      'students',
    );
    const missing = REQUIRED_DOCS.filter((_, i) => s.values['doc' + i] !== 'Có');
    if (missing.length)
      out.push({
        label: s.values.name,
        detail: 'Thiếu: ' + missing.join(', '),
        level: 'warn',
        page: 'students',
      });
  });
  return out;
}
export type AllocationLock = {
  courseId: string;
  lockedAt: string;
  rows: ReturnType<typeof allocate>;
};
export function allocationForCourse(
  records: Records,
  course: RecordRow,
  locks: Record<string, AllocationLock>,
  today = localDate(),
  factors?: Record<LicenseClass, number>,
) {
  const locked = locks[course.id];
  if (!locked) return allocate(records, course, today, factors);
  return locked.rows.map((r) => ({
    ...r,
    submitted: records.students.filter(
      (s) => s.values.investor === r.id && s.values.course === course.id,
    ).length,
  }));
}
