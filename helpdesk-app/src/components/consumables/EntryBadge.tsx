import { ToneBadge } from '@/components/common/ToneBadge';
import { ENTRY_TEXT, type EntryType } from '@/constants/consumables';
import { entryToneOf } from '@/lib/consumableText';

export function EntryBadge({ type }: { type: EntryType }) {
  return <ToneBadge tone={entryToneOf(type)} text={ENTRY_TEXT[type] ?? type} />;
}
