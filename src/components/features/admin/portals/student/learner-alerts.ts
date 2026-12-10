import { fmtDate } from '@/components/features/admin/format';

const LEARNER_MISSING_LABELS: Record<string, string> = {
  health_check_date: 'Giấy khám sức khỏe',
  cccd_number: 'Số CCCD',
  documents: 'Giấy tờ hồ sơ đầu vào (ảnh thẻ, bản chụp CCCD, đơn đăng ký)',
  theory: 'Giờ học Lý thuyết',
  cabin: 'Giờ học Cabin mô phỏng',
  dat_km: 'Quãng đường thực hành DAT (km)',
  dat_night: 'Giờ chạy DAT ban đêm',
  dat_auto: 'Giờ chạy xe số tự động',
  practice: 'Thực hành sân tập / đường trường',
};

export const STUDENT_LEVEL_ALERT_GROUPS = new Set([
  'ekyc_unverified',
  'c08_violations',
  'cccd_address_changed',
]);

export function formatLearnerAlert(
  group: string,
  row: { detail?: string; missing?: string[]; severity?: string; due_date?: string },
): { title: string; detail?: string; guidance: string; tone: 'urgent' | 'warn' | 'info' } {
  const missingRaw = row.missing ?? [];
  const waitingInstructor = missingRaw.includes('instructor_id');
  const learnerMissing = missingRaw
    .filter((k) => k !== 'instructor_id')
    .map((k) => LEARNER_MISSING_LABELS[k] ?? k);

  switch (group) {
    case 'dossier_incomplete': {
      if (learnerMissing.length === 0 && waitingInstructor) {
        return {
          title: 'Đang chờ trung tâm phân công giáo viên hướng dẫn',
          guidance:
            'Hồ sơ của bạn đã được tiếp nhận. Trung tâm đang sắp xếp giáo viên phụ trách trước khi chốt danh sách khóa học.',
          tone: 'info',
        };
      }
      const extraNote = waitingInstructor
        ? ' (đồng thời trung tâm đang chờ phân công giáo viên hướng dẫn)'
        : '';
      return {
        title: 'Hồ sơ đầu vào chưa đầy đủ',
        detail: learnerMissing.length
          ? `Bạn cần bổ sung: ${learnerMissing.join(', ')}${extraNote}.`
          : undefined,
        guidance:
          'Vui lòng nộp bổ sung trực tiếp tại quầy Bộ phận Hồ sơ hoặc gửi qua Giáo viên hướng dẫn để kịp đưa vào danh sách khai giảng.',
        tone: 'warn',
      };
    }
    case 'ekyc_unverified':
      return {
        title: 'Chưa xác thực định danh điện tử (CCCD gắn chip / VNeID)',
        guidance:
          'Vui lòng mang CCCD gắn chip hoặc mở ứng dụng VNeID tại quầy Hồ sơ trung tâm để nhân viên quét xác thực định danh.',
        tone: 'warn',
      };
    case 'health_check_expired':
      return {
        title: 'Giấy khám sức khỏe đã hết hạn',
        detail: row.due_date ? `Ngày khám ghi nhận trước đó: ${fmtDate(row.due_date)}.` : undefined,
        guidance:
          'Vui lòng khám lại sức khỏe người lái xe và nộp giấy khám mới cho trung tâm trước khi đăng ký dự sát hạch.',
        tone: 'urgent',
      };
    case 'c08_violations':
      return {
        title: 'Hồ sơ có cảnh báo tra cứu vi phạm giao thông (C08)',
        guidance:
          'Vui lòng liên hệ Bộ phận Hồ sơ của trung tâm để đối chiếu và hoàn tất xử lý quyết định vi phạm trước kỳ sát hạch.',
        tone: 'urgent',
      };
    case 'cccd_address_changed':
      return {
        title: 'Thông tin địa chỉ trên CCCD có thay đổi',
        guidance:
          'Vui lòng liên hệ Bộ phận Hồ sơ để đối chiếu và cập nhật lại địa chỉ mới khớp với CCCD hiện hành.',
        tone: 'warn',
      };
    case 'progress_below_standard':
      return {
        title: 'Chưa tích lũy đủ định mức giờ học / km thực hành',
        detail: learnerMissing.length
          ? `Các môn còn thiếu định mức: ${learnerMissing.join(', ')}.`
          : undefined,
        guidance:
          'Vui lòng theo dõi lịch học và phối hợp với Giáo viên phụ trách để hoàn thành đủ định mức trước kỳ xét tốt nghiệp.',
        tone: 'warn',
      };
    case 'exam_absent':
      return {
        title: 'Ghi nhận vắng mặt ở kỳ sát hạch gần nhất',
        guidance:
          'Vui lòng liên hệ trung tâm để đăng ký lịch thi lại và hoàn tất lệ phí dự thi theo quy định.',
        tone: 'warn',
      };
    case 'retention_expiring':
      return {
        title: 'Kết quả bảo lưu phần thi sắp hết hiệu lực',
        guidance:
          'Vui lòng liên hệ Bộ phận Hồ sơ để đăng ký dự thi lại các môn còn nợ trước ngày hết hạn bảo lưu 12 tháng.',
        tone: 'urgent',
      };
    case 'retention_expired':
      return {
        title: 'Kết quả bảo lưu phần thi đã hết hạn (quá 12 tháng)',
        guidance:
          'Vui lòng liên hệ trung tâm để được hướng dẫn đăng ký sát hạch lại theo quy định hiện hành.',
        tone: 'urgent',
      };
    default:
      return {
        title: 'Thông báo rà soát hồ sơ từ trung tâm',
        detail: row.detail,
        guidance: 'Vui lòng liên hệ Bộ phận Hồ sơ hoặc Giáo viên phụ trách để được hỗ trợ chi tiết.',
        tone: row.severity === 'GAP' ? 'urgent' : 'warn',
      };
  }
}
