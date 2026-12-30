import { getCurrentPositionAsync } from 'expo-location';
import { PING_EVERY_MS } from '@/constants/field';
import { recordLocations } from './pingSender';

let timer: ReturnType<typeof setInterval> | null = null;

const recordCurrent = async () => {
  try {
    await recordLocations([await getCurrentPositionAsync()]);
  } catch (error) {
    console.warn('No location:', error);
  }
};

/** Only while the page is open: the web version is for development. */
export async function startUpdates() {
  timer ??= setInterval(recordCurrent, PING_EVERY_MS);
  void recordCurrent();
}

export const hasUpdates = async () => timer !== null;

export async function stopUpdates() {
  if (timer) clearInterval(timer);
  timer = null;
}
