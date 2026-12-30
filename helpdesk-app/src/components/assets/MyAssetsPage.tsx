import { FlatList, RefreshControl, View } from 'react-native';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { helpdeskApi } from '@/services/helpdeskApi';
import { AssetCard } from './AssetCard';
import { AssetCardsSkeleton } from './AssetCardsSkeleton';

const NO_ASSET =
  'No asset is recorded in your name. If you hold one, ask the admin to write your name on it in Asset & Stock. You can still raise a ticket with + and search for the asset there.';

interface MyAssetsPageProps {
  /** the free space below the last card */
  bottomSpace: number;
  showBack?: boolean;
}

/** The assets in the user's name: a tab, or a page opened from Profile. */
export function MyAssetsPage({ bottomSpace, showBack }: MyAssetsPageProps) {
  // they load again on coming back, for the number of open tickets
  const { data: assets, error, isRefreshing, refresh } = useLoadOnFocus(helpdeskApi.myAssets);

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="My Assets" showBack={showBack} />
      <FlatList
        data={assets ?? []}
        keyExtractor={(asset) => String(asset.id)}
        renderItem={({ item }) => <AssetCard asset={item} />}
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomSpace }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
        ListHeaderComponent={error ? <Notice tone="error">{error}</Notice> : undefined}
        ListEmptyComponent={
          <>
            {!assets && !error && <AssetCardsSkeleton />}
            {assets && <EmptyMessage icon="laptop" text={NO_ASSET} />}
          </>
        }
      />
    </View>
  );
}
