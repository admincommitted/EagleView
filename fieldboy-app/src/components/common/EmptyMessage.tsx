import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';

/** Said in the place of something that is not there. */
export function EmptyMessage({ icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View className="items-center gap-2 p-6">
      <View className="rounded-full bg-secondary p-3">
        <Icon as={icon} size={24} className="text-secondary-foreground" />
      </View>
      <Text className="text-center text-[13px] text-muted-foreground">{text}</Text>
    </View>
  );
}
