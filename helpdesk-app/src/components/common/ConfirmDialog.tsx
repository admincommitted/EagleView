import { useCallback, useEffect, useId, type ReactNode } from 'react';
import { Portal } from '@rn-primitives/portal';
import { BlurView } from 'expo-blur';
import { X, type LucideIcon } from 'lucide-react-native';
import { Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useBackClose } from '@/hooks/useBackClose';
import { pagesRef } from '@/lib/blurTarget';

const BLUR = 20;
const OPEN_MS = 160;

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  confirmIcon: LucideIcon;
  /** red unless told otherwise */
  confirmVariant?: ButtonProps['variant'];
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** what is asked besides yes or no, such as a note */
  children?: ReactNode;
}

/** Asks before something is done, over the lightly blurred page. */
export function ConfirmDialog({ isOpen, ...dialog }: ConfirmDialogProps) {
  const name = useId();
  if (!isOpen) return null;
  // not React Native's Modal: that is a window of its own, from which Android cannot blur the page
  return (
    <Portal name={name}>
      <DialogOverlay {...dialog} />
    </Portal>
  );
}

function DialogOverlay({
  title,
  text,
  confirmLabel,
  confirmIcon,
  confirmVariant = 'destructive',
  isBusy = false,
  onConfirm,
  onCancel,
  children,
}: Omit<ConfirmDialogProps, 'isOpen'>) {
  useEffect(() => {
    Keyboard.dismiss();
  }, []);

  useBackClose(
    useCallback(() => {
      if (!isBusy) onCancel();
    }, [isBusy, onCancel]),
  );

  return (
    <View accessibilityViewIsModal style={StyleSheet.absoluteFill}>
      <BlurView
        blurTarget={pagesRef}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={BLUR}
        tint="dark"
        style={StyleSheet.absoluteFill}
      />
      <Pressable
        accessibilityLabel="Close"
        disabled={isBusy}
        onPress={onCancel}
        className="bg-black/10"
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1 }}>
        <View pointerEvents="box-none" className="flex-1 items-center justify-center p-6">
          <Animated.View entering={FadeInDown.duration(OPEN_MS)} style={{ width: '100%', maxWidth: 384 }}>
            <Card className="w-full gap-1.5 p-4">
              <Text role="heading" className="text-base font-semibold">
                {title}
              </Text>
              <Text className="text-[13px] text-muted-foreground">{text}</Text>
              {children && <View className="pt-1.5">{children}</View>}
              <View className="flex-row justify-end gap-2 pt-2">
                <Button icon={X} variant="outline" size="sm" disabled={isBusy} onPress={onCancel}>
                  <Text>Cancel</Text>
                </Button>
                <Button icon={confirmIcon} variant={confirmVariant} size="sm" isLoading={isBusy} onPress={onConfirm}>
                  <Text>{confirmLabel}</Text>
                </Button>
              </View>
            </Card>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
