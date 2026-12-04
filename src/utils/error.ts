import axios from 'axios';
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 401)
      return 'Thông tin đăng nhập không hợp lệ hoặc phiên đã hết hạn.';
    if (error.response?.status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
    if (!error.response) return 'Không thể kết nối đến máy chủ.';
    return 'Yêu cầu không thành công. Vui lòng thử lại.';
  }
  return error instanceof Error ? error.message : 'Đã xảy ra lỗi không mong muốn.';
}
