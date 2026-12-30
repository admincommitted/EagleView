import { Image } from 'expo-image';
import { APP_ICONS, type AppIconName } from '@/constants/appIcons';

/** One of the app's own coloured icons. The text beside it says what it is, so screen readers skip it. */
export function AppIcon({ name, size }: { name: AppIconName; size: number }) {
  return (
    <Image source={APP_ICONS[name]} style={{ width: size, height: size }} contentFit="contain" accessible={false} />
  );
}
