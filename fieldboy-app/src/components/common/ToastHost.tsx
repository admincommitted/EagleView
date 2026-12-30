import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore } from '@/store/toastStore';
import { Notice } from './Notice';

const SHOWN_MS = 3500;

/** Shows the last message of showToast() over any page, for a few seconds. */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const { toast, hide } = useToastStore();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  if (!toast) return null;
  return (
    <View pointerEvents="none" className="absolute inset-x-4 items-center" style={{ top: insets.top + 8 }}>
      <View className="max-w-md rounded-lg bg-card shadow-lg shadow-black/30">
        <Notice tone={toast.tone}>{toast.text}</Notice>
      </View>
    </View>
  );
}
