import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, logout, changePassword, getCurrentUser } from '@/api/auth';
import { appConfig } from '@/configs/base';
import { apiClient, publicApiClient } from '@/lib/axios';
import { ApiError } from '@/lib/api-error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';

vi.mock('@/configs/base', () => ({
  appConfig: { apiBaseUrl: 'http://127.0.0.1:4000', loginPath: '/api/v1/auth/login' },
}));

const initialPublicAdapter = publicApiClient.defaults.adapter;
const initialProtectedAdapter = apiClient.defaults.adapter;
const input = { username: 'test-user', password: 'fixture-password' };
const envelope = {
  data: {
    tokens: {
      access_token: 'access',
      refresh_token: 'refresh',
      token_type: 'Bearer',
      expires_in: 900,
    },
    user: {
      id: 'test-id',
      username: 'test-user',
      full_name: 'Test User',
      role: 'SYSTEM_ADMIN',
      must_change_pwd: true,
    },
  },
};

function response(config: InternalAxiosRequestConfig, data: unknown, status = 200) {
  return { data, status, statusText: '', config, headers: new AxiosHeaders() };
}

describe('generated authentication client adapter', () => {
  beforeEach(() => {
    queryClient.clear();
    useAuthStore
      .getState()
      .setSession({ accessToken: 'previous-access', refreshToken: 'previous-refresh' });
  });
  afterEach(() => {
    publicApiClient.defaults.adapter = initialPublicAdapter;
    apiClient.defaults.adapter = initialProtectedAdapter;
    useAuthStore.getState().resetStore();
    queryClient.clear();
  });

  it('posts credentials through the public client and maps the backend session', async () => {
    const publicAdapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      expect(config.url).toBe(appConfig.loginPath);
      expect(config.method).toBe('post');
      expect(JSON.parse(config.data)).toEqual(input);
      expect(config.headers.has('Authorization')).toBe(false);
      return response(config, envelope);
    });
    const protectedAdapter = vi.fn(async (config: InternalAxiosRequestConfig) =>
      response(config, {}),
    );
    publicApiClient.defaults.adapter = publicAdapter;
    apiClient.defaults.adapter = protectedAdapter;

    await expect(login(input)).resolves.toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
      mustChangePassword: true,
      user: { id: 'test-id', name: 'Test User', role: 'SYSTEM_ADMIN' },
    });
    expect(publicAdapter).toHaveBeenCalledTimes(1);
    expect(protectedAdapter).not.toHaveBeenCalled();
  });

  it('does not refresh or clear another session on invalid login credentials', async () => {
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Unauthorized', undefined, config, undefined, response(config, {}, 401));
    });
    publicApiClient.defaults.adapter = adapter;

    await expect(login(input)).rejects.toBeInstanceOf(ApiError);
    expect(adapter).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().session?.accessToken).toBe('previous-access');
  });

  it('loads the current user via the protected generated endpoint', async () => {
    apiClient.defaults.adapter = async (config) => {
      expect(config.url).toBe('/api/v1/auth/me');
      expect(config.headers.get('Authorization')).toBe('Bearer previous-access');
      return response(config, { data: { ...envelope.data.user, is_active: true } });
    };
    await expect(getCurrentUser()).resolves.toMatchObject({
      user: { id: 'test-id', role: 'SYSTEM_ADMIN' },
      mustChangePassword: true,
    });
  });

  it('uses the protected client for logout and password changes', async () => {
    const requests: string[] = [];
    apiClient.defaults.adapter = async (config) => {
      expect(config.headers.get('Authorization')).toBe('Bearer previous-access');
      requests.push(config.url ?? '');
      return response(config, {}, 204);
    };
    await logout();
    await changePassword({
      current_password: 'fixture-password',
      new_password: 'new-fixture-password',
    });
    expect(requests).toEqual(['/api/v1/auth/logout', '/api/v1/auth/change-password']);
  });
});