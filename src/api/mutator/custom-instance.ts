import type { AxiosRequestConfig } from 'axios';
import { apiClient } from '@/lib/axios';
import { toApiError } from '@/lib/api-error';
import { beginActionProgress, endActionProgress } from '@/lib/action-progress';

// Orval mutator: returns the raw `{data, meta}` envelope (matching the
// generated response types) and always rejects with a normalised
// ApiError. `options.signal` wires TanStack Query cancellation; do not
// set a default JSON Content-Type — multipart uploads carry their own.
export const customInstance = async <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  const request = {
    ...config,
    ...options,
    signal: options?.signal ?? config.signal,
    headers: { ...config.headers, ...options?.headers },
  };
  const progress = /^(POST|PUT|PATCH|DELETE)$/i.test(request.method ?? '') &&
    !/\/auth\//.test(request.url ?? '')
    ? beginActionProgress()
    : undefined;
  try {
    const response = await apiClient.request<T>(request);
    return response.data;
  } catch (error) {
    throw toApiError(error);
  } finally {
    endActionProgress(progress);
  }
};