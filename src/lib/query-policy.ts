import axios from 'axios';
import { ApiError } from './api-error';
import type { QueryKey } from '@tanstack/react-query';

const MAX_RETRY_AFTER_MS = 30_000;

export function retryAfterMs(error: unknown, now = Date.now()): number | undefined {
  const raw = error instanceof ApiError ? error.retryAfter : axios.isAxiosError(error) ? error.response?.headers?.['retry-after'] : undefined;
  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined;
  if (String(raw).trim() === '') return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const timestamp = Date.parse(String(raw));
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - now) : undefined;
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (axios.isCancel(error) || !(error instanceof ApiError || axios.isAxiosError(error))) return false;
  if (error instanceof ApiError && error.status === 0 && !error.isNetwork && !error.isTimeout) return false;
  const status = error instanceof ApiError ? error.status || undefined : error.response?.status;
  if (status === 429) {
    return failureCount < 1 && (retryAfterMs(error) ?? 2000) <= MAX_RETRY_AFTER_MS;
  }
  return failureCount < 2 && (status === undefined || status >= 500);
}

export function queryRetryDelay(attempt: number, error: unknown): number {
  if ((error instanceof ApiError ? error.status : axios.isAxiosError(error) ? error.response?.status : undefined) === 429) {
    return retryAfterMs(error) ?? 2000;
  }
  return Math.min(1000 * 2 ** attempt, MAX_RETRY_AFTER_MS);
}

export function isBusinessApiQuery(key: QueryKey): boolean {
  const path = key[0];
  return typeof path === 'string' && path.startsWith('/api/v1/') &&
    !path.startsWith('/api/v1/auth/') && path !== '/api/v1/ping';
}

export function isBusinessApiWrite(method: string | undefined, url: string | undefined): boolean {
  const path = url?.split('?')[0];
  return !!path && isBusinessApiQuery([path]) &&
    ['post', 'put', 'patch', 'delete'].includes(method?.toLowerCase() ?? '') &&
    !path.endsWith('/preview');
}