import { Pencil, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { amountsOf, rupees } from '@/lib/purchaseText';
import type { PoItemDraft } from '@/types/purchase';

interface PoItemLineProps {
  item: PoItemDraft;
  isReceived?: boolean;
  /** both only in the form */
  onEdit?: () => void;
  onRemove?: () => void;
}

/** One item of a purchase order: what, for whom, and how its total comes about. */
export function PoItemLine({ item, isReceived = false, onEdit, onRemove }: PoItemLineProps) {
  const usedBy = [item.department, item.employeeName].filter(Boolean).join(' - ');
  return (
    <View className="gap-0.5 border-t border-border pt-2">
      <View className="flex-row items-start gap-3">
        <Text className="flex-1 text-sm font-semibold">{item.itemName}</Text>
        <Text className="text-sm font-semibold">{rupees(amountsOf(item).total)}</Text>
      </View>
      <View className="flex-row items-center gap-2">
        <View className="flex-1 gap-0.5">
          <Text className="text-xs text-muted-foreground">
            {item.quantity} x {rupees(item.unitPrice)} + {item.gstRate}% GST
          </Text>
          {usedBy !== '' && <Text className="text-xs text-muted-foreground">{usedBy}</Text>}
        </View>
        {isReceived && (
          <Badge variant="success">
            <Text>Received</Text>
          </Badge>
        )}
        {onEdit && (
          <Button variant="ghost" size="icon" accessibilityLabel={`Edit ${item.itemName}`} onPress={onEdit}>
            <Icon as={Pencil} size={16} className="text-primary" />
          </Button>
        )}
        {onRemove && (
          <Button variant="ghost" size="icon" accessibilityLabel={`Remove ${item.itemName}`} onPress={onRemove}>
            <Icon as={Trash2} size={16} className="text-destructive" />
          </Button>
        )}
      </View>
    </View>
  );
}

export function PoTotals({ gst, total }: { gst: number; total: number | string | null }) {
  return (
    <View className="gap-0.5 border-t border-border pt-2">
      <View className="flex-row justify-between">
        <Text className="text-xs text-muted-foreground">GST</Text>
        <Text className="text-xs text-muted-foreground">{rupees(gst)}</Text>
      </View>
      <View className="flex-row justify-between">
        <Text className="text-sm font-semibold">Grand total</Text>
        <Text className="text-sm font-bold text-primary">{rupees(total)}</Text>
      </View>
    </View>
  );
}
