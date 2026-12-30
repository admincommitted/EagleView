import type { ReactNode } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';

/** A page with fields: it ends where the keyboard starts, so its button stays in sight while typing. */
export function FormPage({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View className="flex-1 bg-background">{children}</View>
    </KeyboardAvoidingView>
  );
}
