import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FormLoading } from '@/components/common/FormLoading';
import { SlipForm } from '@/components/consumables/SlipForm';
import { ANY } from '@/constants/assets';
import { SLIPS, type SlipKind } from '@/constants/consumables';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { consumableApi } from '@/services/consumableApi';

/** A new slip of ?kind=. */
export default function SlipScreen() {
  const { kind } = useLocalSearchParams<{ kind: SlipKind }>();
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const [items, stock] = await Promise.all([consumableApi.items(), consumableApi.stock(ANY)]);
      return { items: items.filter((item) => item.isActive), stock };
    }, []),
  );
  if (!data) return <FormLoading title={SLIPS[kind].title} error={error} onRetry={refresh} />;
  return <SlipForm kind={kind} items={data.items} stock={data.stock} />;
}
