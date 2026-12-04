import { z } from 'zod';
import { apiClient } from '@/lib/axios';
import { appConfig } from '@/configs/base';
import type { LoginInput, AuthSession } from '@/types/auth';
// Provisional adapter only: update request/response mapping using the actual backend contract.
const sessionSchema = z.object({
  accessToken: z.string().min(1),
  user: z.object({ id: z.string(), name: z.string() }).optional(),
});
export async function login(input: LoginInput): Promise<AuthSession> {
  if (!appConfig.loginPath) throw new Error('Chưa cấu hình API đăng nhập.');
  const { data } = await apiClient.post<unknown>(appConfig.loginPath, input);
  return sessionSchema.parse(data);
}
