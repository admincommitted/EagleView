import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { AppIconName } from '@/constants/appIcons';
import { TONES, type Tone } from '@/constants/tones';
import { cn } from '@/lib/utils';
import { AppIcon } from './AppIcon';

interface MenuRowProps {
  icon: AppIconName;
  /** the colour behind the icon */
  tone: Tone;
  title: string;
  text: string;
  onPress: () => void;
}

/** A line of a menu card that opens another page. */
export function MenuRow({ icon, tone, title, text, onPress }: MenuRowProps) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={title}
      onPress={onPress}
      className="flex-row items-center gap-3 px-3 py-2 active:bg-accent"
    >
      <View className={cn('rounded-xl p-1.5', TONES[tone].tint)}>
        <AppIcon name={icon} size={28} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold">{title}</Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {text}
        </Text>
      </View>
      <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
    </Pressable>
  );
}
