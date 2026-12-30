import { router } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { CountTiles } from '@/components/common/CountTiles';
import { CountTilesSkeleton } from '@/components/common/CountTilesSkeleton';
import { MenuCard, type MenuPage } from '@/components/common/MenuCard';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SkeletonGroup } from '@/components/ui/skeleton';
import { ASSET_STATUSES, ASSET_TONE } from '@/constants/assets';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useStockAssets } from '@/hooks/useStockAssets';
import { filterAssets, NO_ASSET_FILTERS } from '@/lib/assetText';
import { useHelpdeskStore } from '@/store/helpdeskStore';

const ASSETS_PAGE: MenuPage = {
  icon: 'laptop',
  tone: 'blue',
  title: 'Assets',
  text: 'Find, add, edit, assign, return',
  href: '/stock/assets',
};
const INWARD_PAGE: MenuPage = {
  icon: 'stockIn',
  tone: 'green',
  title: 'Pending Inward',
  text: 'Bought on a PO, still to come into stock',
  href: '/stock/inward',
};
const OTHER_PAGES: MenuPage[] = [
  { icon: 'people', tone: 'purple', title: 'Employees', text: 'Who holds what', href: '/stock/employees' },
  { icon: 'repair', tone: 'orange', title: 'Repairs', text: 'Out with a vendor, and back', href: '/stock/repairs' },
  { icon: 'contract', tone: 'teal', title: 'Contracts', text: 'AMC, insurance, rent', href: '/stock/contracts' },
  { icon: 'calendar', tone: 'red', title: 'Renewals', text: 'Dates coming due', href: '/stock/renewals' },
  { icon: 'history', tone: 'grey', title: 'History', text: 'Every movement of every asset', href: '/stock/history' },
  {
    icon: 'tags',
    tone: 'green',
    title: 'Asset Categories',
    text: 'Kinds of asset and their boxes',
    href: '/stock/categories',
  },
];

/** The start of Asset & Stock: how many assets there are of each status, and its pages. */
export default function StockScreen() {
  // the inward list is made from the purchase orders
  const seesOrders = useHelpdeskStore((state) => state.purchase.orders.see);
  const { data: assets, error, isRefreshing, refresh } = useStockAssets();
  const bottomInset = useBottomInset();
  const pages = [ASSETS_PAGE, ...(seesOrders ? [INWARD_PAGE] : []), ...OTHER_PAGES];

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Asset & Stock" showBack />
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomInset + 12 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
      >
        {error !== '' && <Notice tone="error">{error}</Notice>}
        {!assets && !error && (
          <SkeletonGroup label="Counting the assets">
            <CountTilesSkeleton tiles={ASSET_STATUSES.length} />
          </SkeletonGroup>
        )}
        {assets && (
          <CountTiles
            tiles={ASSET_STATUSES.map(({ value, label }) => ({
              key: value,
              label,
              tone: ASSET_TONE[value],
              total: filterAssets(assets, { ...NO_ASSET_FILTERS, status: value }).length,
            }))}
            onChoose={(status) => router.push({ pathname: '/stock/assets', params: { status } })}
          />
        )}
        <MenuCard pages={pages} />
      </ScrollView>
    </View>
  );
}
