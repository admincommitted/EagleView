import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { AppIconName } from '@/constants/appIcons';
import { AppIcon } from './AppIcon';

export type EmptyIcon = LucideIcon | AppIconName;

/** Said in the place of a list that has nothing in it. */
export function EmptyMessage({ icon, text }: { icon: EmptyIcon; text: string }) {
  return (
    <View className="items-center gap-2 p-8">
      {typeof icon === 'string' ? (
        <AppIcon name={icon} size={64} />
      ) : (
        <View className="rounded-full bg-secondary p-3">
          <Icon as={icon} size={24} className="text-secondary-foreground" />
        </View>
      )}
      <Text className="text-center text-[13px] text-muted-foreground">{text}</Text>
    </View>
  );
}
