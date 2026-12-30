import { useAction } from '@/hooks/useAction';
import { endDuty } from '@/services/duty';
import { useAuthStore } from '@/store/authStore';

export function useLogout() {
  const clearLogin = useAuthStore((state) => state.logout);
  const { isBusy, run } = useAction();

  const logout = async () => {
    await run(endDuty);
    clearLogin();
  };

  return { logout, isLeaving: isBusy };
}
