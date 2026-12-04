import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { appConfig } from '@/configs/base';
import { useChangePassword, useLogout } from '@/hooks/use-auth';
import { useAuthStore } from '@/stores/auth';
import { getErrorMessage } from '@/utils/error';

const schema = z
  .object({
    current_password: z.string().min(1, 'Nhập mật khẩu hiện tại.'),
    new_password: z.string().min(8, 'Mật khẩu mới cần ít nhất 8 ký tự.'),
    confirmation: z.string(),
  })
  .refine((values) => values.new_password !== values.current_password, {
    path: ['new_password'],
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  })
  .refine((values) => values.new_password === values.confirmation, {
    path: ['confirmation'],
    message: 'Mật khẩu xác nhận không khớp.',
  });

export default function ChangePasswordPage() {
  const mutation = useChangePassword();
  const logout = useLogout();
  const session = useAuthStore((state) => state.session);
  const [visible, setVisible] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
  });
  const fields = [
    ['current_password', 'Mật khẩu hiện tại', 'current-password'],
    ['new_password', 'Mật khẩu mới', 'new-password'],
    ['confirmation', 'Xác nhận mật khẩu mới', 'new-password'],
  ] as const;

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <section className="w-full max-w-md space-y-5 rounded-xl border bg-background p-6 shadow-sm sm:p-8">
        <header className="space-y-3">
          <img
            src={appConfig.logoUrl}
            alt="DTLX360"
            className="h-12 w-12 rounded-md object-contain"
          />
          <div className="flex items-center gap-2">
            <LockKeyhole className="h-5 w-5 text-primary" aria-hidden="true" />
            <h1 className="text-xl font-bold">Đổi mật khẩu</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Tài khoản: <strong>{session?.user?.username || session?.user?.name}</strong>
          </p>
          {session?.mustChangePassword && (
            <p
              role="status"
              className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
            >
              Bạn phải đổi mật khẩu trước khi truy cập hệ thống quản trị.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Mật khẩu mới cần ít nhất 8 ký tự. Sau khi đổi thành công, hãy đăng nhập lại.
          </p>
        </header>
        <form
          className="space-y-4"
          onSubmit={handleSubmit(({ current_password, new_password }) => {
            if (!mutation.isPending) mutation.mutate({ current_password, new_password });
          })}
        >
          {fields.map(([name, label, autoComplete]) => (
            <div key={name} className="space-y-1.5">
              <label htmlFor={name} className="text-sm font-medium">
                {label}
              </label>
              <Input
                id={name}
                type={visible ? 'text' : 'password'}
                autoComplete={autoComplete}
                disabled={mutation.isPending}
                aria-invalid={!!errors[name]}
                aria-describedby={errors[name] ? name + '-error' : undefined}
                {...register(name)}
              />
              {errors[name] && (
                <p id={name + '-error'} className="text-xs text-destructive">
                  {errors[name]?.message}
                </p>
              )}
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            className="gap-2 px-0 text-sm"
            aria-pressed={visible}
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            {visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          </Button>
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(mutation.error)}
            </p>
          )}
          <Button className="w-full" type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang đổi mật khẩu...' : 'Đổi mật khẩu'}
          </Button>
          <Button
            className="w-full"
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={logout}
          >
            Đăng xuất
          </Button>
        </form>
      </section>
    </main>
  );
}
