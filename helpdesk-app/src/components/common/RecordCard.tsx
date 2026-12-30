import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Facts, type Fact } from '@/components/common/Facts';
import { Card } from '@/components/ui/card';
import type { Tone } from '@/constants/tones';
import { Text } from '@/components/ui/text';

interface RecordCardProps {
  /** the small blue text at the top, such as the code of the asset */
  code?: string;
  date?: string | null;
  title: string;
  /** at the top right */
  badge?: ReactNode;
  /** the colour of its status, on the left edge */
  tone?: Tone;
  facts: Fact[];
  /** opens what the record is about */
  onPress?: () => void;
  /** below the facts, such as a button */
  children?: ReactNode;
}

/** A line of a register: a repair, a contract, a service, a movement ... */
export function RecordCard({ code, date, title, badge, tone, facts, onPress, children }: RecordCardProps) {
  const hasTop = Boolean(code) || Boolean(date) || Boolean(badge);
  return (
    <Card tone={tone} className="gap-2 px-3 py-2.5">
      <Pressable
        role={onPress && 'button'}
        accessibilityLabel={onPress && `Open ${[code, title].filter(Boolean).join(' ')}`}
        disabled={!onPress}
        onPress={onPress}
        className="gap-1.5 active:opacity-70"
      >
        {hasTop && (
          <View className="flex-row items-center gap-2">
            {Boolean(code) && <Text className="text-xs font-semibold text-primary">{code}</Text>}
            <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
              {date}
            </Text>
            {badge}
          </View>
        )}
        <Text numberOfLines={2} className="text-sm font-semibold">
          {title}
        </Text>
        <Facts facts={facts} />
      </Pressable>
      {children}
    </Card>
  );
}
