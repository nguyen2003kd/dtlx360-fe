import type { AxiosRequestConfig } from 'axios';
import { apiClient } from '@/lib/axios';
export const customInstance = async <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig,
): Promise<T> => {
  const response = await apiClient.request<T>({ ...config, ...options });
  return response.data;
};
