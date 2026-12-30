import { useState } from 'react';
import { isAxiosError } from 'axios';
import { authApi } from '@/services/authApi';
import { errorMessage } from '@/services/axiosInstance';
import { useAuthStore, type AuthUser } from '@/store/authStore';

interface Notice {
  tone: 'error' | 'success';
  text: string;
}

const CODE_LENGTH = 6;

const mustLoginAgain = (error: unknown) =>
  isAxiosError<{ restart?: boolean }>(error) && error.response?.data?.restart === true;

// only what the app shows: the server also sends the whole profile, too big for the phone's secure storage
const userToKeep = ({ id, username, fullName, email, role }: AuthUser): AuthUser => ({
  id,
  username,
  fullName,
  email,
  role,
});

/** The login form: user ID and password, then the e-mailed code when the login comes from outside the office. */
export function useLogin() {
  const saveLogin = useAuthStore((state) => state.login);
  const [userId, setUserId] = useState(() => useAuthStore.getState().lastUserId);
  const [password, setPassword] = useState('');
  const [sentCode, setSentCode] = useState<{ otpId: string; sentTo: string } | null>(null);
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const showError = (text: string) => setNotice({ tone: 'error', text });

  const startAgain = () => {
    setSentCode(null);
    setCode('');
    setNotice(null);
  };

  const run = async (work: () => Promise<void>) => {
    setNotice(null);
    setIsBusy(true);
    try {
      await work();
    } catch (error) {
      if (mustLoginAgain(error)) startAgain();
      showError(errorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  const signIn = () => {
    const typedUserId = userId.trim();
    if (!typedUserId || !password) return showError('Enter your User ID and password.');
    return run(async () => {
      const answer = await authApi.login(typedUserId, password);
      if (answer.otpRequired) setSentCode({ otpId: answer.otpId, sentTo: answer.sentTo });
      else saveLogin(answer.token, userToKeep(answer.user), typedUserId);
    });
  };

  const verifyCode = () => {
    if (!sentCode) return;
    if (code.length !== CODE_LENGTH) return showError(`Enter the ${CODE_LENGTH}-digit code.`);
    return run(async () => {
      const answer = await authApi.loginWithCode(sentCode.otpId, code);
      saveLogin(answer.token, userToKeep(answer.user), userId.trim());
    });
  };

  const forgotPassword = () => {
    const typedUserId = userId.trim();
    if (!typedUserId) return showError('Enter your User ID first, then press Forgot password.');
    return run(async () => {
      const { message } = await authApi.forgotPassword(typedUserId);
      setNotice({ tone: 'success', text: message });
    });
  };

  return {
    userId,
    setUserId,
    password,
    setPassword,
    code,
    setCode: (text: string) => setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH)),
    codeSentTo: sentCode?.sentTo ?? null,
    notice,
    isBusy,
    signIn,
    verifyCode,
    forgotPassword,
    startAgain,
  };
}

export type LoginForm = ReturnType<typeof useLogin>;
