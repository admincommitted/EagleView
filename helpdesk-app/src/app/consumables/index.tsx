import { router } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { AppIcon } from '@/components/common/AppIcon';
import { CountTiles } from '@/components/common/CountTiles';
import { CountTilesSkeleton } from '@/components/common/CountTilesSkeleton';
import { MenuCard, type MenuPage } from '@/components/common/MenuCard';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { Button } from '@/components/ui/button';
import { SkeletonGroup } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { ANY } from '@/constants/assets';
import { SLIP_KINDS, SLIPS } from '@/constants/consumables';
import { TONES } from '@/constants/tones';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { openSlip } from '@/lib/consumableNavigation';
import { cn } from '@/lib/utils';
import { consumableApi } from '@/services/consumableApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';

const LOW = 'low';

const PAGES: MenuPage[] = [
  { icon: 'box', tone: 'orange', title: 'Stock', text: 'What each branch has now', href: '/consumables/stock' },
  {
    icon: 'receipt',
    tone: 'blue',
    title: 'Entries',
    text: 'Every slip: in, issued, transfer, count',
    href: '/consumables/entries',
  },
  { icon: 'ledger', tone: 'teal', title: 'Item Ledger', text: 'Ins and outs of one item', href: '/consumables/ledger' },
  {
    icon: 'chart',
    tone: 'purple',
    title: 'Consumption',
    text: 'Who used how much',
    href: '/consumables/consumption',
  },
  { icon: 'tags', tone: 'green', title: 'Items', text: 'Names, units, minimum level', href: '/consumables/items' },
];
const MAIL_PAGE: MenuPage = {
  icon: 'mail',
  tone: 'red',
  title: 'Low Stock Mail',
  text: 'Who is told every morning what to order',
  href: '/consumables/low-stock-mail',
};

const fetchStock = () => consumableApi.stock(ANY);

/** The start of Consumable Stock: how much is low, the four slips, and the pages. */
export default function ConsumablesScreen() {
  const rights = useHelpdeskStore((state) => state.purchase.consumables);
  const { data: stock, error, isRefreshing, refresh } = useLoadOnFocus(fetchStock);
  const bottomInset = useBottomInset();

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Consumable Stock" showBack />
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomInset + 12 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
      >
        {error !== '' && <Notice tone="error">{error}</Notice>}
        {!stock && !error && (
          <SkeletonGroup label="Counting the stock">
            <CountTilesSkeleton tiles={2} />
          </SkeletonGroup>
        )}
        {stock && (
          <CountTiles
            tiles={[
              { key: ANY, label: 'Items', tone: 'blue', total: new Set(stock.map((row) => row.itemId)).size },
              {
                key: LOW,
                label: 'Low, to order',
                tone: 'red',
                total: stock.filter((row) => row.low).length,
                isAlert: true,
              },
            ]}
            onChoose={(show) => router.push({ pathname: '/consumables/stock', params: { show } })}
          />
        )}
        {rights.add && (
          <View className="flex-row flex-wrap gap-2">
            {SLIP_KINDS.map((kind) => (
              <Button
                key={kind}
                variant="outline"
                className={cn('min-w-[45%] flex-1', TONES[SLIPS[kind].tone].tint, TONES[SLIPS[kind].tone].line)}
                onPress={() => openSlip(kind)}
              >
                <AppIcon name={SLIPS[kind].icon} size={24} />
                <Text className={TONES[SLIPS[kind].tone].text}>{SLIPS[kind].label}</Text>
              </Button>
            ))}
          </View>
        )}
        <MenuCard pages={rights.edit ? [...PAGES, MAIL_PAGE] : PAGES} />
      </ScrollView>
    </View>
  );
}
