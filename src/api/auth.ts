import {
  changePassword as apiChangePassword,
  getCurrentUser,
  login as apiLogin,
  logout as apiLogout,
} from '@/api/endpoints/auth/auth';
import type { ChangePasswordRequest, LoginRequest, User } from '@/api/models';
import { ApiError } from '@/lib/api-error';
import { saveTokens, saveUser } from '@/auth/session';

/** Authenticate and open a local session. Returns the profile payload. */
export async function login(input: LoginRequest): Promise<User> {
  const res = await apiLogin(input);
  const data = res.data;
  if (!data?.tokens?.access_token || !data.tokens.refresh_token || !data.user?.id)
    throw new ApiError({ code: 'UNKNOWN', message: 'Invalid login response' });
  saveTokens(data.tokens, data.user);
  return data.user;
}

/** Fetch the current profile; refreshes the stored user snapshot. */
export async function fetchCurrentUser(): Promise<User> {
  const res = await getCurrentUser();
  if (!res.data?.id) throw new ApiError({ code: 'UNKNOWN', message: 'Invalid profile' });
  saveUser(res.data);
  return res.data;
}

/** Best-effort server-side logout; local cleanup is the caller's job. */
export async function logout(): Promise<void> {
  await apiLogout();
}

export async function changePassword(input: ChangePasswordRequest): Promise<void> {
  await apiChangePassword(input);
}
