import type { AuthUser } from '@/store/authStore';
import type { ModuleRight } from '@/types/purchase';
import axiosInstance from './axiosInstance';

interface LoggedInAnswer {
  otpRequired?: false;
  token: string;
  user: AuthUser;
}

/** A login from outside the office: the server has e-mailed a 6-digit code. */
interface CodeSentAnswer {
  otpRequired: true;
  otpId: string;
  sentTo: string;
}

const postData = async <Answer>(url: string, body?: object) => (await axiosInstance.post<Answer>(url, body)).data;

export const authApi = {
  login: (username: string, password: string) =>
    postData<LoggedInAnswer | CodeSentAnswer>('/auth/login', { username, password }),
  loginWithCode: (otpId: string, code: string) => postData<LoggedInAnswer>('/auth/login/otp', { otpId, code }),
  forgotPassword: (userId: string) => postData<{ message: string }>('/auth/forgot-password', { userId }),
  /** the user's rights from User Management; null = not restricted */
  myRights: async () =>
    (await axiosInstance.get<{ role: string; permissions: ModuleRight[] | null }>('/users/my-permissions')).data,
  logout: () => postData<{ message: string }>('/auth/logout'),
};
