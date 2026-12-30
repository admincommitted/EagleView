import { useState } from 'react';
import { BatteryMedium, Crosshair, Gauge, Play, Send, Square, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ToneBadge } from '@/components/common/ToneBadge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useAction } from '@/hooks/useAction';
import { clockTime, exactTime } from '@/lib/times';
import { endDuty, startDuty } from '@/services/duty';
import { useDutyStore } from '@/store/dutyStore';

interface DutyCardProps {
  /** after the duty was started or refused: the phone may have been asked for its rights */
  onAsked: () => void;
}

/** The one switch of the app: on duty the location goes to the office, off duty nothing does. */
export function DutyCard({ onAsked }: DutyCardProps) {
  const { isOnDuty, startedAt, lastPosition, lastSentAt } = useDutyStore();
  const { isBusy, run } = useAction();
  const [isAsking, setIsAsking] = useState(false);

  const start = async () => {
    await run(startDuty);
    onAsked();
  };

  const end = async () => {
    await run(endDuty);
    setIsAsking(false);
  };

  return (
    <Card tone={isOnDuty ? 'green' : 'grey'} className="gap-3 px-3">
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-1">
          <Text className="text-base font-semibold">{isOnDuty ? 'You are on duty' : 'You are off duty'}</Text>
          <Text className="text-xs text-muted-foreground">
            {isOnDuty && startedAt
              ? `Since ${clockTime(startedAt)}, also with the screen off`
              : 'The office does not get your location'}
          </Text>
        </View>
        <ToneBadge tone={isOnDuty ? 'green' : 'grey'} text={isOnDuty ? 'On duty' : 'Off duty'} />
      </View>
      {isOnDuty && (
        <View className="flex-row flex-wrap gap-y-2">
          <Reading icon={Send} label="Last sent" value={lastSentAt && exactTime(lastSentAt)} />
          <Reading
            icon={Crosshair}
            label="GPS within"
            value={lastPosition?.accuracy != null && `${Math.round(lastPosition.accuracy)} m`}
          />
          <Reading icon={Gauge} label="Speed" value={lastPosition && `${Math.round(lastPosition.speed)} km/h`} />
          <Reading
            icon={BatteryMedium}
            label="Battery"
            value={lastPosition?.battery != null && `${lastPosition.battery}%`}
          />
        </View>
      )}
      {isOnDuty ? (
        <Button icon={Square} variant="destructive" onPress={() => setIsAsking(true)}>
          <Text>End duty</Text>
        </Button>
      ) : (
        <Button icon={Play} isLoading={isBusy} onPress={start}>
          <Text>Start duty</Text>
        </Button>
      )}
      <ConfirmDialog
        isOpen={isAsking}
        title="End duty?"
        text="Your location stops going to the office."
        confirmLabel="End duty"
        confirmIcon={Square}
        isBusy={isBusy}
        onConfirm={end}
        onCancel={() => setIsAsking(false)}
      />
    </Card>
  );
}

function Reading({ icon, label, value }: { icon: LucideIcon; label: string; value: string | false | null }) {
  return (
    <View className="w-1/2 flex-row items-center gap-2">
      <Icon as={icon} size={16} className="text-muted-foreground" />
      <View>
        <Text className="text-[11px] text-muted-foreground">{label}</Text>
        <Text className="text-[13px] font-semibold">{value || '-'}</Text>
      </View>
    </View>
  );
}
