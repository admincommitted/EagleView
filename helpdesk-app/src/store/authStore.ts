import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

export interface AuthUser {
  id: number;
  username: string;
  fullName: string | null;
  email: string | null;
  role: string;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  /** kept after logout, so the login screen can fill it in */
  lastUserId: string;
  login: (token: string, user: AuthUser, userId: string) => void;
  logout: () => void;
}

// The phone's encrypted storage. SecureStore does not exist on web, which is only used for development.
const phoneStorage: StateStorage = {
  getItem: (name) => SecureStore.getItem(name),
  setItem: (name, value) => SecureStore.setItem(name, value),
  removeItem: (name) => SecureStore.deleteItemAsync(name),
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      lastUserId: '',
      login: (token, user, userId) => set({ token, user, lastUserId: userId }),
      logout: () => set({ token: null, user: null }),
    }),
    {
      name: 'helpdesk-session',
      storage: createJSONStorage(() => (Platform.OS === 'web' ? localStorage : phoneStorage)),
    },
  ),
);

export const selectIsLoggedIn = (state: AuthState) => Boolean(state.token);
