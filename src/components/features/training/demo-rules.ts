import {
  trainingReady,
  addMonths,
  daysLeft,
  REQUIRED_DOCS,
  type EntityKey,
  type RecordRow,
  type Records,
} from './domain';
export function graduatePassed(records: Records, student: string) {
  return records.graduationResults.some(
    (r) => r.values.student === student && r.values.status === 'Đạt tốt nghiệp',
  );
}
export function validateExtended(
  records: Records,
  key: EntityKey,
  row: RecordRow,
  today: string,
): string | null {
  const v = row.values;
  const duplicate = (keys: string[]) =>
    records[key].some((r) => r.id !== row.id && keys.every((k) => r.values[k] === v[k]));
  const student = records.students.find((s) => s.id === v.student);
  if (key === 'accounts') {
    if (duplicate(['username'])) return 'Tên đăng nhập đã tồn tại.';
    const field = (
      { 'Nhà đầu tư': 'investor', 'Giáo viên': 'teacher', 'Học viên': 'student' } as Record<
        string,
        string
      >
    )[v.role];
    if (field && !v[field]) return 'Cần liên kết hồ sơ tương ứng với vai trò.';
    if (['investor', 'teacher', 'student'].some((k) => k !== field && v[k]))
      return 'Chỉ liên kết hồ sơ đúng vai trò.';
  }
  if (key === 'report1') {
    if (duplicate(['course'])) return 'Khoá đã có báo cáo 1.';
    if (v.status === 'Đã gửi Sở' && !v.sentDate) return 'Nhập ngày gửi Sở.';
  }
  if (key === 'graduationSessions' && v.date2 && v.date2 < v.date)
    return 'Ngày thứ hai không được trước ngày thứ nhất.';
  if (key === 'graduationResults') {
    const course = records.courses.find((c) => c.id === student?.values.course),
      session = records.graduationSessions.find((r) => r.id === v.session);
    if (!student || !course || !trainingReady(student, course))
      return 'Học viên chưa đủ tiến độ đào tạo.';
    if (session?.values.hang !== course.values.hang) return 'Hạng của học viên không khớp kỳ xét.';
    if (duplicate(['session', 'student'])) return 'Học viên đã có trong kỳ xét.';
    if (
      v.status === 'Đạt tốt nghiệp' &&
      !['theory', 'simulation', 'yard', 'road'].every((k) => v[k] === 'Đạt')
    )
      return 'Cần ghi nhận đạt tất cả phần trước khi kết luận đạt.';
  }
  if (key === 'report2') {
    if (!graduatePassed(records, v.student)) return 'Học viên chưa có kết quả đạt tốt nghiệp.';
    if (duplicate(['student'])) return 'Học viên đã có báo cáo 2.';
    if (
      v.status === 'Đã gửi' &&
      (!student ||
        student.values.verified !== 'Có' ||
        (daysLeft(addMonths(student.values.healthDate || '', 12), today) ?? -1) < 0 ||
        REQUIRED_DOCS.some((_, i) => student.values['doc' + i] !== 'Có'))
    )
      return 'Kiểm tra định danh, sức khoẻ và giấy tờ trước khi gửi.';
  }
  if (key === 'certificates' && v.kind === 'Chứng chỉ' && !graduatePassed(records, v.student))
    return 'Học viên chưa đạt tốt nghiệp.';
  if (key === 'certificates' && duplicate(['student', 'kind']))
    return 'Đã có bản xem thử cùng loại.';
  if (key === 'candidates') {
    if (
      !records.report2.some((r) => r.values.student === v.student && r.values.status === 'Đã gửi')
    )
      return 'Học viên chưa có báo cáo 2 đã gửi.';
    if (duplicate(['exam', 'student']) || duplicate(['exam', 'number']))
      return 'Thí sinh hoặc số báo danh đã có trong kỳ.';
    if (v.theory !== 'Đạt' && v.yard !== 'Chưa thi') return 'Đạt lý thuyết mới thi sa hình.';
    if (v.yard !== 'Đạt' && v.road !== 'Chưa thi') return 'Đạt sa hình mới thi đường trường.';
  }
  if (key === 'submissions') {
    if (!student || student.values.investor !== v.investor || student.values.course !== v.course)
      return 'Hồ sơ không thuộc nhà đầu tư và khoá đã chọn.';
    if (duplicate(['student'])) return 'Học viên đã có phiếu nộp hồ sơ.';
  }
  if (key === 'evaluations') {
    if (student?.values.teacher !== v.teacher) return 'Giáo viên không khớp hồ sơ học viên.';
    if (duplicate(['student'])) return 'Học viên đã có phiếu đánh giá.';
  }
  return null;
}
export function qualitySummary(records: Records) {
  // Demo uses earliest recorded exam date, not insertion order; pending outcomes are excluded.
  const first = new Map<string, RecordRow>();
  const dateFor = (r: RecordRow) =>
    records.exams.find((x) => x.id === r.values.exam)?.values.date || '';
  const candidates = [...records.candidates]
    .filter((r) => dateFor(r))
    .sort((a, b) => dateFor(a).localeCompare(dateFor(b)) || a.id.localeCompare(b.id));
  for (const row of candidates)
    if (!first.has(row.values.student)) first.set(row.values.student, row);
  const finished = [...first.values()].filter(
    (r) =>
      ['theory', 'yard', 'road'].some((k) => ['Không đạt', 'Vắng thi'].includes(r.values[k])) ||
      ['theory', 'yard', 'road'].every((k) => r.values[k] === 'Đạt'),
  );
  const passed = finished.filter((r) =>
    ['theory', 'yard', 'road'].every((k) => r.values[k] === 'Đạt'),
  ).length;
  const satisfied = records.evaluations.filter((r) => r.values.satisfied === 'Có').length;
  return {
    examCount: finished.length,
    passed,
    passRate: finished.length ? (100 * passed) / finished.length : null,
    evaluationCount: records.evaluations.length,
    satisfied,
    satisfactionRate: records.evaluations.length
      ? (100 * satisfied) / records.evaluations.length
      : null,
  };
}
