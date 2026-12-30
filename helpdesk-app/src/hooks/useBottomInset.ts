import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

/** Space for the phone's own bar at the bottom. Never the keyboard, which some Android phones add to it. */
export function useBottomInset() {
  const { bottom } = useSafeAreaInsets();
  return Math.min(bottom, initialWindowMetrics?.insets.bottom ?? bottom);
}
