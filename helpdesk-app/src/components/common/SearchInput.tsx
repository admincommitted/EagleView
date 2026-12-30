import { Search, X } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/utils';
import { TextField } from './TextField';

interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** on the blue header the box is white */
  onHeader?: boolean;
}

export function SearchInput({ value, onChangeText, placeholder, onHeader = false }: SearchInputProps) {
  return (
    <TextField
      accessibilityLabel={placeholder}
      icon={Search}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      className={cn('h-9 text-sm', onHeader && 'border-transparent bg-background')}
      action={
        value !== '' && (
          <Button variant="ghost" size="icon" accessibilityLabel="Clear search" onPress={() => onChangeText('')}>
            <Icon as={X} size={16} className="text-muted-foreground" />
          </Button>
        )
      }
    />
  );
}
