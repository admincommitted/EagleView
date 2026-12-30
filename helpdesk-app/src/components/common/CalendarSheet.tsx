import { useState } from 'react';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { isoDay, partsOf, todayIso, weeksOf } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { BottomSheet } from './BottomSheet';

const WEEK_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface CalendarSheetProps {
  title: string;
  /** the chosen day, 2026-12-28; empty = none yet */
  value: string;
  onChoose: (day: string) => void;
  onClose: () => void;
}

/** One month at a time to choose a day of it; the double arrows go a year back or on. */
export function CalendarSheet({ title, value, onChoose, onClose }: CalendarSheetProps) {
  const today = todayIso();
  const [shown, setShown] = useState(() => partsOf(value || today));
  const move = (months: number) => {
    const next = new Date(shown.year, shown.month + months, 1);
    setShown({ year: next.getFullYear(), month: next.getMonth(), day: 1 });
  };

  return (
    <BottomSheet title={title} onClose={onClose}>
      <View className="w-full max-w-md gap-1 self-center p-3">
        <View className="flex-row items-center">
          <MoveButton icon={ChevronsLeft} label="Year before" onPress={() => move(-12)} />
          <MoveButton icon={ChevronLeft} label="Month before" onPress={() => move(-1)} />
          <Text className="flex-1 text-center text-sm font-semibold">
            {MONTHS[shown.month]} {shown.year}
          </Text>
          <MoveButton icon={ChevronRight} label="Next month" onPress={() => move(1)} />
          <MoveButton icon={ChevronsRight} label="Next year" onPress={() => move(12)} />
        </View>
        <View className="flex-row">
          {WEEK_DAYS.map((name) => (
            <Text key={name} className="flex-1 text-center text-xs text-muted-foreground">
              {name}
            </Text>
          ))}
        </View>
        {weeksOf(shown.year, shown.month).map((week, row) => (
          <View key={row} className="flex-row">
            {week.map((day, place) => (
              <View key={place} className="h-10 flex-1 items-center justify-center">
                {day !== null && (
                  <DayButton
                    day={day}
                    iso={isoDay(shown.year, shown.month, day)}
                    today={today}
                    value={value}
                    onChoose={onChoose}
                  />
                )}
              </View>
            ))}
          </View>
        ))}
        <Button icon={CalendarCheck} variant="secondary" size="sm" onPress={() => onChoose(today)}>
          <Text>Today</Text>
        </Button>
      </View>
    </BottomSheet>
  );
}

function MoveButton({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Button variant="ghost" size="icon" accessibilityLabel={label} onPress={onPress}>
      <Icon as={icon} size={18} className="text-primary" />
    </Button>
  );
}

interface DayButtonProps {
  day: number;
  iso: string;
  today: string;
  value: string;
  onChoose: (day: string) => void;
}

function DayButton({ day, iso, today, value, onChoose }: DayButtonProps) {
  const isChosen = iso === value;
  return (
    <Pressable
      role="button"
      accessibilityLabel={iso}
      aria-selected={isChosen}
      onPress={() => onChoose(iso)}
      className={cn(
        'size-9 items-center justify-center rounded-full active:bg-accent',
        iso === today && 'border border-primary',
        isChosen && 'bg-primary',
      )}
    >
      <Text className={cn('text-sm', isChosen && 'font-semibold text-primary-foreground')}>{day}</Text>
    </Pressable>
  );
}
