import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useWorkStore } from '@/store/workStore';

/** Whether a task or the siren of the office can reach this phone now. */
export function ConnectionBadge() {
  const isConnected = useWorkStore((state) => state.isConnected);
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1">
      <View className={cn('size-2 rounded-full', isConnected ? 'bg-green-300' : 'bg-orange-300')} />
      <Text className="text-xs font-medium text-white">{isConnected ? 'Connected' : 'Connecting'}</Text>
    </View>
  );
}
