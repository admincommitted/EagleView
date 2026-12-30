import type { LucideIcon } from 'lucide-react-native';
import { FlatList, Pressable, View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { BottomSheet } from './BottomSheet';
import { ListSkeleton } from './ListSkeleton';
import { Notice } from './Notice';
import { SearchInput } from './SearchInput';

interface PickerSheetProps<Item> {
  title: string;
  icon: LucideIcon;
  searchPlaceholder: string;
  search: string;
  onSearch: (text: string) => void;
  items: Item[];
  /** what a row says: its name, and a smaller line below */
  textOf: (item: Item) => { name: string; detail?: string };
  emptyText: string;
  error?: string;
  isLoading?: boolean;
  onChoose: (item: Item) => void;
  onClose: () => void;
}

/** A sheet from the bottom to search a list and choose one of it. */
export function PickerSheet<Item extends { id: number }>({
  title,
  icon,
  searchPlaceholder,
  search,
  onSearch,
  items,
  textOf,
  emptyText,
  error = '',
  isLoading = false,
  onChoose,
  onClose,
}: PickerSheetProps<Item>) {
  const keyboardHeight = useKeyboardHeight();

  return (
    <BottomSheet title={title} className="h-3/4" onClose={onClose}>
      <View className="gap-1 p-3 pt-1">
        <SearchInput value={search} onChangeText={onSearch} placeholder={searchPlaceholder} />
        {error !== '' && <Notice tone="error">{error}</Notice>}
      </View>
      <FlatList
        data={error ? [] : items}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: keyboardHeight }}
        renderItem={({ item }) => {
          const { name, detail } = textOf(item);
          return (
            <Pressable
              role="button"
              accessibilityLabel={`Choose ${name}`}
              onPress={() => onChoose(item)}
              className="flex-row items-center gap-3 border-b border-border px-3 py-2 active:bg-accent"
            >
              <Icon as={icon} size={18} className="text-muted-foreground" />
              <View className="flex-1">
                <Text numberOfLines={1} className="text-sm font-medium">
                  {name}
                </Text>
                {Boolean(detail) && (
                  <Text numberOfLines={1} className="text-xs text-muted-foreground">
                    {detail}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <>
            {isLoading && <ListSkeleton label="Loading the list" />}
            {!isLoading && !error && (
              <Text className="p-4 text-center text-[13px] text-muted-foreground">{emptyText}</Text>
            )}
          </>
        }
      />
    </BottomSheet>
  );
}
