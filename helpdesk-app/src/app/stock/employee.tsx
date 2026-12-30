import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { ActionBar } from '@/components/common/ActionBar';
import { ContactCard } from '@/components/common/ContactCard';
import { DataList } from '@/components/common/DataList';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { StockCard } from '@/components/stock/StockCard';
import { ASSET_ACTIONS } from '@/constants/assetActions';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { openAssetAction } from '@/lib/assetNavigation';
import { holdingsOf } from '@/lib/assetText';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';

async function fetchHolders() {
  const [assets, employees] = await Promise.all([assetApi.assets(), assetApi.employees()]);
  return { holdings: holdingsOf(assets), employees };
}

/** One person: how to reach them, and all they hold. */
export default function EmployeeScreen() {
  const { holder } = useLocalSearchParams<{ holder: string }>();
  const mayReturn = useHelpdeskStore((state) => state.purchase.assets.add);
  const { data, error, isRefreshing, refresh } = useLoadOnFocus(fetchHolders);
  const holding = data?.holdings.find((one) => one.key === holder);
  const person = data?.employees.find((one) => one.id === holding?.userId);
  const held = data ? (holding?.assets ?? []) : null;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={holding?.name ?? 'Employee'} showBack />
      <DataList
        items={held}
        keyOf={(asset) => asset.id}
        renderItem={(asset) => <StockCard asset={asset} />}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="asset"
        emptyIcon="laptop"
        emptyText="Holds nothing now"
        header={
          person && (
            <View className="pb-2">
              <ContactCard person={person} />
            </View>
          )
        }
      />
      {mayReturn && held && held.length > 0 && (
        <ActionBar
          actions={[
            {
              key: 'return',
              label: held.length === 1 ? 'Return to stock' : `Return all ${held.length}`,
              icon: ASSET_ACTIONS.return.icon,
              onPress: () =>
                openAssetAction(
                  'return',
                  held.map((asset) => asset.id),
                ),
            },
          ]}
        />
      )}
    </View>
  );
}
