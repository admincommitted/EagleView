import { X } from 'lucide-react-native';
import { View } from 'react-native';
import { FieldPair } from '@/components/common/FilterPanel';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { SlipKind } from '@/constants/consumables';
import type { SlipFormControl } from '@/hooks/useSlipForm';
import { amountText } from '@/lib/assetText';
import { signedQty, withUnit } from '@/lib/consumableText';
import { rupees } from '@/lib/purchaseText';
import { cn } from '@/lib/utils';
import type { ConsumableItem, SlipLineDraft } from '@/types/consumable';
import { ConsumableField } from './ConsumableField';

interface SlipLineEditorProps {
  kind: SlipKind;
  line: SlipLineDraft;
  items: ConsumableItem[];
  control: SlipFormControl;
}

/** One item of a slip, with what the branch has of it now. */
export function SlipLineEditor({ kind, line, items, control }: SlipLineEditorProps) {
  const { lines, lineErrors, changeLine, removeLine, stockOf } = control;
  const { key, itemId, qty, rate } = line;
  const errors = lineErrors[key] ?? {};
  const unit = items.find((item) => item.id === itemId)?.unit ?? '';
  const inStock = stockOf(itemId);
  const qtyField = (
    <TextField
      label={kind === 'adjust' ? 'Counted' : 'Quantity'}
      placeholder="0"
      keyboardType="decimal-pad"
      value={qty}
      error={errors.qty}
      onChangeText={(text) => changeLine(key, { qty: amountText(text) })}
    />
  );

  return (
    <View className="gap-2.5 rounded-lg border border-border bg-secondary/40 p-2.5">
      <View className="flex-row items-end gap-1">
        <View className="flex-1">
          <ConsumableField
            items={items}
            value={itemId}
            error={errors.itemId}
            onChange={(item) => changeLine(key, { itemId: item?.id ?? null })}
            isNeeded
          />
        </View>
        {lines.length > 1 && (
          <Button variant="ghost" size="icon" accessibilityLabel="Remove this item" onPress={() => removeLine(key)}>
            <Icon as={X} size={16} className="text-destructive" />
          </Button>
        )}
      </View>
      {kind === 'in' ? (
        <>
          <FieldPair>
            {qtyField}
            <TextField
              label="Rate in ₹"
              placeholder="0.00"
              keyboardType="decimal-pad"
              value={rate}
              onChangeText={(text) => changeLine(key, { rate: amountText(text) })}
            />
          </FieldPair>
          <Text className="text-xs text-muted-foreground">Amount {rupees(Number(qty) * Number(rate))}</Text>
        </>
      ) : (
        <>
          {qtyField}
          {inStock !== null && <StockNote kind={kind} qty={qty} inStock={inStock} unit={unit} />}
        </>
      )}
    </View>
  );
}

interface StockNoteProps {
  kind: SlipKind;
  qty: string;
  inStock: number;
  unit: string;
}

/** The stock in the books; red when the slip asks for more, with the difference on a count. */
function StockNote({ kind, qty, inStock, unit }: StockNoteProps) {
  const isCount = kind === 'adjust';
  const isShort = !isCount && Number(qty) > inStock;
  const difference = isCount && qty !== '' ? Number(qty) - inStock : 0;
  return (
    <Text className={cn('text-xs text-muted-foreground', isShort && 'font-semibold text-destructive')}>
      {isCount ? 'In the books' : 'In stock'} {withUnit(inStock, unit)}
      {difference !== 0 && <Text className="text-xs font-semibold">, difference {signedQty(difference)}</Text>}
    </Text>
  );
}
