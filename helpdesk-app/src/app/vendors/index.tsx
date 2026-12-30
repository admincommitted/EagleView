import { useState } from 'react';
import { router } from 'expo-router';
import { Building2, ChevronRight } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { FloatingAddButton, useAddButtonSpace } from '@/components/common/AddButton';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { ListSkeleton } from '@/components/common/ListSkeleton';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { vendorLine, vendorMatches } from '@/lib/vendorText';
import { purchaseApi } from '@/services/purchaseApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { Vendor } from '@/types/purchase';

const openForm = (id?: number) => router.push({ pathname: '/vendors/form', params: id ? { id } : {} });

function VendorRow({ vendor, onPress }: { vendor: Vendor; onPress?: () => void }) {
  const numbers = vendorLine(vendor);
  const place = [vendor.contactEmail, vendor.address].filter(Boolean).join('  |  ');
  return (
    <Pressable
      role={onPress && 'button'}
      accessibilityLabel={onPress && `Open ${vendor.vendorName}`}
      disabled={!onPress}
      onPress={onPress}
      className="flex-row items-center gap-3 border-b border-border px-3 py-2.5 active:bg-accent"
    >
      <View className="rounded-lg bg-secondary p-2">
        <Icon as={Building2} size={16} className="text-secondary-foreground" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text numberOfLines={1} className="text-sm font-semibold">
          {vendor.vendorName}
        </Text>
        {numbers !== '' && <Text className="text-xs text-muted-foreground">{numbers}</Text>}
        {place !== '' && (
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {place}
          </Text>
        )}
      </View>
      {onPress && <Icon as={ChevronRight} size={18} className="text-muted-foreground" />}
    </Pressable>
  );
}

export default function VendorsScreen() {
  const rights = useHelpdeskStore((state) => state.purchase.vendors);
  const { data: vendors, error, isRefreshing, refresh } = useLoadOnFocus(purchaseApi.vendors);
  const [search, setSearch] = useState('');
  const bottomSpace = useAddButtonSpace();
  const found = (vendors ?? []).filter((vendor) => vendorMatches(vendor, search));
  const mayOpen = rights.edit || rights.remove;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={vendors ? `Vendor Master (${vendors.length})` : 'Vendor Master'} showBack>
        <SearchInput
          onHeader
          value={search}
          onChangeText={setSearch}
          placeholder="Name, GST number, phone or address"
        />
      </ScreenHeader>
      <FlatList
        data={found}
        keyExtractor={(vendor) => String(vendor.id)}
        renderItem={({ item }) => <VendorRow vendor={item} onPress={mayOpen ? () => openForm(item.id) : undefined} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
        ListHeaderComponent={
          error ? (
            <View className="p-3">
              <Notice tone="error">{error}</Notice>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <>
            {!vendors && !error && <ListSkeleton label="Loading the vendors" />}
            {vendors && <EmptyMessage icon="shop" text={search.trim() ? 'No vendor matches' : 'No vendor yet'} />}
          </>
        }
      />
      {rights.add && <FloatingAddButton label="New vendor" onPress={() => openForm()} />}
    </View>
  );
}
