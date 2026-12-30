import { Mail, Phone } from 'lucide-react-native';
import { View } from 'react-native';
import { Facts } from '@/components/common/Facts';
import { FileTile } from '@/components/common/FileTile';
import { TitledCard } from '@/components/common/TitledCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { callPerson, mailPerson } from '@/lib/contact';
import { itemDraftOf, rupees, totalsOf } from '@/lib/purchaseText';
import { dayAndTime } from '@/lib/ticketText';
import { PO_STATUS_LOOK } from '@/constants/purchase';
import { cn } from '@/lib/utils';
import type { PurchaseOrder, Vendor } from '@/types/purchase';
import { PoItemLine, PoTotals } from './PoItemLine';
import { PoStatusBadge, UrgentBadge } from './PoStatusBadge';

/** The whole of a purchase order. */
export function PoDetails({ order }: { order: PurchaseOrder }) {
  const { quoteFilePath, directorRemarks } = order;
  return (
    <>
      <Card tone={PO_STATUS_LOOK[order.status].tone} className="gap-2.5 px-3">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-xl font-bold">{rupees(order.totalAmount)}</Text>
          <UrgentBadge priority={order.priority} />
          <PoStatusBadge status={order.status} />
        </View>
        <Facts
          facts={[
            { label: 'Submitted on', value: dayAndTime(order.submittedAt ?? order.createdAt) },
            { label: 'Made by', value: order.createdByName },
            { label: 'Branch', value: order.branch },
            { label: 'Category', value: order.category },
            { label: 'Remarks', value: order.justification },
          ]}
        />
      </Card>
      {Boolean(directorRemarks) && (
        <TitledCard title="Director's decision">
          <Text
            selectable
            className={cn(
              'text-[13px] font-medium',
              order.status === 'Approved' ? 'text-green-700 dark:text-green-300' : 'text-destructive',
            )}
          >
            {directorRemarks}
          </Text>
          <Text className="text-xs text-muted-foreground">{dayAndTime(order.actionAt ?? order.updatedAt)}</Text>
        </TitledCard>
      )}
      <TitledCard title={`Items (${order.items.length})`}>
        {order.items.map((item) => (
          <PoItemLine key={item.id} item={itemDraftOf(item)} isReceived={item.isReceived} />
        ))}
        <PoTotals gst={totalsOf(order.items).gst} total={order.totalAmount} />
      </TitledCard>
      {order.Vendor && <VendorCard vendor={order.Vendor} />}
      {quoteFilePath && (
        <TitledCard title="Quotation">
          <View className="items-start">
            <FileTile file={{ id: order.id, name: quotationName(quoteFilePath), url: quoteFilePath }} />
          </View>
        </TitledCard>
      )}
    </>
  );
}

/** The server puts the time before the name of the file. */
const quotationName = (path: string) => path.split('/').pop()?.replace(/^\d+-/, '') || 'Quotation';

function VendorCard({ vendor }: { vendor: Vendor }) {
  const { phone, contactEmail } = vendor;
  return (
    <TitledCard title="Vendor">
      <Text className="text-sm font-semibold">{vendor.vendorName}</Text>
      <Facts
        facts={[
          { label: 'GST number', value: vendor.gstNumber },
          { label: 'Phone', value: phone },
          { label: 'E-mail', value: contactEmail },
          { label: 'Address', value: vendor.address },
        ]}
      />
      {(phone || contactEmail) && (
        <View className="flex-row gap-2">
          {phone && (
            <Button icon={Phone} variant="secondary" size="sm" className="flex-1" onPress={() => callPerson(phone)}>
              <Text>Call</Text>
            </Button>
          )}
          {contactEmail && (
            <Button
              icon={Mail}
              variant="secondary"
              size="sm"
              className="flex-1"
              onPress={() => mailPerson(contactEmail)}
            >
              <Text>E-mail</Text>
            </Button>
          )}
        </View>
      )}
    </TitledCard>
  );
}
