import { View } from 'react-native';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Text } from '@/components/ui/text';

interface SwitchRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({ label, hint, checked, onChange, disabled }: SwitchRowProps) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 gap-0.5">
        <Label onPress={() => onChange(!checked)} disabled={disabled}>
          {label}
        </Label>
        {Boolean(hint) && <Text className="text-xs text-muted-foreground">{hint}</Text>}
      </View>
      <Switch accessibilityLabel={label} checked={checked} onCheckedChange={onChange} disabled={disabled} />
    </View>
  );
}
