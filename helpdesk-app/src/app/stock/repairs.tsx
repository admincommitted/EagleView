import { useCallback, useState } from 'react';
import { PackageCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { FilterPanel, PeriodFields } from '@/components/common/FilterPanel';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { RepairCard } from '@/components/stock/RepairCard';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { REPAIR_FILTERS } from '@/constants/assets';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { openAssetAction } from '@/lib/assetNavigation';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';

const WITH_VENDOR = 'OPEN';

/** What is out for repair, and what came back. */
export default function RepairsScreen() {
  const mayClose = useHelpdeskStore((state) => state.purchase.assets.add);
  const [status, setStatus] = useState(WITH_VENDOR);
  const [period, setPeriod] = useState({ from: '', to: '' });
  const {
    data: repairs,
    error,
    isRefreshing,
    refresh,
  } = useLoadOnFocus(useCallback(() => assetApi.repairs({ status, ...period }), [status, period]));

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Repairs" showBack />
      <View className="border-b border-border">
        <FilterChips options={REPAIR_FILTERS} value={status} onChange={setStatus} />
        {status !== WITH_VENDOR && (
          <FilterPanel>
            <PeriodFields {...period} onChange={(changes) => setPeriod((current) => ({ ...current, ...changes }))} />
          </FilterPanel>
        )}
      </View>
      <DataList
        items={repairs}
        keyOf={(repair) => repair.id}
        renderItem={(repair) => (
          <RepairCard repair={repair}>
            {mayClose && repair.status === 'OPEN' && (
              <Button
                icon={PackageCheck}
                variant="secondary"
                size="sm"
                onPress={() => openAssetAction('repairBack', [repair.assetId])}
              >
                <Text>Back from repair</Text>
              </Button>
            )}
          </RepairCard>
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="repair"
        emptyIcon="repair"
        emptyText={status === WITH_VENDOR ? 'Nothing is out for repair' : 'No repair found'}
      />
    </View>
  );
}
