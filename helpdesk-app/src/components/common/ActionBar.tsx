import { ScrollView } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { FormFooter } from './FormFooter';

export interface BarAction {
  key: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  isDanger?: boolean;
  disabled?: boolean;
  isLoading?: boolean;
}

const variantOf = (index: number): ButtonProps['variant'] => (index === 0 ? 'default' : 'outline');

/** The buttons at the bottom of a page, the first one blue; they scroll sideways when they are too many. */
export function ActionBar({ actions }: { actions: BarAction[] }) {
  if (actions.length === 0) return null;
  return (
    <FormFooter>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8 }}
      >
        {actions.map(({ key, label, icon, onPress, isDanger, disabled, isLoading }, index) =>
          isDanger ? (
            <Button key={key} variant="outline" size="sm" disabled={disabled} onPress={onPress}>
              <Icon as={icon} size={16} className="text-destructive" />
              <Text className="text-destructive">{label}</Text>
            </Button>
          ) : (
            <Button
              key={key}
              icon={icon}
              variant={variantOf(index)}
              size="sm"
              disabled={disabled}
              isLoading={isLoading}
              onPress={onPress}
            >
              <Text>{label}</Text>
            </Button>
          ),
        )}
      </ScrollView>
    </FormFooter>
  );
}
