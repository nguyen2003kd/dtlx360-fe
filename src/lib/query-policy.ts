import axios from 'axios';
import type { QueryKey } from '@tanstack/react-query';

const MAX_RETRY_AFTER_MS = 30_000;

export function retryAfterMs(error: unknown, now = Date.now()): number | undefined {
  if (!axios.isAxiosError(error)) return undefined;
  const raw = error.response?.headers?.['retry-after'];
  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined;
  if (String(raw).trim() === '') return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const timestamp = Date.parse(String(raw));
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - now) : undefined;
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (!axios.isAxiosError(error) || axios.isCancel(error)) return false;
  const status = error.response?.status;
  if (status === 429) {
    return failureCount < 1 && (retryAfterMs(error) ?? 2000) <= MAX_RETRY_AFTER_MS;
  }
  return failureCount < 2 && (status === undefined || status >= 500);
}

export function queryRetryDelay(attempt: number, error: unknown): number {
  if (axios.isAxiosError(error) && error.response?.status === 429) {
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
