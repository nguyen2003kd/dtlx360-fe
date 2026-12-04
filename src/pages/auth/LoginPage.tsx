import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { appConfig } from '@/configs/base';
import { appRoutes, canPreviewAdmin } from '@/configs/app-routes';
import { useLogin } from '@/hooks/use-auth';
import { toApiError, validationDetails, normalizeFieldName } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth';
import '@/components/layout/admin-shell.css';

const schema = z.object({
  username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});
type LoginForm = z.infer<typeof schema>;

const SESSION_NOTICES: Record<string, { text: string; tone: 'warn' | 'ok' }> = {
  expired: {
    text: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    tone: 'warn',
  },
  password_changed: {
    text: 'Đổi mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
    tone: 'ok',
  },
  account_disabled: {
    text: 'Tài khoản đã bị vô hiệu hoá. Liên hệ quản trị viên.',
    tone: 'warn',
  },
  server_unavailable: {
    text: 'Không kết nối được máy chủ xác thực. Vui lòng thử lại sau.',
    tone: 'warn',
  },
};

function loginErrorMessage(error: unknown): string {
  const err = toApiError(error);
  switch (err.code) {
    case 'UNAUTHORIZED':
      return 'Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đang bị khoá.';
    case 'TOO_MANY_REQUESTS':
      return 'Quá nhiều lần thử đăng nhập. Vui lòng thử lại sau ít phút.';
    case 'NETWORK_ERROR':
      return 'Không thể kết nối đến máy chủ.';
    case 'TIMEOUT':
      return 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.';
    default:
      return 'Đăng nhập không thành công. Vui lòng thử lại.';
  }
}

export default function LoginPage() {
  const login = useLogin();
  const endReason = useAuthStore((s) => s.sessionEndReason);
  const notice = endReason ? SESSION_NOTICES[endReason] : undefined;
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit((values) => {
    if (login.isPending) return; // chặn bấm lặp
    login.mutate(values, {
      onError: (error) => {
        if (toApiError(error).code === 'VALIDATION_FAILED')
          for (const detail of validationDetails(error)) {
            const field = normalizeFieldName(detail.field ?? '');
            if (field === 'username' || field === 'password')
              setError(field, { type: 'server', message: detail.message });
          }
      },
    });
  });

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
          <form className="space-y-5" onSubmit={onSubmit}>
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
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Nhập mật khẩu"
                  className="pr-11"
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                  {...register('password')}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {errors.password && (
                <p id="password-error" className="mt-1 text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
            {notice && (
              <p
                role="status"
                className={
                  notice.tone === 'ok'
                    ? 'rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900'
                    : 'rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900'
                }
              >
                {notice.text}
              </p>
            )}
            {login.isError && (
              <p role="alert" className="text-sm text-destructive">
                {loginErrorMessage(login.error)}
              </p>
            )}
            <Button
              type="submit"
              className="w-full min-h-11"
              disabled={login.isPending || !appConfig.apiBaseUrl}
            >
              {login.isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </Button>
          </form>
          {canPreviewAdmin(!!appConfig.apiBaseUrl, appConfig.adminDemo) && (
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
