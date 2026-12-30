import { useState } from 'react';
import { router } from 'expo-router';
import { Link2 } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataList } from '@/components/common/DataList';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { TitledCard } from '@/components/common/TitledCard';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useSend } from '@/hooks/useSend';
import { useStockAssets } from '@/hooks/useStockAssets';
import { assetMatches, holdingsOf, type Holding } from '@/lib/assetText';
import { rupees } from '@/lib/purchaseText';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { MatchedNames } from '@/types/asset';

function HolderCard({ holding }: { holding: Holding }) {
  const count = holding.assets.length;
  return (
    <Pressable
      role="button"
      accessibilityLabel={`Open ${holding.name}`}
      onPress={() => router.push({ pathname: '/stock/employee', params: { holder: holding.key } })}
      className="active:opacity-70"
    >
      <Card className="flex-row items-center gap-3 px-3 py-2.5">
        <UserAvatar name={holding.name} />
        <View className="flex-1 gap-0.5">
          <Text numberOfLines={1} className="text-sm font-semibold">
            {holding.name}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {[holding.departments, holding.value > 0 && rupees(holding.value)].filter(Boolean).join('  |  ')}
          </Text>
        </View>
        <Badge variant="info">
          <Text>
            {count} asset{count === 1 ? '' : 's'}
          </Text>
        </Badge>
      </Card>
    </Pressable>
  );
}

/** Who holds which assets. */
export default function EmployeesScreen() {
  const mayMatch = useHelpdeskStore((state) => state.purchase.assets.add);
  const { data: assets, error, isRefreshing, refresh } = useStockAssets();
  const [search, setSearch] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [notFound, setNotFound] = useState<MatchedNames['notFound']>([]);
  const { busyWith, send } = useSend<'match'>();

  const typed = search.trim().toLowerCase();
  const holdings = assets && holdingsOf(assets);
  const shown =
    holdings &&
    holdings.filter(
      ({ name, assets: held }) =>
        name.toLowerCase().includes(typed) || held.some((asset) => assetMatches(asset, typed)),
    );
  // these do not see the asset under My Assets, as it is not known which user it is
  const hasTypedNames = (holdings ?? []).some((holding) => !holding.userId);

  const matchNames = async () => {
    await send('match', async () => {
      const result = await assetApi.matchNames();
      setNotFound(result.notFound);
      await refresh();
      return `${result.linked} asset${result.linked === 1 ? '' : 's'} matched with their user`;
    });
    setIsAsking(false);
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title="Employees"
        showBack
        right={
          mayMatch &&
          hasTypedNames && (
            <HeaderButton icon={Link2} label="Match typed names with users" onPress={() => setIsAsking(true)} />
          )
        }
      >
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Person, department, asset" />
      </ScreenHeader>
      <DataList
        items={shown}
        keyOf={(holding) => holding.key}
        renderItem={(holding) => <HolderCard holding={holding} />}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="employee"
        emptyIcon="people"
        emptyText={holdings?.length ? 'Nobody matches' : 'No asset is with anyone yet'}
        header={
          notFound.length > 0 && (
            <TitledCard title="No user found for these names">
              <Text className="text-[13px]">{notFound.map((one) => `${one.name} (${one.assets})`).join(', ')}</Text>
              <Text className="text-xs text-muted-foreground">Transfer their assets to the right user.</Text>
            </TitledCard>
          )
        }
      />
      <ConfirmDialog
        isOpen={isAsking}
        title="Match names with users?"
        text="Assets given earlier carry only a typed name. Where exactly one user has that name, the asset is put on them and shows under their My Assets."
        confirmLabel="Match"
        confirmIcon={Link2}
        confirmVariant="default"
        isBusy={busyWith !== null}
        onConfirm={matchNames}
        onCancel={() => setIsAsking(false)}
      />
    </View>
  );
}
