import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PackageOpen } from 'lucide-react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { FormLoading } from '@/components/common/FormLoading';
import { ConsumableItemForm } from '@/components/consumables/ConsumableItemForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { consumableApi } from '@/services/consumableApi';

/** A new item, or with ?id= the one to edit. The server has no call for a single one: it is looked up. */
export default function ConsumableItemFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const items = id ? await consumableApi.items() : [];
      return { item: items.find((one) => one.id === Number(id)) };
    }, [id]),
  );
  if (!id) return <ConsumableItemForm />;
  if (!data) return <FormLoading title="Edit Item" error={error} onRetry={refresh} />;
  if (!data.item) return <EmptyPage title="Item" icon={PackageOpen} text="This item was not found." showBack />;
  return <ConsumableItemForm item={data.item} />;
}
