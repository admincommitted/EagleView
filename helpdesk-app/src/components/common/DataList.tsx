import type { ReactElement, ReactNode } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { Text } from '@/components/ui/text';
import { useBottomInset } from '@/hooks/useBottomInset';
import { CardsSkeleton } from './CardsSkeleton';
import { EmptyMessage, type EmptyIcon } from './EmptyMessage';
import { LoadError } from './LoadError';
import { Notice } from './Notice';

interface DataListProps<Item> {
  /** null while it is loading */
  items: Item[] | null;
  keyOf: (item: Item) => string | number;
  renderItem: (item: Item) => ReactElement;
  error: string;
  isRefreshing: boolean;
  onRefresh: () => void;
  /** what they are called: one, and several when that is not just an s more */
  noun: string;
  nouns?: string;
  emptyIcon: EmptyIcon;
  emptyText: string;
  /** above the rows, and scrolling with them */
  header?: ReactNode;
  /** free space at the end, for a floating + */
  bottomSpace?: number;
}

/** A list of cards from the server: how many there are, the loading shapes, the error and the empty message. */
export function DataList<Item>({
  items,
  keyOf,
  renderItem,
  error,
  isRefreshing,
  onRefresh,
  noun,
  nouns = `${noun}s`,
  emptyIcon,
  emptyText,
  header,
  bottomSpace,
}: DataListProps<Item>) {
  const bottomInset = useBottomInset();
  const count = items?.length ?? 0;
  return (
    <FlatList
      data={items ?? []}
      keyExtractor={(item) => String(keyOf(item))}
      renderItem={({ item }) => renderItem(item)}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: bottomSpace ?? bottomInset + 12 }}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
      ListHeaderComponent={
        <>
          {header}
          {items && error !== '' && <Notice tone="error">{error}</Notice>}
          {count > 0 && (
            <Text className="text-xs text-muted-foreground">
              {count} {count === 1 ? noun : nouns}
            </Text>
          )}
        </>
      }
      ListEmptyComponent={
        <>
          {!items && error !== '' && <LoadError error={error} onRetry={onRefresh} />}
          {!items && !error && <CardsSkeleton label={`Loading the ${nouns}`} />}
          {items && <EmptyMessage icon={emptyIcon} text={emptyText} />}
        </>
      }
    />
  );
}
