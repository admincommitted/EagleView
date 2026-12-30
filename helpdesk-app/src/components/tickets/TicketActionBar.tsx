import { useState } from 'react';
import { Hand } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import type { TicketStatus } from '@/constants/tickets';
import type { TicketControl } from '@/hooks/useTicket';
import { isLive, moveOf } from '@/lib/ticketText';
import type { TicketDetail } from '@/types/helpdesk';
import { MoveDialog } from './MoveDialog';

const MOVE_ORDER: TicketStatus[] = ['RESOLVED', 'IN_PROGRESS', 'WAITING', 'CLOSED', 'OPEN'];

/** The steps this user may take on the ticket now; the likeliest one is blue. */
export function TicketActionBar({ ticket, control }: { ticket: TicketDetail; control: TicketControl }) {
  const [asking, setAsking] = useState<TicketStatus | null>(null);
  const { take, moves } = ticket.actions;
  if (!take && moves.length === 0) return null;

  const buttons = MOVE_ORDER.filter((status) => moves.includes(status)).map((status) => moveOf(ticket, status));
  // giving a live ticket up is never the likeliest step
  const mainStatus = take ? null : buttons.find((move) => !(move.status === 'CLOSED' && isLive(ticket)))?.status;
  const press = (status: TicketStatus) => {
    if (moveOf(ticket, status).dialog) setAsking(status);
    else void control.move(status, '');
  };

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 8 }}
      >
        {take && (
          <Button
            icon={Hand}
            size="sm"
            isLoading={control.busyWith === 'take'}
            disabled={control.busyWith !== null}
            onPress={control.take}
          >
            <Text>Take ticket</Text>
          </Button>
        )}
        {buttons.map((move) => (
          <Button
            key={move.status}
            icon={move.icon}
            size="sm"
            variant={move.status === mainStatus ? 'default' : 'outline'}
            disabled={control.busyWith !== null}
            onPress={() => press(move.status)}
          >
            <Text>{move.label}</Text>
          </Button>
        ))}
      </ScrollView>
      {asking && moves.includes(asking) && (
        <MoveDialog move={moveOf(ticket, asking)} control={control} onClose={() => setAsking(null)} />
      )}
    </>
  );
}
