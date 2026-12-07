import { AxiosError, AxiosHeaders, CanceledError } from 'axios';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { invalidateBusinessQueries } from '@/lib/query-client';
import { isBusinessApiWrite, queryRetryDelay, retryAfterMs, shouldRetryQuery } from '@/lib/query-policy';

function httpError(status: number, retryAfter?: string) {
  return new AxiosError('HTTP error', undefined, undefined, undefined, {
    status, statusText: '', data: {}, headers: new AxiosHeaders(retryAfter === undefined ? {} : { 'retry-after': retryAfter }),
    config: { headers: new AxiosHeaders() },
  });
}

describe('API query policy', () => {
  it.each([400, 401, 403, 404, 409, 422])('does not retry HTTP %s', (status) => {
    expect(shouldRetryQuery(0, httpError(status))).toBe(false);
  });
  it('retries transient network and server failures at most twice', () => {
    expect(shouldRetryQuery(0, new AxiosError('Network error'))).toBe(true);
    expect(shouldRetryQuery(1, httpError(503))).toBe(true);
    expect(shouldRetryQuery(2, httpError(503))).toBe(false);
    expect(shouldRetryQuery(0, new CanceledError())).toBe(false);
    expect(queryRetryDelay(1, httpError(503))).toBe(2000);
  });
  it('honors retry-after without retrying early or indefinitely', () => {
    const error = httpError(429, '5');
    expect(retryAfterMs(error)).toBe(5000);
    expect(queryRetryDelay(0, error)).toBe(5000);
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(false);
    expect(shouldRetryQuery(0, httpError(429, '60'))).toBe(false);
    expect(queryRetryDelay(0, httpError(429))).toBe(2000);
    expect(retryAfterMs(httpError(429, 'Thu, 01 Jan 1970 00:00:10 GMT'), 0)).toBe(10000);
  });
  it('invalidates only successful business writes, not auth or import previews', () => {
    expect(isBusinessApiWrite('POST', '/api/v1/students')).toBe(true);
    expect(isBusinessApiWrite('PATCH', '/api/v1/students/1')).toBe(true);
    expect(isBusinessApiWrite('DELETE', '/api/v1/students/1')).toBe(true);
    expect(isBusinessApiWrite('post', '/api/v1/import/dat/confirm')).toBe(true);
    expect(isBusinessApiWrite('post', '/api/v1/import/dat/preview')).toBe(false);
    expect(isBusinessApiWrite('post', '/api/v1/auth/refresh')).toBe(false);
    expect(isBusinessApiWrite('get', '/api/v1/students')).toBe(false);
  });
  it('marks real lists, detail and dashboard stale while preserving demo and auth', async () => {
    const client = new QueryClient();
    const keys = [
      ['/api/v1/students', { page: 2 }], ['/api/v1/students/1'], ['/api/v1/dashboard/overview'],
      ['training', 'snapshot', 'demo'], ['/api/v1/auth/me'],
    ];
    for (const key of keys) client.setQueryData(key, 'cached');
    await invalidateBusinessQueries(client);
    expect(keys.map((key) => client.getQueryState(key)?.isInvalidated)).toEqual([true, true, true, false, false]);
    client.clear();
  });
});
