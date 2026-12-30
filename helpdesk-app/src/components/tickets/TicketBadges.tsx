import { ToneBadge } from '@/components/common/ToneBadge';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { PRIORITY_TEXT, STATUS_TEXT, STATUS_TONE, type TicketPriority, type TicketStatus } from '@/constants/tickets';
import { lateText } from '@/lib/ticketText';

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <ToneBadge tone={STATUS_TONE[status]} text={STATUS_TEXT[status]} />;
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <Badge variant={priority === 'URGENT' ? 'danger' : 'plain'}>
      <Text>{PRIORITY_TEXT[priority]}</Text>
    </Badge>
  );
}

/** Shows only on a ticket past the time of its priority. */
export function LateBadge({ hours }: { hours: number }) {
  if (hours <= 0) return null;
  return <ToneBadge tone="red" text={`Late by ${lateText(hours)}`} />;
}
