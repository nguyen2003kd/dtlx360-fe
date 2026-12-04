import type { AxiosError, AxiosRequestConfig } from 'axios';
import { apiClient, isPublicAuthRequest, publicApiClient } from '@/lib/axios';

export type ErrorType<T> = AxiosError<T>;

export const customInstance = async <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  const request = { ...config, ...options };
  const client = isPublicAuthRequest(request.url) ? publicApiClient : apiClient;
  const response = await client.request<T>(request);
  return response.data;
};
