import { useState } from 'react';
import { router } from 'expo-router';
import { MapPin, PackageCheck } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { FieldPair } from '@/components/common/FilterPanel';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { NameField } from '@/components/common/NameField';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { TextField } from '@/components/common/TextField';
import { TitledCard } from '@/components/common/TitledCard';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useBranchNames } from '@/hooks/useBranchNames';
import { useConsumableTarget } from '@/hooks/useConsumableTarget';
import { useSend } from '@/hooks/useSend';
import { amountText } from '@/lib/assetText';
import { qtyText } from '@/lib/consumableText';
import { rupees } from '@/lib/purchaseText';
import { consumableApi } from '@/services/consumableApi';
import type { ConsumableItem } from '@/types/consumable';
import type { PoItem, PurchaseOrder } from '@/types/purchase';
import { ConsumableTargetFields } from './ConsumableTargetFields';

interface ReceiveToStockFormProps {
  order: PurchaseOrder;
  line: PoItem;
  items: ConsumableItem[];
}

/** A line of a purchase order goes into consumable stock as a count, not as separate assets. */
export function ReceiveToStockForm({ order, line, items }: ReceiveToStockFormProps) {
  const control = useConsumableTarget(line.itemName, items);
  const branchNames = useBranchNames();
  const [branch, setBranch] = useState(order.branch ?? '');
  const [qty, setQty] = useState(qtyText(line.quantity));
  const [errors, setErrors] = useState<{ branch?: string; qty?: string }>({});
  const { busyWith, send } = useSend<'receive'>();

  const receive = async () => {
    const found = {
      ...(branch ? {} : { branch: 'Choose the branch' }),
      ...(Number(qty) > 0 ? {} : { qty: 'Above 0' }),
    };
    setErrors(found);
    if (!control.checkTarget() || Object.keys(found).length > 0) return;
    const isReceived = await send('receive', async () => {
      const reply = await consumableApi.receivePoLine(line.id, { ...control.target, branch, qty });
      return `${reply.qty} ${reply.item} added to stock (${reply.refNo})`;
    });
    if (isReceived) router.back();
  };

  return (
    <FormPage>
      <ScreenHeader title="Receive to Consumables" showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <TitledCard title={order.poNumber}>
          <Text className="text-[13px] font-medium">{line.itemName}</Text>
          <Text className="text-xs text-muted-foreground">
            {qtyText(line.quantity)} at {rupees(line.unitPrice)} each. They are kept as a count, not as separate assets.
          </Text>
        </TitledCard>
        <ConsumableTargetFields items={items} control={control} />
        <FieldPair>
          <NameField
            label="Branch"
            icon={MapPin}
            placeholder="Choose the branch"
            names={branchNames}
            value={branch}
            error={errors.branch}
            onChange={setBranch}
          />
          <TextField
            label="Quantity"
            keyboardType="decimal-pad"
            value={qty}
            error={errors.qty}
            onChangeText={(text) => setQty(amountText(text))}
          />
        </FieldPair>
      </ScrollView>
      <FormFooter>
        <Button icon={PackageCheck} isLoading={busyWith !== null} onPress={receive}>
          <Text>Add to consumable stock</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
