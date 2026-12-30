import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ShoppingCart } from 'lucide-react-native';
import { View } from 'react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { LoadError } from '@/components/common/LoadError';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { PoForm } from '@/components/purchase/PoForm';
import { FormSkeleton } from '@/components/common/FormSkeleton';
import { canBeEdited } from '@/lib/purchaseText';
import { errorMessage } from '@/services/axiosInstance';
import { purchaseApi } from '@/services/purchaseApi';
import type { PurchaseOrder } from '@/types/purchase';

/** A new purchase order, or with ?id= the one to edit. */
export default function PoFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditPo id={Number(id)} /> : <PoForm />;
}

/** Reads the PO as it is now, once: a later load would take away what is being typed. */
function EditPo({ id }: { id: number }) {
  const [order, setOrder] = useState<PurchaseOrder | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    const load = async () => {
      try {
        setOrder(await purchaseApi.order(id));
      } catch (failure) {
        setError(errorMessage(failure));
      }
    };
    void load();
  }, [id, attempt]);

  const retry = () => {
    setError('');
    setAttempt((current) => current + 1);
  };

  if (order && !canBeEdited(order)) {
    return (
      <EmptyPage
        title={order.poNumber}
        icon={ShoppingCart}
        text={`This PO is ${order.status.toLowerCase()} and can no longer be changed.`}
        showBack
      />
    );
  }
  if (order) return <PoForm order={order} />;
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Edit Purchase Order" showBack />
      {error ? <LoadError error={error} onRetry={retry} /> : <FormSkeleton label="Opening the purchase order" />}
    </View>
  );
}
