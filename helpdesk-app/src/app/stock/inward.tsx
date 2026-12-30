import { useState } from 'react';
import { router } from 'expo-router';
import { PackageCheck, PackageOpen } from 'lucide-react-native';
import { View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataList } from '@/components/common/DataList';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { RecordCard } from '@/components/common/RecordCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { useSend } from '@/hooks/useSend';
import { dayText, inwardLines } from '@/lib/assetText';
import { rupees } from '@/lib/purchaseText';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { InwardLine } from '@/types/asset';

async function fetchLines() {
  const [orders, assets] = await Promise.all([assetApi.approvedOrders(), assetApi.assets()]);
  return inwardLines(orders, assets);
}

const lineText = ({ item, order }: InwardLine) =>
  [item.itemName, order.poNumber, order.Vendor?.vendorName, item.department, item.employeeName, order.branch]
    .join(' ')
    .toLowerCase();

const unitsText = (units: number) => `${units} unit${units === 1 ? '' : 's'}`;

/** Only a line of which nothing came in as assets can go into consumable stock. */
const canBeCounted = ({ item, inStock }: InwardLine) => inStock === 0 && !item.isReceived;

const openReceive = (lineId: number) => router.push({ pathname: '/consumables/receive', params: { lineId } });

/** What approved purchase orders still owe: it comes in as an asset for each unit, or as a count of consumables. */
export default function InwardScreen() {
  const mayReceive = useHelpdeskStore((state) => state.purchase.assets.add);
  const mayStockUp = useHelpdeskStore(({ purchase }) => purchase.consumables.see && purchase.consumables.add);
  const { data: lines, error, isRefreshing, refresh } = useLoadOnFocus(fetchLines);
  const [search, setSearch] = useState('');
  const [receiving, setReceiving] = useState<InwardLine | null>(null);
  const { busyWith, send } = useSend<'receive'>();
  const typed = search.trim().toLowerCase();

  const confirmReceive = async () => {
    if (!receiving) return;
    await send('receive', async () => {
      const { created } = await assetApi.receive(receiving.item.id);
      await refresh();
      return `${unitsText(created)} of ${receiving.item.itemName} received`;
    });
    setReceiving(null);
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Pending Inward" showBack>
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Item, PO number, vendor, person" />
      </ScreenHeader>
      <DataList
        items={lines && lines.filter((line) => lineText(line).includes(typed))}
        keyOf={(line) => line.item.id}
        renderItem={(line) => (
          <RecordCard
            code={line.order.poNumber}
            date={dayText(line.order.actionAt ?? line.order.createdAt)}
            title={line.item.itemName}
            badge={
              <Badge variant="warning">
                <Text>
                  {line.toReceive} of {line.units} to come
                </Text>
              </Badge>
            }
            facts={[
              { label: 'Vendor', value: line.order.Vendor?.vendorName ?? null },
              { label: 'Unit price', value: rupees(line.item.unitPrice) },
              { label: 'For', value: [line.item.employeeName, line.item.department].filter(Boolean).join(' - ') },
              { label: 'Branch', value: line.order.branch },
            ]}
          >
            {(mayReceive || mayStockUp) && (
              <View className="flex-row gap-2">
                {mayReceive && (
                  <Button
                    icon={PackageCheck}
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onPress={() => setReceiving(line)}
                  >
                    <Text>Receive {unitsText(line.toReceive)}</Text>
                  </Button>
                )}
                {mayStockUp && canBeCounted(line) && (
                  <Button
                    icon={PackageOpen}
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onPress={() => openReceive(line.item.id)}
                  >
                    <Text>To consumables</Text>
                  </Button>
                )}
              </View>
            )}
          </RecordCard>
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="item"
        emptyIcon="stockIn"
        emptyText={lines?.length ? 'No item matches' : 'Everything bought has come into stock'}
      />
      <ConfirmDialog
        isOpen={receiving !== null}
        title={`Receive ${unitsText(receiving?.toReceive ?? 0)}?`}
        text={`Each unit of ${receiving?.item.itemName} becomes an asset with a code of its own. For paper, toner and other things that are used up, press To consumables instead.`}
        confirmLabel="Receive"
        confirmIcon={PackageCheck}
        confirmVariant="default"
        isBusy={busyWith !== null}
        onConfirm={confirmReceive}
        onCancel={() => setReceiving(null)}
      />
    </View>
  );
}
