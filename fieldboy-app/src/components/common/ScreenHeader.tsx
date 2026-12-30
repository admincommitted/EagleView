import type { ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { ArrowLeft, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { GRADIENT } from '@/lib/theme';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

interface ScreenHeaderProps {
  title: string;
  /** an arrow back to the page before */
  showBack?: boolean;
  right?: ReactNode;
  /** a second row, such as the search box */
  children?: ReactNode;
}

export function ScreenHeader({ title, showBack = false, right, children }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={GRADIENT.header} style={{ paddingTop: insets.top }}>
      <StatusBar style="light" />
      <View className="gap-2 px-3 pb-3 pt-1">
        <View className="h-10 flex-row items-center gap-1">
          {showBack && <HeaderButton icon={ArrowLeft} label="Back" onPress={goBack} />}
          <Text role="heading" numberOfLines={1} className="flex-1 text-lg font-semibold text-white">
            {title}
          </Text>
          {right}
        </View>
        {children}
      </View>
    </LinearGradient>
  );
}

interface HeaderButtonProps {
  icon: LucideIcon;
  /** what the button does, read out by the phone's screen reader */
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

export function HeaderButton({ icon, label, onPress, disabled }: HeaderButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="active:bg-white/20"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      disabled={disabled}
    >
      <Icon as={icon} size={20} className="text-white" />
    </Button>
  );
}
