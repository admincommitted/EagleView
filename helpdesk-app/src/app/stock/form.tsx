import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FormLoading } from '@/components/common/FormLoading';
import { AssetForm } from '@/components/stock/AssetForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';

/** A new asset, or with ?id= the one to edit. */
export default function AssetFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const [categories, card] = await Promise.all([assetApi.categories(), id ? assetApi.card(Number(id)) : undefined]);
      return { categories, asset: card?.asset };
    }, [id]),
  );
  if (!data) return <FormLoading title={id ? 'Edit Asset' : 'New Asset'} error={error} onRetry={refresh} />;
  return <AssetForm categories={data.categories} asset={data.asset} />;
}
