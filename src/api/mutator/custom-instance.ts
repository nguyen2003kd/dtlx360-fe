import type { AxiosRequestConfig } from 'axios';
import { apiClient, isPublicAuthRequest, publicApiClient } from '@/lib/axios';
import { toApiError } from '@/lib/api-error';
import axios from 'axios';

export const customInstance = async <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  const request = { ...config, ...options, signal: options?.signal ?? config.signal,
    headers: { ...config.headers, ...options?.headers } };
  const client = isPublicAuthRequest(request.url) ? publicApiClient : apiClient;
  try {
    const response = await client.request<T>(request);
    return response.data;
  } catch (error) {
    if (axios.isCancel(error)) throw error;
    throw toApiError(error);
  }
};