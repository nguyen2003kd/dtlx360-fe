import { describe, expect, it, vi } from 'vitest';
import { applyServerValidation } from '@/lib/api-validation';
import { ApiError } from '@/lib/api-error';

interface FormShape {
  username: string;
  linked_entity_id: string;
  root?: string;
}

function makeSetError() {
  const calls: { field: string; message: string }[] = [];
  const setError = vi.fn((field: string, opts: { message: string }) => {
    calls.push({ field, message: opts.message });
  });
  return { setError, calls };
}

describe('applyServerValidation', () => {
  it('maps array-style details onto their fields', () => {
    const err = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: [
        { field: 'Username', message: 'is required' },
        { field: 'LinkedEntityID', message: 'must exist' },
      ],
    });
    const { setError, calls } = makeSetError();
    const applied = applyServerValidation<FormShape>(err, setError as never);
    expect(applied).toBe(2);
    expect(calls).toEqual([
      { field: 'username', message: 'is required' },
      { field: 'linked_entity_id', message: 'must exist' },
    ]);
  });

  it('maps object-map details (role/linked_entity business validation)', () => {
    const err = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: { linked_entity_id: 'is required for scoped role' },
    });
    const { setError, calls } = makeSetError();
    const applied = applyServerValidation<FormShape>(err, setError as never);
    expect(applied).toBe(1);
    expect(calls[0]).toEqual({
      field: 'linked_entity_id',
      message: 'is required for scoped role',
    });
  });

  it('honours fieldMap renames', () => {
    const err = new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: [{ field: 'plate', message: 'bad' }],
    });
    const { setError, calls } = makeSetError();
    applyServerValidation<FormShape>(err, setError as never, { plate: 'username' });
    expect(calls[0].field).toBe('username');
  });

  it('returns 0 for non-validation errors so callers show a form-level error', () => {
    const err = new ApiError({ status: 409, code: 'CONFLICT', message: 'duplicate' });
    const { setError } = makeSetError();
    expect(applyServerValidation<FormShape>(err, setError as never)).toBe(0);
    expect(setError).not.toHaveBeenCalled();
  });
});