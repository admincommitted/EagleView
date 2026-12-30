import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { BranchFilter } from '@/components/common/BranchFilter';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { FilterPanel, PeriodFields } from '@/components/common/FilterPanel';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { ANY } from '@/constants/assets';
import { CONSUMPTION_FILTERS, type ConsumptionGroup } from '@/constants/consumables';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { consumptionTotals, totalValue, withUnit, type ConsumptionTotal } from '@/lib/consumableText';
import { monthStartIso } from '@/lib/dates';
import { rupees } from '@/lib/purchaseText';
import { consumableApi } from '@/services/consumableApi';

const slipsText = (slips: number) => `${slips} slip${slips === 1 ? '' : 's'}`;

function ConsumptionCard({ total }: { total: ConsumptionTotal }) {
  return (
    <Card className="gap-1.5 px-3 py-2.5">
      <View className="flex-row gap-3">
        <Text className="flex-1 text-sm font-semibold">{total.name}</Text>
        <Text className="text-sm font-semibold text-primary">{rupees(total.value)}</Text>
      </View>
      {total.lines.map((line) => (
        <View key={line.itemId} className="flex-row gap-3">
          <Text className="flex-1 text-[13px] text-muted-foreground">
            {/* by item, the name is in the heading already */}
            {line.item === total.name ? slipsText(line.slips) : `${line.item} (${slipsText(line.slips)})`}
          </Text>
          <Text className="text-[13px] font-medium">{withUnit(line.qty, line.unit)}</Text>
          {total.lines.length > 1 && (
            <Text className="w-24 text-right text-[13px] font-medium">{rupees(line.value)}</Text>
          )}
        </View>
      ))}
    </Card>
  );
}

/** What was issued in a period, by department, employee, branch or item; it starts with this month. */
export default function ConsumptionScreen() {
  const [by, setBy] = useState<ConsumptionGroup>('department');
  const [branch, setBranch] = useState(ANY);
  const [period, setPeriod] = useState(() => ({ from: monthStartIso(), to: '' }));
  const { data, error, isRefreshing, refresh } = useLoadOnFocus(
    useCallback(() => consumableApi.consumption({ by, branch, ...period }), [by, branch, period]),
  );

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Consumption" showBack />
      <View className="border-b border-border">
        <FilterChips options={CONSUMPTION_FILTERS} value={by} onChange={(value) => setBy(value as ConsumptionGroup)} />
        <FilterPanel>
          <PeriodFields {...period} onChange={(changes) => setPeriod((current) => ({ ...current, ...changes }))} />
          <BranchFilter anyValue={ANY} value={branch} onChange={setBranch} />
        </FilterPanel>
      </View>
      <DataList
        items={data && consumptionTotals(data)}
        keyOf={(total) => total.name}
        renderItem={(total) => <ConsumptionCard total={total} />}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun={by}
        nouns={by === 'branch' ? 'branches' : undefined}
        header={
          data && data.length > 0 && <Text className="text-[13px] font-semibold">Total {rupees(totalValue(data))}</Text>
        }
        emptyIcon="chart"
        emptyText="Nothing issued in these days"
      />
    </View>
  );
}
