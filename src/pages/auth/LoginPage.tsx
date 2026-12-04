import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { appConfig } from '@/configs/base';
import { appRoutes, canPreviewAdmin } from '@/configs/app-routes';
import { useLogin } from '@/hooks/use-auth';
import { getErrorMessage } from '@/utils/error';
import '@/components/layout/admin-shell.css';

const schema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});
export default function LoginPage() {
  const login = useLogin();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  return (
    <main className="ops-login">
      <aside className="ops-login-brand">
        <Link to="/" className="ops-login-wordmark">
          <img src={appConfig.logoUrl} alt="" width={48} height={48} />
          <span>
            DTLX360<small>QUẢN LÝ ĐÀO TẠO</small>
          </span>
        </Link>
        <div className="ops-login-brand-copy">
          <span className="ops-login-gold-line" />
          <h2>
            Quản lý đào tạo.
            <br />
            <em>Vận hành hiệu quả.</em>
          </h2>
          <p>Không gian dành cho bộ phận quản lý trung tâm đào tạo lái xe.</p>
        </div>
      </aside>
      <section className="ops-login-content">
        <div className="ops-login-card">
          <Link to="/" className="ops-login-back">
            <ArrowLeft size={16} /> Về trang học viên
          </Link>
          <div className="ops-login-mobile-brand">
            <img src={appConfig.logoUrl} alt="" width={44} height={44} />
            DTLX360
          </div>
          <div className="mb-7">
            <div className="ops-login-lock">
              <LockKeyhole size={23} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Đăng nhập quản trị</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sử dụng tài khoản quản trị được trung tâm cấp.
            </p>
          </div>
          <form className="space-y-5" onSubmit={handleSubmit((values) => login.mutate(values))}>
            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-medium">
                Tên đăng nhập
              </label>
              <Input
                id="username"
                autoComplete="username"
                placeholder="Nhập tên đăng nhập"
                aria-invalid={!!errors.username}
                aria-describedby={errors.username ? 'username-error' : undefined}
                {...register('username')}
              />
              {errors.username && (
                <p id="username-error" className="mt-1 text-sm text-destructive">
                  {errors.username.message}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
                Mật khẩu
              </label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'password-error' : undefined}
                {...register('password')}
              />
              {errors.password && (
                <p id="password-error" className="mt-1 text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
            {!appConfig.loginPath && (
              <p
                role="status"
                className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900"
              >
                Chưa kết nối API đăng nhập. Bạn có thể xem thử giao diện quản lý bên dưới.
              </p>
            )}
            {login.isError && (
              <p role="alert" className="text-sm text-destructive">
                {getErrorMessage(login.error)}
              </p>
            )}
            <Button
              type="submit"
              className="w-full min-h-11"
              disabled={login.isPending || !appConfig.loginPath}
            >
              {login.isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </Button>
          </form>
          {canPreviewAdmin(appConfig.loginPath) && (
            <div className="mt-4">
              <Button
                asChild
                variant="outline"
                className="w-full min-h-11 border-emerald-700 text-emerald-800 hover:bg-emerald-50"
              >
                <Link to={appRoutes.demo}>
                  Xem thử Admin <ArrowRight size={17} />
                </Link>
              </Button>
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Không cần đăng nhập · Chỉ dùng dữ liệu giả lập
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
