import { CircleCheck, Clock } from 'lucide-react-native';
import { View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { exactTime } from '@/lib/times';
import type { Ping } from '@/types/field';

export function PingRow({ ping }: { ping: Ping }) {
  return (
    <View className="flex-row items-center gap-3 border-b border-border bg-card px-3 py-2">
      <Icon
        as={ping.isSent ? CircleCheck : Clock}
        size={16}
        className={ping.isSent ? 'text-green-600' : 'text-orange-600'}
      />
      <Text className="flex-1 text-[13px] font-medium">{exactTime(ping.recordedAt)}</Text>
      <Text className="text-xs text-muted-foreground">{Math.round(ping.speed)} km/h</Text>
      <Text className="w-14 text-right text-xs text-muted-foreground">{ping.isSent ? 'Sent' : 'Waiting'}</Text>
    </View>
  );
}
