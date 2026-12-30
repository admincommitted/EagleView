import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { STATUS_TEXT } from '@/constants/tickets';
import { dayAndTime } from '@/lib/ticketText';
import { cn } from '@/lib/utils';
import type { TicketDetail, TicketEvent, TicketFile } from '@/types/helpdesk';
import { FileTile } from '@/components/common/FileTile';

type TimelineItem = { at: number; key: string } & ({ event: TicketEvent } | { file: TicketFile });

/** Everything that was written, sent and done on the ticket, oldest first. A file follows the message it came with. */
const timelineOf = (ticket: TicketDetail): TimelineItem[] =>
  [
    ...ticket.events.map((event) => ({ at: Date.parse(event.createdAt), key: `event-${event.id}`, event })),
    ...ticket.files.map((file) => ({ at: Date.parse(file.createdAt), key: `file-${file.id}`, file })),
  ].sort((one, other) => one.at - other.at);

const doneText = (event: TicketEvent) => {
  if (event.kind === 'STATUS' && event.toStatus) return `set it to ${STATUS_TEXT[event.toStatus]}`;
  if (event.kind === 'CHANGED') return 'changed the ticket';
  if (event.kind === 'PURCHASE') return 'raised a purchase request for this ticket';
  if (event.kind === 'CREATED') return 'raised the ticket';
  return '';
};

export function TicketTimeline({ ticket, userId }: { ticket: TicketDetail; userId?: number }) {
  return (
    <View className="gap-2.5">
      {timelineOf(ticket).map((item) => {
        if ('file' in item) {
          return (
            <Side key={item.key} isMine={item.file.byId === userId}>
              <FileTile file={item.file} />
            </Side>
          );
        }
        const { event } = item;
        // the ticket's own details are its first message
        const message = event.kind === 'CREATED' ? ticket.description : event.text;
        const isMessage = event.kind === 'COMMENT' || (event.kind === 'CREATED' && message);
        return isMessage ? (
          <Bubble key={item.key} event={event} text={message ?? ''} isMine={event.byId === userId} />
        ) : (
          <WhatHappened key={item.key} event={event} text={event.kind === 'CREATED' ? null : event.text} />
        );
      })}
    </View>
  );
}

function Side({ isMine, children }: { isMine: boolean; children: ReactNode }) {
  return (
    <View className={cn('max-w-[85%] gap-0.5', isMine ? 'items-end self-end' : 'items-start self-start')}>
      {children}
    </View>
  );
}

function Bubble({ event, text, isMine }: { event: TicketEvent; text: string; isMine: boolean }) {
  return (
    <Side isMine={isMine}>
      {!isMine && <Text className="px-1 text-xs font-semibold">{event.byName || 'Someone'}</Text>}
      <View
        className={cn(
          'rounded-2xl px-3 py-2',
          isMine ? 'rounded-br-md bg-primary' : 'rounded-bl-md border border-border bg-card',
        )}
      >
        <Text selectable className={cn('text-sm', isMine && 'text-primary-foreground')}>
          {text}
        </Text>
      </View>
      <Text className="px-1 text-[11px] text-muted-foreground">{dayAndTime(event.createdAt)}</Text>
    </Side>
  );
}

function WhatHappened({ event, text }: { event: TicketEvent; text: string | null }) {
  return (
    <View className="items-center gap-0.5 px-4">
      <Text className="text-center text-xs text-muted-foreground">
        <Text className="text-xs font-semibold">{event.byName || 'Someone'}</Text> {doneText(event)}
        {event.kind === 'ASSIGNED' && text}
      </Text>
      {event.kind !== 'ASSIGNED' && Boolean(text) && (
        <Text selectable className="text-center text-[13px]">
          {text}
        </Text>
      )}
      <Text className="text-[11px] text-muted-foreground">{dayAndTime(event.createdAt)}</Text>
    </View>
  );
}
