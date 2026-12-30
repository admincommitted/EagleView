import { Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import { Facts } from '@/components/common/Facts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { dayText } from '@/lib/assetText';
import { entryToneOf, isIncoming, partyText, withUnit, type Slip } from '@/lib/consumableText';
import { rupees } from '@/lib/purchaseText';
import { EntryBadge } from './EntryBadge';

interface SlipCardProps {
  slip: Slip;
  /** only for one who may delete it */
  onRemove?: () => void;
}

/** One slip with all its items. */
export function SlipCard({ slip, onRemove }: SlipCardProps) {
  const { refNo, lines, branches, amount } = slip;
  const [first] = lines;
  return (
    <Card tone={entryToneOf(first.type)} className="gap-1.5 px-3 py-2.5">
      <View className="h-7 flex-row items-center gap-2">
        {refNo !== null && <Text className="text-xs font-semibold text-primary">{refNo}</Text>}
        <Text className="flex-1 text-xs text-muted-foreground">{dayText(first.entryDate)}</Text>
        <EntryBadge type={first.type} />
        {onRemove && (
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2 size-8"
            accessibilityLabel={`Delete ${refNo}`}
            onPress={onRemove}
          >
            <Icon as={Trash2} size={16} className="text-destructive" />
          </Button>
        )}
      </View>
      {lines.map((line) => (
        <View key={line.id} className="flex-row gap-3">
          <Text className="flex-1 text-sm font-semibold">{line.itemName}</Text>
          <Text className="text-sm font-semibold">
            {isIncoming(line.type) ? '+' : '-'}
            {withUnit(line.qty, line.unit)}
          </Text>
        </View>
      ))}
      <Facts
        facts={[
          { label: 'Branch', value: branches },
          { label: isIncoming(first.type) ? 'From' : 'To', value: partyText(first) },
          { label: 'Amount', value: rupees(amount) },
          { label: 'Remarks', value: [first.purpose, first.remarks].filter(Boolean).join(' - ') },
          { label: 'Done by', value: first.doneBy },
        ]}
      />
    </Card>
  );
}
