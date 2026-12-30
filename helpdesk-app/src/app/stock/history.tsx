import { useCallback, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react-native';
import { View } from 'react-native';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { FieldPair, FilterPanel, PeriodFields } from '@/components/common/FilterPanel';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { TextField } from '@/components/common/TextField';
import { HistoryCard } from '@/components/stock/HistoryCard';
import { ANY, HISTORY_FILTERS } from '@/constants/assets';
import { useDebounced } from '@/hooks/useDebounced';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { monthStartIso } from '@/lib/dates';
import { assetApi } from '@/services/assetApi';

/** Every movement of every asset; it starts with this month. */
export default function AssetHistoryScreen() {
  const [action, setAction] = useState(ANY);
  const [period, setPeriod] = useState(() => ({ from: monthStartIso(), to: '' }));
  const [names, setNames] = useState({ person: '', department: '' });
  const [showFilters, setShowFilters] = useState(false);
  // not a call for every letter
  const person = useDebounced(names.person.trim());
  const department = useDebounced(names.department.trim());
  const {
    data: lines,
    error,
    isRefreshing,
    refresh,
  } = useLoadOnFocus(
    useCallback(
      () => assetApi.history({ action: action === ANY ? '' : action, ...period, person, department }),
      [action, period, person, department],
    ),
  );

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title="Asset History"
        showBack
        right={
          <HeaderButton
            icon={SlidersHorizontal}
            label={showFilters ? 'Hide the filters' : 'More filters'}
            onPress={() => setShowFilters((current) => !current)}
          />
        }
      />
      <View className="border-b border-border">
        <FilterChips options={HISTORY_FILTERS} value={action} onChange={setAction} />
        <FilterPanel>
          <PeriodFields {...period} onChange={(changes) => setPeriod((current) => ({ ...current, ...changes }))} />
          {showFilters && (
            <FieldPair>
              <TextField
                label="Employee"
                placeholder="Name"
                value={names.person}
                onChangeText={(text) => setNames((current) => ({ ...current, person: text }))}
              />
              <TextField
                label="Department"
                placeholder="Name"
                value={names.department}
                onChangeText={(text) => setNames((current) => ({ ...current, department: text }))}
              />
            </FieldPair>
          )}
        </FilterPanel>
      </View>
      <DataList
        items={lines}
        keyOf={(line) => line.id}
        renderItem={(line) => <HistoryCard line={line} />}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="movement"
        emptyIcon="history"
        emptyText="Nothing in these days"
      />
    </View>
  );
}
