import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Card } from '@/components/ui/card';
import { STATUS_TONE } from '@/constants/tickets';
import { TONES } from '@/constants/tones';
import { cn } from '@/lib/utils';
import { ageText, isLive } from '@/lib/ticketText';
import type { Ticket, TicketScope } from '@/types/helpdesk';
import { LateBadge, PriorityBadge, StatusBadge } from './TicketBadges';

/** A ticket in short, in the colour of its status; pressing it opens the conversation. */
export function TicketRow({ ticket, scope }: { ticket: Ticket; scope: TicketScope }) {
  const { tint, line, edge } = TONES[STATUS_TONE[ticket.status]];
  const about = [ticket.type, ticket.categoryName].filter(Boolean).join(' / ');
  const raisedBy = [ticket.createdByName, ticket.branch].filter(Boolean).join(' - ');
  const givenTo = ticket.assignedToName ? `With ${ticket.assignedToName}` : 'Given to nobody yet';
  return (
    <Pressable
      role="button"
      accessibilityLabel={`Open ${ticket.ticketNo}`}
      onPress={() => router.push({ pathname: '/ticket/[id]', params: { id: ticket.id } })}
      className="active:opacity-70"
    >
      <Card className={cn('gap-1 px-3 py-2.5', line, edge, tint)}>
        <View className="flex-row items-center gap-2">
          <Text className="text-xs font-semibold text-primary">{ticket.ticketNo}</Text>
          <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
            {about}
          </Text>
          {isLive(ticket) && <Text className="text-xs text-muted-foreground">{ageText(ticket.ageDays)}</Text>}
        </View>
        <Text numberOfLines={2} className="text-sm font-semibold">
          {ticket.subject}
        </Text>
        <Text numberOfLines={1} className="text-xs text-muted-foreground">
          {scope === 'mine' ? givenTo : `${raisedBy}  |  ${givenTo}`}
        </Text>
        <View className="flex-row flex-wrap gap-1.5 pt-0.5">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          <LateBadge hours={ticket.overdueHours} />
        </View>
      </Card>
    </Pressable>
  );
}
