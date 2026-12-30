import { useState } from 'react';
import { router } from 'expo-router';
import { PackageOpen } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { TitledCard } from '@/components/common/TitledCard';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useConsumableTarget } from '@/hooks/useConsumableTarget';
import { useSend } from '@/hooks/useSend';
import { consumableApi } from '@/services/consumableApi';
import type { Asset } from '@/types/asset';
import type { ConsumableItem } from '@/types/consumable';
import { ConsumableTargetFields } from './ConsumableTargetFields';

const NAMES_SHOWN = 4;

const recordsText = (count: number) => `${count} asset record${count === 1 ? '' : 's'}`;
const unitsOf = (asset: Asset) => Math.max(1, Math.round(Number(asset.quantity) || 1));

interface MoveToStockFormProps {
  assets: Asset[];
  /** how many of the ticked ones can not go */
  leftOut: number;
  items: ConsumableItem[];
}

/** Paper, toner ... taken in as separate assets by mistake become a count; their asset records are removed. */
export function MoveToStockForm({ assets, leftOut, items }: MoveToStockFormProps) {
  const control = useConsumableTarget(assets[0].assetName, items);
  const [isAsking, setIsAsking] = useState(false);
  const { busyWith, send } = useSend<'move'>();
  const names = [...new Set(assets.map((asset) => asset.assetName.trim().toUpperCase()))];
  const units = assets.reduce((sum, asset) => sum + unitsOf(asset), 0);

  const askToMove = () => {
    if (control.checkTarget()) setIsAsking(true);
  };
  const move = async () => {
    const isMoved = await send('move', async () => {
      const reply = await consumableApi.moveAssets({ ...control.target, ids: assets.map((asset) => asset.id) });
      return `${reply.qty} ${reply.unit} of ${reply.item} in consumable stock (${reply.refNo})`;
    });
    setIsAsking(false);
    if (isMoved) router.back();
  };

  return (
    <FormPage>
      <ScreenHeader title="Move to Consumables" showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <TitledCard title={`${recordsText(assets.length)}, ${units} in all`}>
          {names.slice(0, NAMES_SHOWN).map((name) => (
            <Text key={name} numberOfLines={1} className="text-[13px] font-medium">
              {name}
            </Text>
          ))}
          {names.length > NAMES_SHOWN && (
            <Text className="text-xs text-muted-foreground">and {names.length - NAMES_SHOWN} more</Text>
          )}
          <Text className="text-xs text-muted-foreground">
            They become a count at their own rate and branch. Only assets that were never used can go, and a purchase
            order line goes as a whole.
          </Text>
          {leftOut > 0 && (
            <Text className="text-xs text-destructive">{leftOut} of the ticked ones left out: not in stock now</Text>
          )}
        </TitledCard>
        {names.length > 1 && (
          <Notice tone="error">
            {`The ticked assets have ${names.length} different names; all of them go into the one item chosen here.`}
          </Notice>
        )}
        <ConsumableTargetFields items={items} control={control} />
      </ScrollView>
      <FormFooter>
        <Button icon={PackageOpen} onPress={askToMove}>
          <Text>Move to consumables</Text>
        </Button>
      </FormFooter>
      <ConfirmDialog
        isOpen={isAsking}
        title={`Move ${units} to consumables?`}
        text={`${recordsText(assets.length)} and their codes are removed for good. This can not be undone.`}
        confirmLabel="Move"
        confirmIcon={PackageOpen}
        isBusy={busyWith !== null}
        onConfirm={move}
        onCancel={() => setIsAsking(false)}
      />
    </FormPage>
  );
}
