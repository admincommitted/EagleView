import { useCallback } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { PackageX } from 'lucide-react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { FormLoading } from '@/components/common/FormLoading';
import { MoveToStockForm } from '@/components/consumables/MoveToStockForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';
import { consumableApi } from '@/services/consumableApi';

const TITLE = 'Move to Consumables';

/** The assets of ?ids= go into consumable stock. */
export default function MoveToStockScreen() {
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const { data, error, refresh } = useLoadOnFocus(
    useCallback(async () => {
      const [assets, items] = await Promise.all([assetApi.assets(), consumableApi.items()]);
      return { assets, items: items.filter((item) => item.isActive) };
    }, []),
  );
  if (!data) return <FormLoading title={TITLE} error={error} onRetry={refresh} />;
  const chosenIds = ids.split(',').map(Number);
  const chosen = data.assets.filter((asset) => chosenIds.includes(asset.id));
  const free = chosen.filter((asset) => asset.status === 'IN_STOCK' && !asset.repair);
  if (free.length === 0) {
    return <EmptyPage title={TITLE} icon={PackageX} text="Only assets in stock can be moved." showBack />;
  }
  return <MoveToStockForm assets={free} leftOut={chosen.length - free.length} items={data.items} />;
}
