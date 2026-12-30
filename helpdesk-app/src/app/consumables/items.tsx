import { useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { FloatingAddButton, useAddButtonSpace } from '@/components/common/AddButton';
import { DataList } from '@/components/common/DataList';
import { RecordCard } from '@/components/common/RecordCard';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { withUnit } from '@/lib/consumableText';
import { consumableApi } from '@/services/consumableApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { ConsumableItem } from '@/types/consumable';

const openForm = (id?: number) => router.push({ pathname: '/consumables/item-form', params: id ? { id } : {} });

const minimumText = (item: ConsumableItem) =>
  Number(item.minLevel) > 0 ? withUnit(item.minLevel, item.unit) : 'No alert';

/** The things that are kept as a count. */
export default function ConsumableItemsScreen() {
  const rights = useHelpdeskStore((state) => state.purchase.consumables);
  const { data: items, error, isRefreshing, refresh } = useLoadOnFocus(consumableApi.items);
  const [search, setSearch] = useState('');
  const addButtonSpace = useAddButtonSpace();
  const mayOpen = rights.edit || rights.remove;
  const typed = search.trim().toLowerCase();

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Consumable Items" showBack>
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Name or category" />
      </ScreenHeader>
      <DataList
        items={items && items.filter((item) => `${item.name} ${item.category ?? ''}`.toLowerCase().includes(typed))}
        keyOf={(item) => item.id}
        renderItem={(item) => (
          <RecordCard
            title={item.name}
            code={item.category ?? ''}
            badge={
              <Badge variant={item.isActive ? 'success' : 'neutral'}>
                <Text>{item.isActive ? 'Active' : 'Not active'}</Text>
              </Badge>
            }
            facts={[
              { label: 'Unit', value: item.unit },
              { label: 'Minimum level', value: minimumText(item) },
            ]}
            onPress={mayOpen ? () => openForm(item.id) : undefined}
          />
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="item"
        emptyIcon="tags"
        emptyText={items?.length ? 'No item matches' : 'No item yet'}
        bottomSpace={rights.add ? addButtonSpace : undefined}
      />
      {rights.add && <FloatingAddButton label="New item" onPress={() => openForm()} />}
    </View>
  );
}
