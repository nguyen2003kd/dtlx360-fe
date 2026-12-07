import type { AxiosRequestConfig } from 'axios';
import { apiClient } from '@/lib/axios';
import { toApiError } from '@/lib/api-error';

// Orval mutator: returns the raw `{data, meta}` envelope (matching the
// generated response types) and always rejects with a normalised
// ApiError. `options.signal` wires TanStack Query cancellation; do not
// set a default JSON Content-Type — multipart uploads carry their own.
export const customInstance = async <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  try {
    const response = await apiClient.request<T>({
      ...config,
      ...options,
      signal: options?.signal ?? config.signal,
      headers: { ...config.headers, ...options?.headers },
    });
    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
};
