import {
  changePassword as changePasswordRequest,
  login as loginRequest,
  getCurrentUser as getCurrentUserRequest,
  logout as logoutRequest,
} from '@/api/endpoints/auth/auth';
import { parseLoginResponse, parseCurrentUserResponse } from '@/lib/auth-contract';
import { appConfig } from '@/configs/base';
import type { AuthSession, ChangePasswordInput, LoginInput } from '@/types/auth';

export async function login(input: LoginInput): Promise<AuthSession> {
  if (!appConfig.loginPath) throw new Error('Chưa cấu hình API đăng nhập.');
  const response = await loginRequest(input, { url: appConfig.loginPath });
  return parseLoginResponse(response);
}

export async function logout(): Promise<void> {
  await logoutRequest();
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await changePasswordRequest(input);
}

export async function getCurrentUser(signal?: AbortSignal) {
  return parseCurrentUserResponse(await getCurrentUserRequest(undefined, signal));
}
