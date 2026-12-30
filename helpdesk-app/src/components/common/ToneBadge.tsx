import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';

/** A status in its full colour, easy to see on a coloured card too. */
export function ToneBadge({ tone, text }: { tone: Tone; text: string }) {
  return (
    <Badge className={TONES[tone].solid}>
      <Text className="text-white">{text}</Text>
    </Badge>
  );
}
