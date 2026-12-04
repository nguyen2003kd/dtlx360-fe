import axios from 'axios';
import { appConfig } from '@/configs/base';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
export const apiClient = axios.create({ baseURL: appConfig.apiBaseUrl, timeout: 30000 });
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().session?.accessToken;
  if (token) config.headers.set('Authorization', 'Bearer ' + token);
  return config;
});
apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      useAuthStore.getState().session
    ) {
      useAuthStore.getState().resetStore();
      queryClient.clear();
    }
    return Promise.reject(error);
  },
);
