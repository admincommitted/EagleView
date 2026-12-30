import axios, { isAxiosError } from 'axios';
import { useAuthStore } from '@/store/authStore';
import { findServer, forgetServer } from './serverAddress';

const API_PATH = '/api';
const LOGIN_PATH = '/auth/login';
const REQUEST_TIMEOUT_MS = 30000;

const axiosInstance = axios.create({ timeout: REQUEST_TIMEOUT_MS });

axiosInstance.interceptors.request.use(async (config) => {
  config.baseURL = (await findServer()) + API_PATH;
  const { token } = useAuthStore.getState();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isAxiosError(error) && !error.response) forgetServer();
    const isExpiredLogin =
      isAxiosError(error) && error.response?.status === 401 && !error.config?.url?.startsWith(LOGIN_PATH);
    if (isExpiredLogin) useAuthStore.getState().logout();
    return Promise.reject(error);
  },
);

/** The server's own message ({ error } or { message }) when it sent one, else what went wrong on the way. */
export function errorMessage(error: unknown): string {
  if (isAxiosError<{ error?: string; message?: string }>(error)) {
    if (!error.response) return 'Cannot reach the EagleView server. Check the internet of this phone.';
    return error.response.data?.error || error.response.data?.message || error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}

export default axiosInstance;
