import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Runs `action` now, at each interval while the app is in front, and when the app comes back to the front. */
export function usePolling(action: () => Promise<void>, intervalMs: number) {
  useEffect(() => {
    const runInFront = () => {
      if (AppState.currentState === 'active') void action();
    };
    void action();
    const timer = setInterval(runInFront, intervalMs);
    const subscription = AppState.addEventListener('change', runInFront);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [action, intervalMs]);
}
