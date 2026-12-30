import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { phoneStorage } from '@/lib/phoneStorage';
import type { Agent } from '@/types/field';

interface AuthState {
  /** this phone's own key: it works until the office disconnects the phone or the number registers on another one */
  token: string | null;
  agent: Agent | null;
  /** kept after logout, so the login screen can fill it in */
  lastPhone: string;
  /** why the login ended, when it was not the field boy himself */
  endedBecause: string;
  login: (token: string, agent: Agent, phone: string) => void;
  logout: (reason?: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      agent: null,
      lastPhone: '',
      endedBecause: '',
      login: (token, agent, phone) => set({ token, agent, lastPhone: phone, endedBecause: '' }),
      logout: (reason = '') => set({ token: null, agent: null, endedBecause: reason }),
    }),
    { name: 'field-session', storage: phoneStorage() },
  ),
);

export const selectIsLoggedIn = (state: AuthState) => Boolean(state.token);
