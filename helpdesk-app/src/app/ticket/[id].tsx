import { useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { RefreshControl, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { LoadError } from '@/components/common/LoadError';
import { Notice } from '@/components/common/Notice';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { TicketActionBar } from '@/components/tickets/TicketActionBar';
import { LateBadge, PriorityBadge, StatusBadge } from '@/components/tickets/TicketBadges';
import { TicketComposer } from '@/components/tickets/TicketComposer';
import { TicketDetails } from '@/components/tickets/TicketDetails';
import { TicketSkeleton } from '@/components/tickets/TicketSkeletons';
import { TicketTimeline } from '@/components/tickets/TicketTimeline';
import { Text } from '@/components/ui/text';
import { STATUS_TONE } from '@/constants/tickets';
import { TONES } from '@/constants/tones';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useTicket } from '@/hooks/useTicket';
import { callPerson } from '@/lib/contact';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

type TicketView = 'chat' | 'details';
const VIEWS: { value: TicketView; label: string }[] = [
  { value: 'chat', label: 'Conversation' },
  { value: 'details', label: 'Details' },
];

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const control = useTicket(Number(id));
  const userId = useAuthStore((state) => state.user?.id);
  const [view, setView] = useState<TicketView>('chat');
  const isTyping = useKeyboardHeight() > 0;
  const page = useRef<ScrollViewInstance>(null);
  const { ticket, error } = control;

  if (!ticket) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title="Ticket" showBack />
        {error ? <LoadError error={error} onRetry={control.load} /> : <TicketSkeleton />}
      </View>
    );
  }

  const isChat = view === 'chat';
  const tone = TONES[STATUS_TONE[ticket.status]];
  const mobile = ticket.isMine ? '' : (ticket.raisedBy?.mobile ?? '');
  const hasActions = ticket.actions.take || ticket.actions.moves.length > 0;
  // the newest message is at the end
  const showNewest = () => {
    if (isChat) page.current?.scrollToEnd({ animated: false });
  };

  return (
    <FormPage>
      <ScreenHeader
        title={ticket.ticketNo}
        showBack
        right={
          mobile !== '' && (
            <HeaderButton icon={Phone} label={`Call ${ticket.createdByName}`} onPress={() => callPerson(mobile)} />
          )
        }
      />
      <View className={cn('gap-2 border-b px-3 py-2.5', tone.tint, tone.line)}>
        <Text numberOfLines={isTyping ? 1 : 3} className="text-[15px] font-semibold">
          {ticket.subject}
        </Text>
        {!isTyping && (
          <>
            <View className="flex-row flex-wrap gap-1.5">
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              <LateBadge hours={ticket.overdueHours} />
            </View>
            <ChoiceField options={VIEWS} value={view} onChange={setView} />
          </>
        )}
      </View>
      <ScrollView
        // each view starts at its own place
        key={view}
        ref={page}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={showNewest}
        onLayout={showNewest}
        contentContainerStyle={{ padding: 12, gap: 12 }}
        refreshControl={<RefreshControl refreshing={control.isRefreshing} onRefresh={control.refresh} />}
      >
        {error !== '' && <Notice tone="error">{error}</Notice>}
        {isChat ? (
          <TicketTimeline ticket={ticket} userId={userId} />
        ) : (
          <TicketDetails ticket={ticket} control={control} />
        )}
      </ScrollView>
      <FormFooter>
        <View className="gap-2">
          {hasActions && !isTyping && <TicketActionBar ticket={ticket} control={control} />}
          {ticket.actions.comment && isChat && <TicketComposer control={control} />}
          {!ticket.actions.comment && (
            <Text className="text-center text-xs text-muted-foreground">
              {ticket.status === 'CLOSED' ? 'The ticket is closed.' : 'You can read this ticket, not write on it.'}
            </Text>
          )}
        </View>
      </FormFooter>
    </FormPage>
  );
}
