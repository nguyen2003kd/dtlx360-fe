import axios, { type InternalAxiosRequestConfig } from 'axios';
import { appConfig } from '@/configs/base';
import { useAuthStore, type SessionEndReason } from '@/stores/auth';
import { getApiErrorCode } from '@/utils/error';
import { parseRefreshResponse } from './auth-contract';
import { invalidateBusinessQueries, queryClient } from './query-client';
import { isBusinessApiWrite } from './query-policy';

interface SessionRequest extends InternalAxiosRequestConfig {
  authVersion?: number;
  authRetried?: boolean;
}

const options = { baseURL: appConfig.apiBaseUrl, timeout: 30_000 };
export const publicApiClient = axios.create(options);
export const apiClient = axios.create(options);
let refreshFlight: { version: number; promise: Promise<string> } | undefined;

export function clearSession(version: number, reason: SessionEndReason = 'expired'): void {
  if (useAuthStore.getState().sessionVersion !== version) return;
  useAuthStore.getState().resetStore(reason);
  queryClient.clear();
}

function refreshAccessToken(version: number): Promise<string> {
  if (refreshFlight?.version === version) return refreshFlight.promise;
  const { session, sessionVersion } = useAuthStore.getState();
  if (version !== sessionVersion || !session?.refreshToken) {
    clearSession(version);
    return Promise.reject(new Error('Phiên đăng nhập đã hết hạn.'));
  }
  // Never retry a rotating refresh token: a lost response can mean it was consumed.
  const promise = publicApiClient
    .post<unknown>('/api/v1/auth/refresh', { refresh_token: session.refreshToken })
    .then(({ data }) => {
      const tokens = parseRefreshResponse(data);
      if (!useAuthStore.getState().rotateTokens(version, tokens)) {
        throw new axios.CanceledError('Phiên đăng nhập đã thay đổi.');
      }
      return tokens.accessToken;
    })
    .catch((error: unknown) => {
      clearSession(version);
      throw error;
    })
    .finally(() => {
      if (refreshFlight?.promise === promise) refreshFlight = undefined;
    });
  refreshFlight = { version, promise };
  return promise;
}

export function isPublicAuthRequest(url?: string): boolean {
  const path = url?.split('?')[0];
  return (
    path === '/api/v1/auth/login' ||
    path === '/api/v1/auth/refresh' ||
    (!!appConfig.loginPath && path === appConfig.loginPath)
  );
}

apiClient.interceptors.request.use(async (config: SessionRequest) => {
  if (isPublicAuthRequest(config.url)) return config;
  const { session, sessionVersion } = useAuthStore.getState();
  if (config.authVersion !== undefined && config.authVersion !== sessionVersion) {
    throw new axios.CanceledError('Phiên đăng nhập đã thay đổi.');
  }
  if (session) {
    config.authVersion = sessionVersion;
    const token = session.expiresAt !== undefined && session.expiresAt <= Date.now() + 30_000
      ? await refreshAccessToken(sessionVersion)
      : session.accessToken;
    if (sessionVersion !== useAuthStore.getState().sessionVersion || config.signal?.aborted) {
      throw new axios.CanceledError('Phiên đăng nhập đã thay đổi hoặc yêu cầu bị hủy.');
    }
    config.headers.set('Authorization', 'Bearer ' + token);
  }
  return config;
});

async function handleUnauthorized(error: unknown) {
  if (!axios.isAxiosError(error) || !error.config) throw error;
  const config: SessionRequest = error.config;
  const { session, sessionVersion } = useAuthStore.getState();
  const version = config.authVersion;
  if (
    version === undefined ||
    version !== sessionVersion ||
    !session ||
    isPublicAuthRequest(config.url)
  )
    throw error;

  if (error.response?.status === 403) {
    if (getApiErrorCode(error) === 'PASSWORD_CHANGE_REQUIRED') {
      useAuthStore.getState().requirePasswordChange(version);
    }
    throw error;
  }
  if (error.response?.status !== 401) throw error;
  // BE uses 401 for an incorrect current password as well as expired access tokens.
  if (
    config.url === '/api/v1/auth/change-password' &&
    error.response.data?.error?.message === 'Current password is incorrect'
  )
    throw error;

  const usedToken = config.headers.get('Authorization');
  const currentToken = 'Bearer ' + session.accessToken;
  if (config.authRetried) {
    if (usedToken === currentToken) clearSession(version);
    throw error;
  }

  config.authRetried = true;
  // A late 401 may refer to a token that another request has already rotated.
  const token =
    usedToken !== currentToken ? session.accessToken : await refreshAccessToken(version);
  if (useAuthStore.getState().sessionVersion !== version || config.signal?.aborted) {
    throw new axios.CanceledError('Yêu cầu đã bị hủy hoặc phiên đã thay đổi.');
  }
  config.headers.set('Authorization', 'Bearer ' + token);
  return apiClient.request(config);
}

apiClient.interceptors.response.use((response) => {
  const config: SessionRequest = response.config;
  if (
    config.authVersion !== undefined &&
    config.authVersion !== useAuthStore.getState().sessionVersion
  ) {
    throw new axios.CanceledError('Phiên đăng nhập đã thay đổi.');
  }
  if (isBusinessApiWrite(config.method, config.url)) {
    void invalidateBusinessQueries();
    if (config.url?.startsWith('/api/v1/users/')) {
      void queryClient.invalidateQueries({ queryKey: ['/api/v1/auth/me'] });
    }
  }
  return response;
}, handleUnauthorized);
