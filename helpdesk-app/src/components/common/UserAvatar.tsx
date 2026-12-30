import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { cn } from '@/lib/utils';

const initialsOf = (name: string) => {
  // a word such as (typed) is not part of the name
  const words = name
    .replace(/\(.*?\)/g, ' ')
    .trim()
    .split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : '';
  return `${words[0].charAt(0)}${last.charAt(0)}`.toUpperCase();
};

const AVATAR_TONES: Tone[] = ['blue', 'purple', 'teal', 'orange', 'green'];

/** The same name has the same colour everywhere. */
const toneOf = (name: string) => {
  const total = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return TONES[AVATAR_TONES[total % AVATAR_TONES.length]];
};

export function UserAvatar({ name, className }: { name: string; className?: string }) {
  const { tint, text } = toneOf(name);
  return (
    <Avatar alt={name} className={className}>
      <AvatarFallback className={tint}>
        <Text className={cn('text-xs font-semibold', text)}>{initialsOf(name)}</Text>
      </AvatarFallback>
    </Avatar>
  );
}
