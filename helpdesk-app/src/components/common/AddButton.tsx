import { Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useBottomInset } from '@/hooks/useBottomInset';
import { cn } from '@/lib/utils';

const EDGE = 16;
// the + is 48 high
const LIST_SPACE = 80;

interface AddButtonProps {
  /** what is added, read out by the phone's screen reader */
  label: string;
  onPress: () => void;
  className?: string;
}

/** The round blue + of the app. */
export function AddButton({ label, onPress, className }: AddButtonProps) {
  return (
    <Button
      size="icon"
      accessibilityLabel={label}
      onPress={onPress}
      className={cn('h-12 w-12 rounded-full', className)}
    >
      <Icon as={Plus} strokeWidth={2.5} className="size-7" />
    </Button>
  );
}

/** The free space a list leaves at its end, so the floating + never covers its last row. */
export const useAddButtonSpace = () => useBottomInset() + LIST_SPACE;

interface FloatingAddButtonProps extends AddButtonProps {
  /** writes the label beside the +, on a page that shows another + too */
  showLabel?: boolean;
  /** how far from the bottom, when the tab bar is there */
  bottom?: number;
}

/** The + at the bottom right of a page that adds something. */
export function FloatingAddButton({ showLabel = false, bottom, label, onPress }: FloatingAddButtonProps) {
  const bottomInset = useBottomInset();
  return (
    <View
      className="absolute right-4 rounded-full shadow-lg shadow-black/30"
      style={{ bottom: bottom ?? bottomInset + EDGE }}
    >
      {showLabel ? (
        <Button icon={Plus} className="rounded-full" onPress={onPress}>
          <Text>{label}</Text>
        </Button>
      ) : (
        <AddButton label={label} onPress={onPress} />
      )}
    </View>
  );
}
