import { useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { FloatingAddButton, useAddButtonSpace } from '@/components/common/AddButton';
import { DataList } from '@/components/common/DataList';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { RecordCard } from '@/components/common/RecordCard';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { isInUse } from '@/lib/assetText';
import { assetApi } from '@/services/assetApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';

const openForm = (id?: number) => router.push({ pathname: '/stock/category-form', params: id ? { id } : {} });

async function fetchCategories() {
  const [categories, assets] = await Promise.all([assetApi.categories(), assetApi.assets()]);
  return categories.map((category) => ({
    ...category,
    assetCount: assets.filter((asset) => asset.categoryId === category.id && isInUse(asset)).length,
  }));
}

/** The kinds of asset, and the boxes each kind has besides the usual ones. */
export default function AssetCategoriesScreen() {
  const rights = useHelpdeskStore((state) => state.purchase.assets);
  const { data: categories, error, isRefreshing, refresh } = useLoadOnFocus(fetchCategories);
  const [search, setSearch] = useState('');
  const addButtonSpace = useAddButtonSpace();
  const typed = search.trim().toLowerCase();
  const mayOpen = rights.edit || rights.remove;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Asset Categories" showBack>
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Name, code or group" />
      </ScreenHeader>
      <DataList
        items={
          categories &&
          categories.filter(({ name, code, groupName }) => `${name} ${code} ${groupName}`.toLowerCase().includes(typed))
        }
        keyOf={(category) => category.id}
        renderItem={(category) => (
          <RecordCard
            code={category.code}
            date={category.groupName}
            title={category.name}
            onPress={mayOpen ? () => openForm(category.id) : undefined}
            badge={
              <Badge variant={category.isActive ? 'info' : 'neutral'}>
                <Text>{category.isActive ? `${category.assetCount} in use` : 'Not active'}</Text>
              </Badge>
            }
            facts={[
              { label: 'Kept as', value: category.trackBy === 'COUNT' ? 'Count per place' : null },
              { label: 'Boxes', value: category.fields.map((field) => field.label).join(', ') },
            ]}
          />
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="category"
        nouns="categories"
        emptyIcon="tags"
        emptyText="No category matches"
        bottomSpace={rights.add ? addButtonSpace : undefined}
      />
      {rights.add && <FloatingAddButton label="New category" onPress={() => openForm()} />}
    </View>
  );
}
