import { useState } from 'react';
import { isAxiosError } from 'axios';
import { AGENT_ROLES } from '@/constants/field';
import { errorMessage } from '@/services/axiosInstance';
import { fieldApi } from '@/services/fieldApi';
import { useAuthStore } from '@/store/authStore';

const PHONE_LENGTH = 10;
const MAX_CODE_LENGTH = 20;

const isNewNumber = (error: unknown) =>
  isAxiosError<{ needName?: boolean }>(error) && error.response?.data?.needName === true;

/** The phone registers once with the mobile number and the office code; a new number gives a name and role too. */
export function useLogin() {
  const saveLogin = useAuthStore((state) => state.login);
  const [phone, setPhone] = useState(() => useAuthStore.getState().lastPhone);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState(AGENT_ROLES[0]);
  const [asksName, setAsksName] = useState(false);
  const [error, setError] = useState(() => useAuthStore.getState().endedBecause);
  const [isBusy, setIsBusy] = useState(false);

  const missing = () => {
    if (phone.length !== PHONE_LENGTH) return `Enter your ${PHONE_LENGTH}-digit mobile number.`;
    if (!code) return 'Enter the office code. The office gives it to you.';
    return asksName && !name.trim() ? 'Enter your name.' : '';
  };

  const signIn = async () => {
    const problem = missing();
    setError(problem);
    if (problem) return;
    setIsBusy(true);
    try {
      const { token, agent } = await fieldApi.register({
        phone,
        code,
        ...(asksName && { name: name.trim(), role }),
      });
      saveLogin(token, agent, phone);
    } catch (failure) {
      if (isNewNumber(failure) && !asksName) setAsksName(true);
      else setError(errorMessage(failure));
    } finally {
      setIsBusy(false);
    }
  };

  return {
    phone,
    setPhone: (text: string) => {
      // a pasted number may bring +91 along
      setPhone(text.replace(/\D/g, '').slice(-PHONE_LENGTH));
      setAsksName(false);
    },
    code,
    setCode: (text: string) =>
      setCode(
        text
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, MAX_CODE_LENGTH),
      ),
    name,
    setName,
    role,
    setRole,
    asksName,
    error,
    isBusy,
    signIn,
  };
}

export type LoginForm = ReturnType<typeof useLogin>;
