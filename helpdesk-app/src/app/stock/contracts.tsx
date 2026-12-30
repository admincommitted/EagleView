import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { FloatingAddButton, useAddButtonSpace } from '@/components/common/AddButton';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { FilterPanel } from '@/components/common/FilterPanel';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SelectField } from '@/components/common/SelectField';
import { ContractCard } from '@/components/stock/ContractCard';
import { ANY, CONTRACT_FILTERS, CONTRACT_TYPES } from '@/constants/assets';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';

const TYPE_OPTIONS = [{ value: ANY, label: 'All types' }, ...CONTRACT_TYPES];

const openForm = (id?: number) => router.push({ pathname: '/stock/contract-form', params: id ? { id } : {} });

/** AMC, insurance, rent ... with the assets each covers; the one that ends first is on top. */
export default function ContractsScreen() {
  const rights = useHelpdeskStore((state) => state.purchase.assets);
  const [status, setStatus] = useState(CONTRACT_FILTERS[0].value);
  const [type, setType] = useState(ANY);
  const {
    data: contracts,
    error,
    isRefreshing,
    refresh,
  } = useLoadOnFocus(useCallback(() => assetApi.contracts({ status, type }), [status, type]));
  const addButtonSpace = useAddButtonSpace();
  const mayOpen = rights.edit || rights.remove;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Contracts" showBack />
      <View className="border-b border-border">
        <FilterChips options={CONTRACT_FILTERS} value={status} onChange={setStatus} />
        <FilterPanel>
          <SelectField placeholder="All types" options={TYPE_OPTIONS} value={type} onChange={setType} />
        </FilterPanel>
      </View>
      <DataList
        items={contracts}
        keyOf={(contract) => contract.id}
        renderItem={(contract) => (
          <ContractCard contract={contract} onPress={mayOpen ? () => openForm(contract.id) : undefined} />
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="contract"
        emptyIcon="contract"
        emptyText="No contract here"
        bottomSpace={rights.add ? addButtonSpace : undefined}
      />
      {rights.add && <FloatingAddButton label="New contract" onPress={() => openForm()} />}
    </View>
  );
}
