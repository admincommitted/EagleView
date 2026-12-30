import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { setOptions } from 'expo-splash-screen';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { GRADIENT } from '@/lib/theme';

// the size and colour of the still splash of app.json, so the change from it to this one is not seen
const LOGO_SIZE = 140;
const STILL_COLOUR = '#2B6DE7';

const HANDOVER_MS = 150;
const POP_MS = 220;
const LEAVE_MS = 230;
const LEAVE_AT_MS = HANDOVER_MS + POP_MS * 2;

setOptions({ duration: HANDOVER_MS, fade: true });

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: STILL_COLOUR },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE },
});

/** Goes on from the still splash of the phone: the logo pops once, then grows away over the app, which is ready below. */
export function OpeningSplash() {
  const [isOver, setIsOver] = useState(false);
  const gradient = useSharedValue(0);
  const scale = useSharedValue(1);
  const cover = useSharedValue(1);

  useEffect(() => {
    gradient.set(withTiming(1, { duration: HANDOVER_MS + POP_MS }));
    scale.set(
      withDelay(
        HANDOVER_MS,
        withSequence(
          withTiming(0.86, { duration: POP_MS, easing: Easing.out(Easing.quad) }),
          withTiming(1.06, { duration: POP_MS, easing: Easing.out(Easing.back(2)) }),
          withTiming(2.2, { duration: LEAVE_MS, easing: Easing.in(Easing.quad) }),
        ),
      ),
    );
    cover.set(withDelay(LEAVE_AT_MS, withTiming(0, { duration: LEAVE_MS })));
    const end = setTimeout(() => setIsOver(true), LEAVE_AT_MS + LEAVE_MS);
    return () => clearTimeout(end);
  }, [cover, gradient, scale]);

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.get() }));
  const gradientStyle = useAnimatedStyle(() => ({ opacity: gradient.get() }));
  const logoStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  if (isOver) return null;
  return (
    <Animated.View style={[styles.cover, coverStyle]}>
      <Animated.View style={[StyleSheet.absoluteFill, gradientStyle]}>
        <LinearGradient colors={GRADIENT.splash} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View style={logoStyle}>
        <Image source={require('@/assets/images/splash-icon.png')} style={styles.logo} accessible={false} />
      </Animated.View>
    </Animated.View>
  );
}
