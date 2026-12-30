import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';

const secureStorage: StateStorage = {
  getItem: (name) => SecureStore.getItem(name),
  setItem: (name, value) => SecureStore.setItem(name, value),
  removeItem: (name) => SecureStore.deleteItemAsync(name),
};

/** The phone's encrypted storage for the stores. SecureStore does not exist on web, which is only for development. */
export const phoneStorage = <State>() =>
  createJSONStorage<State>(() => (Platform.OS === 'web' ? localStorage : secureStorage));
