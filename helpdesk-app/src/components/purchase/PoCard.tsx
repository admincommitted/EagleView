import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { PO_STATUS_LOOK } from '@/constants/purchase';
import { itemsText, rupees } from '@/lib/purchaseText';
import { dayOf } from '@/lib/ticketText';
import type { PurchaseOrder } from '@/types/purchase';
import { PoStatusBadge, UrgentBadge } from './PoStatusBadge';

/** A purchase order in short; pressing it opens the whole of it. */
export function PoCard({ order }: { order: PurchaseOrder }) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={`Open ${order.poNumber}`}
      onPress={() => router.push({ pathname: '/po/[id]', params: { id: order.id } })}
      className="active:opacity-70"
    >
      <Card tone={PO_STATUS_LOOK[order.status].tone} className="gap-1 px-3 py-2.5">
        <View className="flex-row items-center gap-2">
          <Text className="text-xs font-semibold text-primary">{order.poNumber}</Text>
          <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
            {dayOf(order.submittedAt ?? order.createdAt)}
          </Text>
          <UrgentBadge priority={order.priority} />
          <PoStatusBadge status={order.status} />
        </View>
        <View className="flex-row items-center gap-3">
          <Text numberOfLines={1} className="flex-1 text-sm font-semibold">
            {order.Vendor?.vendorName ?? 'No vendor'}
          </Text>
          <Text className="text-sm font-bold">{rupees(order.totalAmount)}</Text>
        </View>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {[itemsText(order), order.branch].filter(Boolean).join('  |  ')}
        </Text>
      </Card>
    </Pressable>
  );
}
