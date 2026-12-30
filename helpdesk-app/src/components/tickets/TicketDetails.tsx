import type { ReactNode } from 'react';
import { ShoppingCart } from 'lucide-react-native';
import { View } from 'react-native';
import { ContactCard } from '@/components/common/ContactCard';
import { Facts, type Fact } from '@/components/common/Facts';
import { RemovableFiles } from '@/components/common/RemovableFiles';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { PurchaseStage } from '@/constants/tickets';
import type { TicketControl } from '@/hooks/useTicket';
import { ageText, dayAndTime, isLive, lateText } from '@/lib/ticketText';
import type { MachineCard, TicketDetail, TicketPurchase } from '@/types/helpdesk';
import { ManageTicket } from './ManageTicket';

/** Everything about the ticket besides the conversation. */
export function TicketDetails({ ticket, control }: { ticket: TicketDetail; control: TicketControl }) {
  const facts: Fact[] = [
    { label: 'Given to', value: ticket.assignedToName || 'Nobody yet' },
    { label: 'Category', value: [ticket.type, ticket.categoryName].filter(Boolean).join(' / ') },
    { label: 'Raised by', value: ticket.createdByName },
    { label: 'Raised on', value: dayAndTime(ticket.createdAt) },
    { label: 'Branch', value: ticket.branch },
    { label: 'Department', value: ticket.department },
    { label: 'Asset', value: ticket.assetTag },
    { label: 'Waiting', value: isLive(ticket) ? ageText(ticket.ageDays) : null },
    { label: 'Late by', value: ticket.overdueHours > 0 ? lateText(ticket.overdueHours) : null },
    { label: 'Opened again', value: ticket.reopenCount ? `${ticket.reopenCount} time(s)` : null },
    { label: 'What was done', value: ticket.resolution },
  ];

  return (
    <View className="gap-3">
      {ticket.raisedBy && !ticket.isMine && <ContactCard person={ticket.raisedBy} about="Raised this ticket" />}
      {(ticket.actions.change || ticket.actions.assign) && <ManageTicket ticket={ticket} control={control} />}
      <Section title="Ticket">
        <Facts facts={facts} />
      </Section>
      {ticket.machine && <Machine machine={ticket.machine} />}
      {ticket.files.length > 0 && (
        <Section title="Files">
          <RemovableFiles
            files={ticket.files}
            mayRemove={(file) => file.mayRemove}
            isRemoving={control.busyWith === 'removeFile'}
            onRemove={(file) => control.removeFile(file.id)}
          />
        </Section>
      )}
      {ticket.purchases.length > 0 && <Purchases purchases={ticket.purchases} />}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="gap-2.5 px-3">
      <Text className="text-sm font-semibold">{title}</Text>
      {children}
    </Card>
  );
}

function Machine({ machine }: { machine: MachineCard }) {
  const facts: Fact[] = [
    { label: 'Name', value: machine.name },
    ...machine.lines,
    { label: 'Brand / Model', value: machine.brand },
    { label: 'Serial No.', value: machine.serialNo },
    { label: 'Location', value: machine.location },
  ];
  return (
    <Section title="Asset">
      <Facts facts={facts} />
    </Section>
  );
}

const PURCHASE_COLOUR: Record<PurchaseStage, string> = {
  REQUESTED: 'text-orange-600',
  ORDERED: 'text-primary',
  RECEIVED: 'text-green-600',
  NOT_APPROVED: 'text-destructive',
  CANCELLED: 'text-destructive',
};

function Purchases({ purchases }: { purchases: TicketPurchase[] }) {
  return (
    <Section title="Purchase for this ticket">
      {purchases.map((purchase, index) => (
        <View key={purchase.poNumber ?? index} className="flex-row gap-2">
          <Icon as={ShoppingCart} size={16} className={PURCHASE_COLOUR[purchase.stage]} />
          <View className="flex-1">
            <Text className="text-[13px] font-medium">{purchase.text}</Text>
            {purchase.poNumber && (
              <Text className="text-xs text-muted-foreground">
                {[purchase.poNumber, purchase.status, purchase.byName && `made by ${purchase.byName}`]
                  .filter(Boolean)
                  .join(' - ')}
              </Text>
            )}
          </View>
        </View>
      ))}
    </Section>
  );
}
