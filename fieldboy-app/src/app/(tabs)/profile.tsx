import { useState } from 'react';
import { LogOut } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { Facts } from '@/components/common/Facts';
import { LogoutDialog } from '@/components/common/LogoutDialog';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { UserAvatar } from '@/components/common/UserAvatar';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useAuthStore } from '@/store/authStore';

export default function ProfileScreen() {
  const { agent, lastPhone } = useAuthStore();
  const [isAsking, setIsAsking] = useState(false);
  const bottomSpace = useTabBarSpace();

  if (!agent) return null;
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomSpace }}>
        <Card className="gap-3 px-3">
          <View className="flex-row items-center gap-3">
            <UserAvatar name={agent.name} className="size-12" />
            <View className="flex-1 items-start gap-1">
              <Text numberOfLines={1} className="text-base font-semibold">
                {agent.name}
              </Text>
              <Badge variant="info">
                <Text>{agent.role}</Text>
              </Badge>
            </View>
          </View>
          <View className="border-t border-border pt-2.5">
            <Facts
              facts={[
                { label: 'ID', value: agent.id },
                { label: 'Mobile', value: lastPhone },
                { label: 'Vehicle', value: agent.vehicleNumber },
              ]}
            />
          </View>
        </Card>
        <Text className="px-1 text-xs text-muted-foreground">
          The office gets your location only while you are on duty.
        </Text>
        <Button variant="outline" onPress={() => setIsAsking(true)}>
          <Icon as={LogOut} size={16} className="text-destructive" />
          <Text className="text-destructive">Log out</Text>
        </Button>
      </ScrollView>
      <LogoutDialog isOpen={isAsking} onClose={() => setIsAsking(false)} />
    </View>
  );
}
