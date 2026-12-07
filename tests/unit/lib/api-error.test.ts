import { describe, expect, it } from 'vitest';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { ApiError, normalizeFieldName, toApiError, validationDetails } from '@/lib/api-error';

function axiosErr(status: number, body?: unknown, headers: Record<string, string> = {}) {
  const err = new AxiosError('Request failed with status code ' + status);
  err.config = { headers: {} } as InternalAxiosRequestConfig;
  err.response = { status, data: body, headers, statusText: '', config: err.config };
  return err;
}

describe('toApiError', () => {
  it('passes ApiError through unchanged', () => {
    const err = new ApiError({ code: 'CONFLICT', message: 'x' });
    expect(toApiError(err)).toBe(err);
  });

  it('unwraps the backend error envelope with request_id', () => {
    const err = axiosErr(409, {
      error: {
        code: 'CONFLICT',
        message: 'duplicate plate',
        request_id: '11111111-2222-3333-4444-555555555555',
      },
    });
    const api = toApiError(err);
    expect(api.status).toBe(409);
    expect(api.code).toBe('CONFLICT');
    expect(api.message).toBe('duplicate plate');
    expect(api.requestId).toBe('11111111-2222-3333-4444-555555555555');
  });

  it('falls back to the X-Request-ID header and status map', () => {
    const err = axiosErr(403, { unexpected: true }, { 'x-request-id': 'rid-1' });
    const api = toApiError(err);
    expect(api.code).toBe('FORBIDDEN');
    expect(api.requestId).toBe('rid-1');
  });

  it('classifies network and timeout failures', () => {
    const net = new AxiosError('Network Error');
    expect(toApiError(net).code).toBe('NETWORK_ERROR');
    const timeout = new AxiosError('timeout', 'ECONNABORTED');
    expect(toApiError(timeout).code).toBe('TIMEOUT');
    expect(toApiError(timeout).isTimeout).toBe(true);
  });

  it('extracts field-level validation details', () => {
    const err = axiosErr(400, {
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed',
        details: [{ field: 'Username', message: 'is required' }],
        request_id: 'r',
      },
    });
    expect(validationDetails(err)).toEqual([{ field: 'Username', message: 'is required' }]);
  });

  it('extracts object-map validation details (business validation)', () => {
    const err = axiosErr(400, {
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Role requires a linked entity',
        details: { linked_entity_id: 'required for role TEACHER' },
        request_id: 'r',
      },
    });
    expect(validationDetails(err)).toEqual([
      { field: 'linked_entity_id', message: 'required for role TEACHER' },
    ]);
  });
});

describe('normalizeFieldName', () => {
  it.each([
    ['Username', 'username'],
    ['current_password', 'current_password'],
    ['NewPassword', 'new_password'],
    ['Current Password', 'current_password'],
  ])('maps %s -> %s', (from, to) => expect(normalizeFieldName(from)).toBe(to));
});