import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { cn } from '@/lib/utils';

export interface CountTile {
  key: string;
  label: string;
  total: number;
  tone: Tone;
  /** something to look into: its colour shows only when it is not 0 */
  isAlert?: boolean;
}

interface CountTilesProps {
  tiles: CountTile[];
  /** the key of the pressed one, on a page that shows its rows below */
  chosen?: string;
  onChoose: (key: string) => void;
}

/** Numbers side by side; pressing one shows what it counts. */
export function CountTiles({ tiles, chosen, onChoose }: CountTilesProps) {
  return (
    <View role={chosen === undefined ? undefined : 'tablist'} className="flex-row gap-2">
      {tiles.map(({ key, label, total, tone, isAlert }) => {
        const isChosen = key === chosen;
        const look = TONES[isAlert && total === 0 ? 'grey' : tone];
        return (
          <Pressable
            key={key}
            role={chosen === undefined ? 'button' : 'tab'}
            aria-selected={isChosen}
            accessibilityLabel={`${label}: ${total}`}
            onPress={() => onChoose(key)}
            className={cn(
              'flex-1 items-center rounded-xl border py-2 shadow-sm shadow-blue-950/20 active:opacity-70',
              look.tint,
              look.line,
              isChosen && look.chosen,
            )}
          >
            <Text className={cn('text-xl font-bold', look.text)}>{total}</Text>
            <Text numberOfLines={1} className="text-[11px] font-medium text-muted-foreground">
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
