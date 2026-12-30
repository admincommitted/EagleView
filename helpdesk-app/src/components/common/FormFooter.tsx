import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';

const PADDING = 12;

interface FormFooterProps {
  children: ReactNode;
  /** what is still wrong; a field with its own message may be scrolled out of sight */
  error?: string;
}

/** The save button's place at the bottom of a FormPage, right above the keyboard while typing. */
export function FormFooter({ children, error }: FormFooterProps) {
  const bottomInset = useBottomInset();
  const isTyping = useKeyboardHeight() > 0;
  return (
    <View
      className="border-t border-border bg-card px-3"
      style={{ paddingTop: isTyping ? 8 : PADDING, paddingBottom: isTyping ? 8 : bottomInset + PADDING }}
    >
      {Boolean(error) && <Text className="pb-2 text-xs text-destructive">{error}</Text>}
      {children}
    </View>
  );
}
