import type { ReactNode } from 'react';
import { X } from 'lucide-react-native';
import { Modal, Pressable, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useBottomInset } from '@/hooks/useBottomInset';
import { cn } from '@/lib/utils';

interface BottomSheetProps {
  title: string;
  onClose: () => void;
  /** the height of the sheet; without it the sheet is as high as what is in it */
  className?: string;
  children: ReactNode;
}

/** A sheet from the bottom over the darkened page. */
export function BottomSheet({ title, onClose, className, children }: BottomSheetProps) {
  const bottomInset = useBottomInset();
  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <Pressable accessibilityLabel="Close" className="flex-1" onPress={onClose} />
        <View className={cn('rounded-t-[20px] bg-background', className)} style={{ paddingBottom: bottomInset }}>
          <View className="flex-row items-center justify-between px-3 pt-3">
            <Text role="heading" numberOfLines={1} className="flex-1 text-base font-semibold">
              {title}
            </Text>
            <Button variant="ghost" size="icon" accessibilityLabel={`Close: ${title}`} onPress={onClose}>
              <Icon as={X} size={18} />
            </Button>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}
