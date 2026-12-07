import { toApiError, validationDetails } from '@/lib/api-error';

/**
 * User-facing message for an API error. Backend messages are shown
 * verbatim for business errors (409/400) and mapped to Vietnamese for
 * transport-level failures; the request_id is kept for diagnostics.
 */
export function getErrorMessage(error: unknown): string {
  const err = toApiError(error);
  switch (err.code) {
    case 'UNAUTHORIZED':
      return 'Thông tin xác thực không hợp lệ hoặc phiên đã hết hạn.';
    case 'FORBIDDEN':
      return 'Bạn không có quyền thực hiện thao tác này.';
    case 'PASSWORD_CHANGE_REQUIRED':
      return 'Bạn cần đổi mật khẩu trước khi tiếp tục.';
    case 'NOT_FOUND':
      return 'Không tìm thấy dữ liệu yêu cầu.';
    case 'TOO_MANY_REQUESTS':
      return 'Thao tác quá thường xuyên. Vui lòng thử lại sau ít phút.';
    case 'NETWORK_ERROR':
      return 'Không thể kết nối đến máy chủ.';
    case 'TIMEOUT':
      return 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.';
    case 'VALIDATION_FAILED': {
      const details = validationDetails(err);
      return details.length
        ? details.map((d) => `${d.field}: ${d.message}`).join('; ')
        : err.message || 'Dữ liệu không hợp lệ.';
    }
    case 'INTERNAL_ERROR':
      return err.requestId
        ? `Lỗi hệ thống. Mã hỗ trợ: ${err.requestId}`
        : 'Lỗi hệ thống. Vui lòng thử lại sau.';
    case 'BAD_REQUEST':
    case 'CONFLICT':
      return err.message || 'Yêu cầu không thành công.';
    default:
      return err.message || 'Đã xảy ra lỗi không mong muốn.';
  }
}

export function getApiErrorCode(error: unknown): string | undefined {
  return toApiError(error).code;
}
