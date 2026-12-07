import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, publicApiClient } from '@/lib/axios';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';

const defaultApiAdapter = apiClient.defaults.adapter;
const defaultPublicAdapter = publicApiClient.defaults.adapter;
const newTokens = {
  data: {
    access_token: 'new-access',
    refresh_token: 'new-refresh',
    token_type: 'Bearer',
    expires_in: 900,
  },
};

function response(config: InternalAxiosRequestConfig, data: unknown) {
  return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
}

function httpFailure(config: InternalAxiosRequestConfig, status: number, code = 'UNAUTHORIZED') {
  return new AxiosError('HTTP error', undefined, config, undefined, {
    ...response(config, { error: { code } }),
    status,
  });
}

function setSession(accessToken = 'old-access', refreshToken = 'old-refresh') {
  useAuthStore
    .getState()
    .setSession({ accessToken, refreshToken, user: { id: '1', name: 'Test' } });
}

function mockRefresh() {
  const mock = vi.fn(async (config: InternalAxiosRequestConfig) => response(config, newTokens));
  publicApiClient.defaults.adapter = mock;
  return mock;
}

describe('session-aware Axios client', () => {
  beforeEach(() => {
    useAuthStore.getState().resetStore();
    queryClient.clear();
    setSession();
  });
  afterEach(() => {
    apiClient.defaults.adapter = defaultApiAdapter;
    publicApiClient.defaults.adapter = defaultPublicAdapter;
    useAuthStore.getState().resetStore();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it('shares one refresh across concurrent 401s and rotates both tokens', async () => {
    const refresh = mockRefresh();
    const attempts = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.headers.get('Authorization') === 'Bearer old-access')
        throw httpFailure(config, 401);
      return response(config, { ok: true });
    });
    apiClient.defaults.adapter = attempts;
    const results = await Promise.all([
      apiClient.get('/api/v1/students'),
      apiClient.get('/api/v1/courses'),
      apiClient.get('/api/v1/dashboard/overview'),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(attempts).toHaveBeenCalledTimes(6);
    expect(useAuthStore.getState().session).toMatchObject({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });
  });

  it('does not refresh a second time for a late 401 from the old token', async () => {
    const refresh = mockRefresh();
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    apiClient.defaults.adapter = async (config) => {
      if (config.headers.get('Authorization') !== 'Bearer old-access') return response(config, {});
      if (config.url?.includes('courses')) await blocked;
      throw httpFailure(config, 401);
    };
    const slow = apiClient.get('/api/v1/courses');
    await apiClient.get('/api/v1/students');
    release();
    await slow;
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('clears the session on refresh failure without retrying refresh', async () => {
    const refresh = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw httpFailure(config, 401);
    });
    publicApiClient.defaults.adapter = refresh;
    apiClient.defaults.adapter = async (config) => {
      throw httpFailure(config, 401);
    };
    const result = await Promise.allSettled([
      apiClient.get('/api/v1/students'),
      apiClient.get('/api/v1/courses'),
    ]);
    expect(result.every((item) => item.status === 'rejected')).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().session).toBeNull();
  });

  it('does not log out on generic 403; marks password-change-required separately', async () => {
    const refresh = mockRefresh();
    apiClient.defaults.adapter = async (config) => {
      throw httpFailure(
        config,
        403,
        config.url?.endsWith('courses') ? 'PASSWORD_CHANGE_REQUIRED' : 'FORBIDDEN',
      );
    };
    await expect(apiClient.get('/api/v1/students')).rejects.toBeInstanceOf(AxiosError);
    expect(useAuthStore.getState().session?.mustChangePassword).toBeUndefined();
    await expect(apiClient.get('/api/v1/courses')).rejects.toBeInstanceOf(AxiosError);
    expect(useAuthStore.getState().session?.mustChangePassword).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('does not rotate tokens for incorrect current password', async () => {
    const refresh = mockRefresh();
    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError('Unauthorized', undefined, config, undefined, {
        ...response(config, {
          error: { code: 'UNAUTHORIZED', message: 'Current password is incorrect' },
        }),
        status: 401,
      });
    };
    await expect(apiClient.post('/api/v1/auth/change-password', {})).rejects.toBeInstanceOf(
      AxiosError,
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(useAuthStore.getState().session?.accessToken).toBe('old-access');
  });

  it('does not replay a write after a second 401', async () => {
    const refresh = mockRefresh();
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw httpFailure(config, 401);
    });
    apiClient.defaults.adapter = adapter;
    await expect(apiClient.post('/api/v1/students', {})).rejects.toBeInstanceOf(AxiosError);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(adapter).toHaveBeenCalledTimes(2);
    expect(useAuthStore.getState().session).toBeNull();
  });

  it('rejects refresh completion after a new session is installed', async () => {
    let release!: () => void;
    let started!: () => void;
    const ready = new Promise<void>((resolve) => {
      started = resolve;
    });
    const blocked = new Promise<void>((resolve) => {
      release = resolve;
    });
    publicApiClient.defaults.adapter = async (config) => {
      started();
      await blocked;
      return response(config, newTokens);
    };
    apiClient.defaults.adapter = async (config) => {
      throw httpFailure(config, 401);
    };
    const oldRequest = apiClient.get('/api/v1/students');
    const assertion = expect(oldRequest).rejects.toBeInstanceOf(AxiosError);
    await ready;
    setSession('other-access', 'other-refresh');
    release();
    await assertion;
    expect(useAuthStore.getState().session?.accessToken).toBe('other-access');
  });

  it('invalidates real cache after successful write but not a failed write', async () => {
    const key = ['/api/v1/students'];
    queryClient.setQueryData(key, ['cached']);
    apiClient.defaults.adapter = async (config) => {
      throw httpFailure(config, 409, 'CONFLICT');
    };
    await expect(apiClient.post('/api/v1/students', {})).rejects.toBeInstanceOf(AxiosError);
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
    apiClient.defaults.adapter = async (config) => response(config, {});
    await apiClient.post('/api/v1/students', {});
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });
});
describe('proactive refresh and session termination', () => {
  beforeEach(() => { useAuthStore.getState().resetStore(); queryClient.clear(); });
  afterEach(() => {
    apiClient.defaults.adapter = defaultApiAdapter;
    publicApiClient.defaults.adapter = defaultPublicAdapter;
    useAuthStore.getState().resetStore();
    queryClient.clear();
  });
  it('shares proactive rotation across concurrent requests before expiry', async () => {
    useAuthStore.getState().setSession({ accessToken: 'old-access', refreshToken: 'old-refresh', expiresAt: Date.now() - 1 });
    const refresh = mockRefresh();
    apiClient.defaults.adapter = async (config) => {
      expect(config.headers.get('Authorization')).toBe('Bearer new-access');
      return response(config, {});
    };
    await Promise.all([apiClient.get('/api/v1/students'), apiClient.get('/api/v1/courses')]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().session?.refreshToken).toBe('new-refresh');
  });
  it('does not resurrect a logged-out session when refresh completes late', async () => {
    useAuthStore.getState().setSession({ accessToken: 'old-access', refreshToken: 'old-refresh', expiresAt: Date.now() - 1 });
    let release!: () => void;
    let started!: () => void;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    publicApiClient.defaults.adapter = async (config) => { started(); await blocked; return response(config, newTokens); };
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => response(config, {}));
    apiClient.defaults.adapter = adapter;
    const assertion = expect(apiClient.get('/api/v1/students')).rejects.toBeInstanceOf(AxiosError);
    await ready;
    useAuthStore.getState().resetStore('logged_out');
    release();
    await assertion;
    expect(adapter).not.toHaveBeenCalled();
    expect(useAuthStore.getState().session).toBeNull();
    expect(useAuthStore.getState().sessionEndReason).toBe('logged_out');
  });
  it('rotates again only for a new expiry window, using the latest refresh token', async () => {
    useAuthStore.getState().setSession({ accessToken: 'old-access', refreshToken: 'old-refresh', expiresAt: Date.now() - 1 });
    const refresh = vi.fn(async (config: InternalAxiosRequestConfig) => response(config, newTokens));
    publicApiClient.defaults.adapter = refresh;
    apiClient.defaults.adapter = async (config) => response(config, {});
    await apiClient.get('/api/v1/students');
    const { session, sessionVersion } = useAuthStore.getState();
    expect(session?.refreshToken).toBe('new-refresh');
    useAuthStore.getState().rotateTokens(sessionVersion, { accessToken: 'new-access', refreshToken: 'new-refresh', expiresAt: Date.now() - 1 });
    await apiClient.get('/api/v1/students');
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(JSON.parse(refresh.mock.calls[1][0].data)).toEqual({ refresh_token: 'new-refresh' });
  });
});
