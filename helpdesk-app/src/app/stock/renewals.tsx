import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { DaysLeftBadge } from '@/components/stock/DaysLeftBadge';
import { RecordCard } from '@/components/common/RecordCard';
import { RENEWAL_FILTERS } from '@/constants/assets';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { openAsset } from '@/lib/assetNavigation';
import { dayText } from '@/lib/assetText';
import { assetApi } from '@/services/assetApi';
import type { Renewal } from '@/types/asset';

const FIRST_DAYS = '60';

const openRenewal = (renewal: Renewal) =>
  renewal.assetId ? openAsset(renewal.assetId) : router.push('/stock/contracts');

/** Warranties, contracts, insurances, services ... that end soon or have ended. */
export default function RenewalsScreen() {
  const [days, setDays] = useState(FIRST_DAYS);
  const {
    data: renewals,
    error,
    isRefreshing,
    refresh,
  } = useLoadOnFocus(useCallback(() => assetApi.renewals(days), [days]));
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Renewals" showBack />
      <View className="border-b border-border">
        <FilterChips options={RENEWAL_FILTERS} value={days} onChange={setDays} />
      </View>
      <DataList
        items={renewals}
        keyOf={(renewal) => renewal.key}
        renderItem={(renewal) => (
          <RecordCard
            code={renewal.label}
            date={dayText(renewal.date)}
            title={renewal.assetName}
            badge={<DaysLeftBadge daysLeft={renewal.daysLeft} />}
            onPress={() => openRenewal(renewal)}
            facts={[
              { label: 'Code', value: renewal.assetTag },
              { label: 'Held by', value: renewal.assignedTo },
              { label: 'Branch', value: renewal.branch },
            ]}
          />
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="date"
        emptyIcon="calendar"
        emptyText="Nothing comes due in these days"
      />
    </View>
  );
}
