import { useState } from 'react';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, RefreshControl, SectionList, View } from 'react-native';
import { FloatingAddButton, useAddButtonSpace } from '@/components/common/AddButton';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { CATEGORY_TYPES } from '@/constants/categories';
import { cn } from '@/lib/utils';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { Category } from '@/types/helpdesk';

const openForm = (id?: number) => router.push({ pathname: '/categories/form', params: id ? { id } : {} });

function CategoryRow({ category }: { category: Category }) {
  const hasResolver = category.resolvers.length > 0;
  return (
    <Pressable
      role="button"
      accessibilityLabel={`Edit ${category.name}`}
      onPress={() => openForm(category.id)}
      className="flex-row items-center gap-2 border-b border-border px-3 py-2.5 active:bg-accent"
    >
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className={cn('text-sm font-semibold', !category.isActive && 'text-muted-foreground')}>
          {category.name}
        </Text>
        <Text numberOfLines={1} className={cn('text-xs', hasResolver ? 'text-muted-foreground' : 'text-destructive')}>
          {hasResolver ? category.resolvers.join(', ') : 'Nobody - the incharge is told'}
        </Text>
      </View>
      {!category.isActive && (
        <Badge variant="neutral">
          <Text>Switched off</Text>
        </Badge>
      )}
      <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
    </Pressable>
  );
}

export default function CategoriesScreen() {
  const bottomSpace = useAddButtonSpace();
  const { me, loadMe } = useHelpdeskStore();
  const [search, setSearch] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = async () => {
    setIsRefreshing(true);
    await loadMe();
    setIsRefreshing(false);
  };

  const typed = search.trim().toLowerCase();
  const found = (me?.categories ?? []).filter((category) =>
    [category.name, ...category.resolvers].some((text) => text.toLowerCase().includes(typed)),
  );
  const sections = CATEGORY_TYPES.map((type) => ({
    title: type.label,
    data: found.filter((category) => category.type === type.value),
  })).filter((section) => section.data.length > 0);

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Categories" showBack>
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Search category or person" />
      </ScreenHeader>
      <SectionList
        sections={sections}
        keyExtractor={(category) => String(category.id)}
        renderItem={({ item }) => <CategoryRow category={item} />}
        renderSectionHeader={({ section }) => (
          <Text className="bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
            {section.title} ({section.data.length})
          </Text>
        )}
        ListEmptyComponent={
          <Text className="p-6 text-center text-[13px] text-muted-foreground">
            {typed ? 'No category matches' : 'No category yet'}
          </Text>
        }
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        keyboardShouldPersistTaps="handled"
      />
      <FloatingAddButton label="New category" onPress={() => openForm()} />
    </View>
  );
}
