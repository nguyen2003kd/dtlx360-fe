import { zodResolver } from '@hookform/resolvers/zod';
import { CarFront } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { appConfig } from '@/configs/base';
import { useLogin } from '@/hooks/use-auth';
import { getErrorMessage } from '@/utils/error';
const schema = z.object({ username: z.string().trim().min(1, 'Vui lòng nhập tên đăng nhập.'), password: z.string().min(1, 'Vui lòng nhập mật khẩu.') });
export default function LoginPage() {
  const login = useLogin();
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  return <main className="flex min-h-screen items-center justify-center p-4"><section className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm sm:p-8"><div className="mb-8"><div className="mb-5 flex items-center gap-2 text-xl font-bold text-primary"><CarFront />DTLX360</div><h1 className="text-2xl font-semibold">Đăng nhập</h1><p className="mt-2 text-sm text-muted-foreground">Hệ thống quản lý trung tâm đào tạo lái xe</p></div><form className="space-y-4" onSubmit={handleSubmit(values => login.mutate(values))}><div><label htmlFor="username" className="mb-1.5 block text-sm font-medium">Tên đăng nhập</label><Input id="username" autoComplete="username" aria-invalid={!!errors.username} aria-describedby={errors.username ? 'username-error' : undefined} {...register('username')} />{errors.username && <p id="username-error" className="mt-1 text-sm text-destructive">{errors.username.message}</p>}</div><div><label htmlFor="password" className="mb-1.5 block text-sm font-medium">Mật khẩu</label><Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} {...register('password')} />{errors.password && <p id="password-error" className="mt-1 text-sm text-destructive">{errors.password.message}</p>}</div>{!appConfig.loginPath && <p role="status" className="rounded-md bg-muted p-3 text-sm text-muted-foreground">API đăng nhập chưa được cấu hình.</p>}{login.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(login.error)}</p>}<Button type="submit" className="w-full" disabled={login.isPending || !appConfig.loginPath}>{login.isPending ? 'Đang đăng nhập...' : 'Đăng nhập'}</Button></form></section></main>;
}
