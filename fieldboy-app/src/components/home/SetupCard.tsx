import { BatteryWarning, Bell, Check, LocateFixed, MapPin, Satellite, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { SetupStep } from '@/services/phoneSetup';

const STEP_TEXT: Record<SetupStep, { icon: LucideIcon; title: string; text: string }> = {
  location: { icon: MapPin, title: 'Location', text: 'Needed to start the duty' },
  precise: { icon: LocateFixed, title: 'Precise location', text: 'Now the office sees only the area' },
  gps: { icon: Satellite, title: 'GPS is off', text: 'Turn on the location of the phone' },
  notifications: { icon: Bell, title: 'Notifications', text: 'So you hear of a new task or the siren' },
  battery: { icon: BatteryWarning, title: 'Battery saving', text: 'It can stop the location with the screen off' },
};

interface SetupCardProps {
  steps: SetupStep[];
  onFix: (step: SetupStep) => void;
}

/** What the phone still has to allow, each with its button; nothing when all is well. */
export function SetupCard({ steps, onFix }: SetupCardProps) {
  if (steps.length === 0) return null;
  return (
    <Card tone="orange" className="gap-2.5 px-3">
      <Text className="text-[13px] font-semibold">Allow this on your phone</Text>
      {steps.map((step) => {
        const { icon, title, text } = STEP_TEXT[step];
        return (
          <View key={step} className="flex-row items-center gap-2.5">
            <Icon as={icon} size={18} className="text-orange-700" />
            <View className="flex-1">
              <Text className="text-[13px] font-medium">{title}</Text>
              <Text className="text-xs text-muted-foreground">{text}</Text>
            </View>
            <Button icon={Check} variant="outline" size="sm" onPress={() => onFix(step)}>
              <Text>Allow</Text>
            </Button>
          </View>
        );
      })}
    </Card>
  );
}
