import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { normalizeFieldName, toApiError, validationDetails } from './api-error';

/**
 * Map backend VALIDATION_FAILED details onto react-hook-form fields.
 * Returns the number of applied errors — 0 means nothing could be
 * attached (e.g. a non-validation error) and the caller should show
 * a form-level error instead.
 */
export function applyServerValidation<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  /** Optional rename map: normalized backend field → form field. */
  fieldMap?: Record<string, Path<T>>,
): number {
  if (toApiError(error).code !== 'VALIDATION_FAILED') return 0;
  let applied = 0;
  for (const detail of validationDetails(error)) {
    const normalized = normalizeFieldName(detail.field ?? '');
    const target = fieldMap?.[normalized] ?? (normalized as Path<T>);
    setError(target, { type: 'server', message: detail.message });
    applied++;
  }
  return applied;
}
