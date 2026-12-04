import axios from 'axios';

export function getApiErrorCode(error: unknown): string | undefined {
  if (!axios.isAxiosError<{ error?: { code?: string } }>(error)) return undefined;
  return error.response?.data?.error?.code;
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (axios.isCancel(error)) return 'Yêu cầu đã bị hủy.';
    if (getApiErrorCode(error) === 'PASSWORD_CHANGE_REQUIRED') {
      return 'Bạn cần đổi mật khẩu trước khi tiếp tục.';
    }
    if (error.response?.data?.error?.message === 'Current password is incorrect') {
      return 'Mật khẩu hiện tại không đúng.';
    }
    switch (error.response?.status) {
      case 400:
        return 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.';
      case 401:
        return 'Thông tin đăng nhập không hợp lệ hoặc phiên đã hết hạn.';
      case 403:
        return 'Bạn không có quyền thực hiện thao tác này.';
      case 404:
        return 'Không tìm thấy dữ liệu.';
      case 409:
        return 'Dữ liệu bị trùng hoặc xung đột. Vui lòng kiểm tra lại.';
      case 429:
        return 'Quá nhiều yêu cầu. Vui lòng thử lại sau.';
      default:
        return error.response
          ? 'Yêu cầu không thành công. Vui lòng thử lại.'
          : 'Không thể kết nối đến máy chủ.';
    }
  }
  return error instanceof Error ? error.message : 'Đã xảy ra lỗi không mong muốn.';
}
