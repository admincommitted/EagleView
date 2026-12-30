import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PackageX } from 'lucide-react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { FormLoading } from '@/components/common/FormLoading';
import { ReceiveToStockForm } from '@/components/consumables/ReceiveToStockForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';
import { consumableApi } from '@/services/consumableApi';

const TITLE = 'Receive to Consumables';

/** The line ?lineId= of an approved purchase order. */
export default function ReceiveToStockScreen() {
  const { lineId } = useLocalSearchParams<{ lineId: string }>();
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const [orders, items] = await Promise.all([assetApi.approvedOrders(), consumableApi.items()]);
      const order = orders.find((one) => one.items.some((line) => line.id === Number(lineId)));
      return {
        order,
        line: order?.items.find((line) => line.id === Number(lineId)),
        items: items.filter((item) => item.isActive),
      };
    }, [lineId]),
  );
  if (!data) return <FormLoading title={TITLE} error={error} onRetry={refresh} />;
  const { order, line, items } = data;
  if (!order || !line || line.isReceived) {
    return <EmptyPage title={TITLE} icon={PackageX} text="This item is received already." showBack />;
  }
  return <ReceiveToStockForm order={order} line={line} items={items} />;
}
