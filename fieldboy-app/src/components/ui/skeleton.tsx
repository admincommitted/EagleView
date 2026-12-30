import { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const PULSE_MS = 700;
const DIMMEST = 0.45;

/** A grey block in the place of a text or picture that is still loading. */
function Skeleton({ className, ...props }: React.ComponentProps<typeof View>) {
  return <View className={cn('h-3 rounded-md bg-border', className)} {...props} />;
}

/** Makes all the blocks inside pulse together, with one animation. */
function SkeletonGroup({ label, children }: { label: string; children: React.ReactNode }) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.set(withRepeat(withTiming(DIMMEST, { duration: PULSE_MS }), -1, true));
  }, [opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View accessible accessibilityLabel={label} accessibilityState={{ busy: true }} style={pulse}>
      {children}
    </Animated.View>
  );
}

export { Skeleton, SkeletonGroup };
