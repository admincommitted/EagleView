import { ChevronDown, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { FormField } from './FormField';

interface PickerFieldProps {
  label: string;
  error?: string;
  /** at the end of the box, until something is chosen */
  icon?: LucideIcon;
  /** what is chosen; empty = nothing yet */
  text: string;
  placeholder: string;
  onOpen: () => void;
  /** with it a cross takes the choice away */
  onClear?: () => void;
}

/** A field that opens a PickerSheet, for a list too long for a SelectField. */
export function PickerField({
  label,
  error,
  icon = ChevronDown,
  text,
  placeholder,
  onOpen,
  onClear,
}: PickerFieldProps) {
  const canClear = text !== '' && onClear !== undefined;
  return (
    <FormField label={label} error={error}>
      <View
        className={cn(
          'h-10 flex-row items-center rounded-lg border border-border bg-muted',
          error && 'border-destructive',
        )}
      >
        <Pressable
          role="button"
          accessibilityLabel={`${label}: ${text || placeholder}`}
          className="h-full flex-1 flex-row items-center justify-between gap-2 px-3"
          onPress={onOpen}
        >
          <Text numberOfLines={1} className={cn('flex-1 text-[15px]', !text && 'text-muted-foreground')}>
            {text || placeholder}
          </Text>
          {!canClear && <Icon as={icon} size={16} className="text-muted-foreground" />}
        </Pressable>
        {canClear && (
          <Button variant="ghost" size="icon" accessibilityLabel={`Clear ${label}`} onPress={onClear}>
            <Icon as={X} size={16} className="text-muted-foreground" />
          </Button>
        )}
      </View>
    </FormField>
  );
}
