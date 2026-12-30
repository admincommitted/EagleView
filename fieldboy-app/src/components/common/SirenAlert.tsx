import { useEffect } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { Check, Siren } from 'lucide-react-native';
import { Modal, Vibration, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clockTime } from '@/lib/times';
import { clearAlerts } from '@/services/alerts';
import { useWorkStore } from '@/store/workStore';
import type { Siren as SirenCall } from '@/types/field';

const BUZZ = [0, 800, 400];

/** The urgent call of the office: over everything, loud, until the field boy has seen it. */
export function SirenAlert() {
  const siren = useWorkStore((state) => state.siren);
  return siren && <SirenScreen siren={siren} />;
}

function SirenScreen({ siren }: { siren: SirenCall }) {
  const setSiren = useWorkStore((state) => state.setSiren);
  const player = useAudioPlayer(require('@/assets/sounds/siren.wav'));

  useEffect(() => {
    const ring = async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true });
      } finally {
        player.loop = true;
        player.play();
      }
    };
    void ring();
    Vibration.vibrate(BUZZ, true);
    return () => Vibration.cancel();
  }, [player]);

  const markSeen = () => {
    setSiren(null);
    void clearAlerts();
  };

  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={markSeen}>
      <View role="alert" className="flex-1 items-center justify-center gap-4 bg-red-600 p-6">
        <View className="rounded-full bg-white/20 p-5">
          <Icon as={Siren} size={56} className="text-white" />
        </View>
        <View className="items-center gap-1">
          <Text className="text-xl font-bold text-white">The office is calling you</Text>
          <Text className="text-[13px] text-white/90">{clockTime(siren.receivedAt)}</Text>
        </View>
        <Text className="max-w-sm text-center text-base font-semibold text-white">{siren.message}</Text>
        <Button icon={Check} variant="outline" size="lg" onPress={markSeen}>
          <Text>I have seen it</Text>
        </Button>
      </View>
    </Modal>
  );
}
