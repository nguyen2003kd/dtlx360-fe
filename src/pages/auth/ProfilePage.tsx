import { Link } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { resolvePermissions } from '@/auth/permissions';
import { appRoutes } from '@/configs/app-routes';
import { Button } from '@/components/ui/button';

export default function ProfilePage() {
  const user = useAuthStore((state) => state.session?.user);
  if (!user) return null;
  return (
    <section className="space-y-4">
      <header className="ops-page-heading">
        <div>
          <h1 className="text-2xl font-semibold">Tài khoản của tôi</h1>
          <p className="mt-1 text-sm text-muted-foreground">Thông tin được xác minh từ máy chủ.</p>
        </div>
        <Button asChild variant="outline">
          <Link to={appRoutes.changePassword}>Đổi mật khẩu</Link>
        </Button>
      </header>
      <div className="rounded-lg border bg-card p-5">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted-foreground">Họ và tên</dt>
            <dd className="font-medium">{user.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Tên đăng nhập</dt>
            <dd className="font-medium">{user.username}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Vai trò</dt>
            <dd className="font-medium">{user.role ?? 'Chưa xác định'}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Trạng thái</dt>
            <dd className="font-medium">Đang hoạt động</dd>
          </div>
        </dl>
      </div>
      <div className="rounded-lg border bg-card p-5">
        <h2 className="font-semibold">Quyền theo cấu hình hiện tại</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Quyền hiển thị được đối chiếu với bảng quyền của Backend. Máy chủ kiểm tra quyền và phạm
          vi dữ liệu khi thực hiện API.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[...resolvePermissions(user)].sort().map((p) => (
            <span key={p} className="rounded-md border px-2 py-1 text-xs">
              {p}
            </span>
          ))}
        </div>
      </div>
      {['INVESTOR', 'TEACHER', 'STUDENT'].includes(user.role ?? '') && (
        <p className="rounded-md border bg-muted/30 p-3 text-sm">
          Các phân hệ theo phạm vi dữ liệu cá nhân sẽ mở khi kết nối API nghiệp vụ.
        </p>
      )}
    </section>
  );
}
