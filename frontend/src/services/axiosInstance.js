import axios from 'axios';
import { endSession, getToken, redirectToLogin } from './session';

export const API_BASE_URL = '/api';

// Branch and financial year picked in the top bar (store/workspaceStore keeps them on window.__acctx).
export const branchHeaders = () => {
  const { branch, fyId } = window.__acctx || {};
  return {
    ...(branch && { 'X-Branch': branch }),
    ...(fyId && { 'X-FY': String(fyId) }),
  };
};

export const authHeaders = () => {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const axiosInstance = axios.create({ baseURL: API_BASE_URL });

// a GET (reading data) that has no answer after 2 minutes fails with a message instead of leaving the screen loading
// for ever (the database gives up after the same time); saves, uploads and filings keep no limit
const READ_TIMEOUT_MS = 120000;

axiosInstance.interceptors.request.use((config) => {
  Object.assign(config.headers, authHeaders(), branchHeaders());
  if (String(config.method || 'get').toLowerCase() === 'get' && !config.timeout) config.timeout = READ_TIMEOUT_MS;
  return config;
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLoginCall = error.config?.url?.startsWith('/auth/login');
    if (error.response?.status === 401 && !isLoginCall) {
      endSession();
      redirectToLogin();
    }
    return Promise.reject(error);
  }
);

// The server's own message ({ error } or { message }) when it sent one, else the network / axios text.
export const errorMessage = (error) =>
  error.response?.data?.error ||
  error.response?.data?.message ||
  (error.code === 'ECONNABORTED' ? 'The server did not answer in time - please try again' : error.message);

export default axiosInstance;
