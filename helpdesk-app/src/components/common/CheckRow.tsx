import type { ReactNode } from 'react';
import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

interface CheckRowProps {
  name: string;
  detail?: string;
  /** before the name, such as the round picture of a person */
  leading?: ReactNode;
  isChosen: boolean;
  onPress: () => void;
}

/** A row of a list in which several can be ticked. */
export function CheckRow({ name, detail, leading, isChosen, onPress }: CheckRowProps) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={isChosen}
      accessibilityLabel={name}
      onPress={onPress}
      className="flex-row items-center gap-2.5 border-b border-border px-3 py-2 active:bg-accent"
    >
      {leading}
      <View className="flex-1">
        <Text numberOfLines={1} className="text-sm font-medium">
          {name}
        </Text>
        {Boolean(detail) && (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {detail}
          </Text>
        )}
      </View>
      <CheckBox isChosen={isChosen} />
    </Pressable>
  );
}

/** Only the box; what it stands in takes the press. */
export function CheckBox({ isChosen }: { isChosen: boolean }) {
  return (
    <View
      className={cn(
        'size-5 items-center justify-center rounded border border-input',
        isChosen && 'border-primary bg-primary',
      )}
    >
      {isChosen && <Icon as={Check} size={14} className="size-3.5 text-primary-foreground" />}
    </View>
  );
}
