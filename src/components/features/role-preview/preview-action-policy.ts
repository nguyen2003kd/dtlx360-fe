import type { HtmlPage } from '@/configs/html-fidelity';
import { resolvePermissions } from '@/auth/permissions';
import { roleDefinition, type PreviewRole } from './role-preview-model';
import type { PreviewForm } from './html-preview-schema';

/** Reference UI only. This policy never grants permissions or invokes an API. */
const primaryByPage: Partial<Record<HtmlPage, { title: string; allOf: readonly string[] }>> = {
  courses: { title: 'Thêm khoá', allOf: ['course:manage'] },
  students: {
    title: 'Tiếp nhận hồ sơ',
    allOf: ['student:manage', 'enrollment:write', 'course:read'],
  },
  cabins: { title: 'Lập lịch cabin', allOf: ['schedule:manage'] },
  exams: { title: 'Tạo kỳ sát hạch', allOf: ['exam:manage'] },
  teachers: { title: 'Thêm giáo viên', allOf: ['instructor:manage'] },
  vehicles: { title: 'Thêm xe', allOf: ['vehicle:manage'] },
  investors: { title: 'Thêm nhà đầu tư', allOf: ['investor:manage'] },
  submissions: { title: 'Lập phiếu nộp hồ sơ', allOf: ['finance:write'] },
  'yard-bookings': { title: 'Đăng ký giờ tập', allOf: ['finance:write'] },
  accounts: { title: 'Thêm tài khoản', allOf: ['user:manage'] },
  documents: { title: 'Tải lên tài liệu', allOf: ['document:write'] },
  settings: { title: 'Thông tin trung tâm', allOf: ['setting:manage'] },
};
export function primaryPreviewForm(
  role: PreviewRole,
  page: HtmlPage,
  forms: readonly PreviewForm[],
  available: boolean,
): PreviewForm | undefined {
  const rule = primaryByPage[page],
    current = roleDefinition(role).currentRole;
  if (!rule || !available || !current) return undefined;
  const permissions = resolvePermissions(current, []);
  if (!rule.allOf.every((p) => permissions.has(p))) return undefined;
  return forms.find((form) => form.title === rule.title);
}