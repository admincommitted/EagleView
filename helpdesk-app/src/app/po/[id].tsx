import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { RefreshControl, ScrollView, View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { LoadError } from '@/components/common/LoadError';
import { Notice } from '@/components/common/Notice';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { PoActionBar } from '@/components/purchase/PoActionBar';
import { PoDetails } from '@/components/purchase/PoDetails';
import { PoSkeleton } from '@/components/purchase/PoSkeletons';
import { useBottomInset } from '@/hooks/useBottomInset';
import { usePurchaseOrder } from '@/hooks/usePurchaseOrder';
import { canBeDeleted } from '@/lib/purchaseText';
import { useHelpdeskStore } from '@/store/helpdeskStore';

export default function PurchaseOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const rights = useHelpdeskStore((state) => state.purchase.orders);
  const control = usePurchaseOrder(Number(id));
  const [isAskingDelete, setIsAskingDelete] = useState(false);
  const bottomInset = useBottomInset();
  const { order, error } = control;

  if (!order) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title="Purchase Order" showBack />
        {error ? <LoadError error={error} onRetry={control.refresh} /> : <PoSkeleton />}
      </View>
    );
  }

  const confirmDelete = async () => {
    await control.remove();
    setIsAskingDelete(false);
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={order.poNumber}
        showBack
        right={
          rights.remove &&
          canBeDeleted(order) && (
            <HeaderButton icon={Trash2} label={`Delete ${order.poNumber}`} onPress={() => setIsAskingDelete(true)} />
          )
        }
      />
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomInset + 12 }}
        refreshControl={<RefreshControl refreshing={control.isRefreshing} onRefresh={control.refresh} />}
      >
        {error !== '' && <Notice tone="error">{error}</Notice>}
        <PoDetails order={order} />
      </ScrollView>
      <PoActionBar order={order} control={control} rights={rights} />
      <ConfirmDialog
        isOpen={isAskingDelete}
        title={`Delete ${order.poNumber}?`}
        text="The purchase order is removed for everyone. This cannot be undone."
        confirmLabel="Delete"
        confirmIcon={Trash2}
        isBusy={control.busyWith === 'remove'}
        onConfirm={confirmDelete}
        onCancel={() => setIsAskingDelete(false)}
      />
    </View>
  );
}
