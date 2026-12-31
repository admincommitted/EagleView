import axios, { isAxiosError } from 'axios';
import { useAuthStore } from '@/store/authStore';
import { findServer, forgetServer } from './serverAddress';

const API_PATH = '/api/field-tracking';
const TOKEN_HEADER = 'X-Field-Token';
const REQUEST_TIMEOUT_MS = 20000;

const axiosInstance = axios.create({ timeout: REQUEST_TIMEOUT_MS });

axiosInstance.interceptors.request.use(async (config) => {
  config.baseURL = (await findServer()) + API_PATH;
  const { token } = useAuthStore.getState();
  if (token) config.headers.set(TOKEN_HEADER, token);
  return config;
});

/** The office has ended this login: the login screen opens and says why. */
export const isLoginEnded = (error: unknown) => isAxiosError(error) && error.response?.status === 401;

/** No answer at all: no internet, or the server is down. */
export const isUnreachable = (error: unknown) => isAxiosError(error) && !error.response;

const TRY_AGAIN_STATUSES = [401, 408, 429];

/** The server understood the call and does not take it, so sending it again is of no use. */
export const isRefused = (error: unknown) => {
  const status = isAxiosError(error) ? (error.response?.status ?? 0) : 0;
  return status >= 400 && status < 500 && !TRY_AGAIN_STATUSES.includes(status);
};

/** The server's own message when it sent one, else what went wrong on the way. */
export function errorMessage(error: unknown): string {
  if (isAxiosError<{ error?: string; message?: string }>(error)) {
    if (!error.response) return 'Cannot reach the office. Check the internet of this phone.';
    return error.response.data?.error || error.response.data?.message || error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isAxiosError(error) && !error.response) forgetServer();
    if (isAxiosError(error) && error.response?.status === 401) {
      const { token, logout } = useAuthStore.getState();
      // a late answer to an older login must not end the present one
      if (token && error.config?.headers.get(TOKEN_HEADER) === token) logout(errorMessage(error));
    }
    return Promise.reject(error);
  },
);

export default axiosInstance;
