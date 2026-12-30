import { useState } from 'react';
import { authApi } from '@/services/authApi';
import { useAuthStore } from '@/store/authStore';

export function useLogout() {
  const clearLogin = useAuthStore((state) => state.logout);
  const [isLeaving, setIsLeaving] = useState(false);

  const logout = async () => {
    setIsLeaving(true);
    try {
      await authApi.logout();
    } catch {
      // the server could not be reached: the login still ends on this phone
    } finally {
      clearLogin();
    }
  };

  return { logout, isLeaving };
}
